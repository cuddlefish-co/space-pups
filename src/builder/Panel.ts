import type { Goal, LevelData, Special, SurfaceDef } from "../core/types.ts";
import { GRAVITY, type LevelFile, inSpace, levelProblem, modernise, readLevel, slug, writeLevel } from "../core/levelFile.ts";
import { PARTS, PART_IDS, type PartId } from "../core/parts.ts";
import { hangs } from "../core/rules.ts";
import { checking } from "../core/solve.ts";
import { type Bench, type WorldInfo, dropDraft, dropWorld, entries, saveDraft, saveWorld, worlds } from "../view/library.ts";
import { LOOKS } from "../view/looks.ts";
import { type BuilderScene, starter } from "./BuilderScene.ts";
import { KINDS, get } from "./things.ts";
import css from "./builder.css?inline";

type Child = Node | string | null | false;

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<Omit<HTMLElementTagNameMap[K], "style">> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children.filter((c): c is Node | string => c !== null && c !== false));
  return e;
}

export const press = (text: string, onclick: () => void, more: { className?: string; disabled?: boolean; ariaPressed?: string } = {}) => el("button", { type: "button", textContent: text, onclick, ...more });
const seconds = (ticks: number) => Math.round((ticks / 60) * 100) / 100;
const SPECIALS: Special[] = ["long", "heavy", "sticky", "split", "noodle", "rocket", "baby"];
const SURFACES = { Platform: null, Goo: "sticky", Ice: "ice", Crumbling: "crumble", Trampoline: "bouncy" } as const;

/** Everything in the builder that isn't the level itself. Plain page elements, so typing works as people expect. */
export class Panel {
  private scene: BuilderScene;
  private root = el("aside", { id: "builder", ariaLabel: "Level builder" });
  private style = el("style", { textContent: css });
  private message = { text: "", bad: false };
  /** The next slice of a check that is running, or 0. */
  private checking = 0;
  /** What the last check found, for the level as it was then. */
  private checked: { level: string; best: number | null; perfect: number | null } | null = null;
  private addingWorld = false;
  /** Text typed into the JSON box that hasn't been loaded yet. */
  private typed: string | null = null;
  private jsonOpen = false;

  constructor(scene: BuilderScene) {
    this.scene = scene;
    this.message.text = scene.bench.note ?? "";
    delete scene.bench.note;
    document.head.append(this.style);
    document.body.append(this.root);
    this.show();
  }

  destroy() {
    window.clearTimeout(this.checking);
    this.root.remove();
    this.style.remove();
  }

  /** Draw it all again, leaving the cursor and the scroll where they were. */
  show() {
    const active = document.activeElement as HTMLInputElement | null;
    const id = active && this.root.contains(active) ? active.id : "";
    const { scrollTop } = this.root;
    // What is selected comes first, so it can be reached without scrolling on a phone.
    const tools = [this.selected(), this.toolbox()];
    if (!this.scene.chosen) tools.reverse();
    this.root.replaceChildren(this.top(), ...tools, this.level(), this.json());
    this.root.scrollTop = scrollTop;
    if (id) document.getElementById(id)?.focus({ preventScroll: true });
  }

  /** The JSON box shows the level as it is now, and a check of how it was is no use. */
  levelChanged() {
    this.typed = null;
    window.clearTimeout(this.checking);
    this.checking = 0;
  }

  private say(text: string, bad = false) {
    this.message = { text, bad };
    this.show();
  }

  private top() {
    const { scene } = this;
    const { back, forward } = scene.canStep;
    const text = scene.tool ? `Tap where the ${scene.tool.name.toLowerCase()} should go.` : this.message.text;
    return el("header", {},
      el("div", { className: "row" },
        press("Menu", () => scene.leave()),
        press("Undo", () => scene.step(true), { disabled: !back }),
        press("Redo", () => scene.step(false), { disabled: !forward }),
        press("Play it", () => this.play(), { className: "main" }),
        press("Save", () => this.save(), { className: "main" })),
      el("p", { className: this.message.bad && !scene.tool ? "note bad" : "note", role: "status", textContent: text }));
  }

  private toolbox() {
    const { scene } = this;
    return el("section", {}, el("h2", { textContent: "Add" }), el("div", { className: "tools" }, ...KINDS.map((kind) => press(kind.name, () => {
      this.message.text = "";
      scene.pick(scene.tool === kind ? null : kind);
    }, { ariaPressed: String(scene.tool === kind) }))));
  }

  // Fields. Each one writes to the level and says what changed.

  private number(name: string, value: number, set: (n: number) => void, { min = -2000, max = 2000, step = 5 } = {}) {
    const id = `f-${slug(name)}`;
    const input = el("input", { id, type: "number", inputMode: "decimal", min: `${min}`, max: `${max}`, step: "any", value: `${Math.round(value * 1000) / 1000}` });
    input.onchange = () => {
      const n = input.valueAsNumber;
      if (!Number.isFinite(n)) return this.show();
      set(Math.max(min, Math.min(max, n)));
      this.scene.changed(id);
      this.show();
    };
    input.onkeydown = (e) => {
      const way = { ArrowUp: 1, ArrowDown: -1 }[e.key];
      if (!way) return;
      e.preventDefault();
      set(Math.max(min, Math.min(max, Math.round(((input.valueAsNumber || 0) + way * step) * 1000) / 1000)));
      this.scene.changed(id);
    };
    return el("label", { htmlFor: id }, name, input);
  }

  private choice(name: string, options: Record<string, string>, value: string, set: (v: string) => void, wide = false) {
    const id = `f-${slug(name)}`;
    const select = el("select", { id }, ...Object.entries(options).map(([v, text]) => el("option", { value: v, textContent: text, selected: v === value })));
    select.onchange = () => {
      set(select.value);
      this.scene.changed(id);
      this.show();
    };
    return el("label", { htmlFor: id, className: wide ? "wide" : "" }, name, select);
  }

  private text(name: string, value: string, maxLength: number, set: (v: string) => void, placeholder = "") {
    const id = `f-${slug(name)}`;
    const input = el("input", { id, type: "text", value, maxLength, placeholder });
    input.oninput = () => {
      set(input.value);
      this.scene.changed(id);
    };
    return el("label", { htmlFor: id, className: "wide" }, name, input);
  }

  /** Settings of whatever is selected on the level. */
  private selected() {
    const { scene } = this;
    const thing = scene.chosen;
    const item = thing && get(scene.file, thing);
    if (!thing || !item) return el("section", {}, el("h2", { textContent: "Selected" }), el("p", { className: "quiet", textContent: "Tap something on the level to change it, or drag it to move it." }));
    const fields: Node[] = [];
    const place = (at: { x: number; y: number }, name = "") => fields.push(
      this.number(`${name}Left to right`.trim(), at.x, (n) => (at.x = n)),
      this.number(`${name}Top to bottom`.trim(), at.y, (n) => (at.y = n)),
    );
    let title = "";
    if (thing.list === "surfaces") title = this.surface(item as unknown as SurfaceDef, fields, place);
    else if (thing.list === "wormholes") {
      title = "Wormholes";
      const [a, b] = item as unknown as [{ x: number; y: number }, { x: number; y: number }];
      place(a, "One end: ");
      place(b, "Other end: ");
    } else if (thing.list === "beams") {
      title = "Tickle beam";
      const beam = item as unknown as NonNullable<LevelData["beams"]>[number];
      place(beam.from, "One end: ");
      place(beam.to, "Other end: ");
      fields.push(this.choice("Shines", { always: "All the time", blink: "On and off" }, beam.blink ? "blink" : "always", (v) => (beam.blink = v === "blink" ? [240, 240] : undefined)));
      if (beam.blink) ["Seconds on", "Seconds off"].forEach((name, i) => fields.push(this.number(name, seconds(beam.blink![i]!), (n) => (beam.blink![i] = Math.round(n * 60)), { min: 0.5, max: 60, step: 0.5 })));
    } else if (thing.list === "comets") {
      title = "Comet";
      const comet = item as unknown as NonNullable<LevelData["comets"]>[number];
      place(comet.from, "Start: ");
      place(comet.to, "End: ");
      fields.push(
        this.number("Comes every (seconds)", seconds(comet.period), (n) => (comet.period = Math.round(n * 60)), { min: 1, max: 120, step: 0.5 }),
        this.number("Takes (seconds)", seconds(comet.travel), (n) => (comet.travel = Math.round(n * 60)), { min: 0.5, max: 60, step: 0.5 }),
        this.number("Head start (0 to 1)", comet.phase ?? 0, (n) => (comet.phase = n || undefined), { min: 0, max: 1, step: 0.05 }),
      );
    } else {
      const spot = item as unknown as { x: number; y: number; radius: number; pull: number; color: number };
      place(spot);
      const goal = item as unknown as Goal;
      if (thing.list === "goals") {
        fields.push(this.choice("What it is", { "": "Pup to rescue", ...Object.fromEntries(PART_IDS.map((id) => [id, PARTS[id].name])) }, goal.part ?? "", (v) => (goal.part = (v || undefined) as PartId | undefined), true));
      }
      title = { goals: goal.part ? "Ship part" : "Pup to rescue", sleepers: "Helper pup", holes: "Black hole", magnets: "Magnet" }[thing.list];
      if (thing.list === "holes") fields.push(this.number("Size", spot.radius, (n) => (spot.radius = n), { min: 10, max: 80, step: 2 }));
      if (thing.list === "magnets") fields.push(this.choice("Colour", { 0: "Blue", 1: "Red" }, `${spot.color}`, (v) => (spot.color = Number(v))));
      if (thing.list === "holes" || thing.list === "magnets") fields.push(this.number("Pull", spot.pull, (n) => (spot.pull = n), { min: 0, max: 2, step: 0.05 }));
    }
    const only = thing.list === "goals" && scene.file.goals.length === 1;
    return el("section", {}, el("h2", { textContent: title }), el("div", { className: "fields" }, ...fields),
      el("div", { className: "row" }, press("Copy", () => scene.copyChosen()), press("Remove", () => scene.removeChosen(), { disabled: only })));
  }

  private surface(s: SurfaceDef, fields: Node[], place: (at: SurfaceDef) => void): string {
    place(s);
    if (s.type === "asteroid") {
      fields.push(
        this.number("Size", s.radius ?? 40, (n) => (s.radius = n), { min: 15, max: 160 }),
        this.number("Pull", s.pull ?? 0, (n) => (s.pull = n || undefined), { min: 0, max: 2, step: 0.05 }),
      );
    } else if (hangs(s)) {
      fields.push(
        this.choice("Kind", { vine: "Vine", rope: "Rope" }, s.type, (v) => (s.type = v as "vine" | "rope")),
        this.number("Length", s.height ?? 180, (n) => (s.height = n), { min: 40, max: 1000 }),
        this.choice("Pups on it", { "": "Climb up and down", sticky: "Stay where they grab" }, s.sticky ? "sticky" : "", (v) => (s.sticky = v ? true : undefined)),
      );
    } else {
      fields.push(this.number("Width", s.width ?? 100, (n) => (s.width = n), { min: 20, max: 640 }));
      if (s.type === "wall") {
        fields.push(this.number("Height", s.height ?? 20, (n) => (s.height = n), { min: 14, max: 1000 }));
        fields.push(this.number("Door number (0 is a plain wall)", s.door ?? 0, (n) => (s.door = Math.round(n) || undefined), { min: 0, max: 9, step: 1 }));
      } else {
        const now = Object.values(SURFACES).find((k) => k && s[k]) ?? "";
        fields.push(this.choice("Kind", Object.fromEntries(Object.entries(SURFACES).map(([name, k]) => [k ?? "", name])), now, (v) => {
          for (const k of Object.values(SURFACES)) if (k) s[k] = k === v ? true : undefined;
        }));
        fields.push(this.number("Button for door (0 is none)", s.button ?? 0, (n) => (s.button = Math.round(n) || undefined), { min: 0, max: 9, step: 1 }));
      }
    }
    const how = !s.move ? "" : s.move.orbit ? "circle" : "drift";
    fields.push(this.choice("Moves", { "": "Stays still", drift: "Back and forth", circle: "In a circle" }, how, (v) => {
      s.move = v ? { x: 60, y: v === "circle" ? 60 : 0, period: 420, ...s.move, orbit: v === "circle" ? true : undefined } : undefined;
    }));
    const { move } = s;
    if (move) {
      fields.push(
        this.number("How far across", move.x, (n) => (move.x = n), { min: -600, max: 600 }),
        this.number("How far down", move.y, (n) => (move.y = n), { min: -1000, max: 1000 }),
        this.number("Seconds there and back", seconds(move.period), (n) => (move.period = Math.round(n * 60)), { min: 1, max: 120, step: 0.5 }),
        this.number("Head start (0 to 1)", move.phase ?? 0, (n) => (move.phase = n || undefined), { min: 0, max: 1, step: 0.05 }),
      );
    }
    return s.type === "asteroid" ? "Rock" : s.type === "wall" ? (s.door ? "Door" : "Wall") : s.type === "vine" ? "Vine" : s.type === "rope" ? "Rope" : "Platform";
  }

  /** Settings of the level as a whole. */
  private level() {
    const { scene } = this;
    const { file } = scene;
    const gravity = file.gravity ?? GRAVITY;
    const setGravity = (more: Partial<typeof gravity>) => {
      const next = { ...gravity, ...more };
      file.gravity = next.x === GRAVITY.x && next.y === GRAVITY.y ? undefined : next;
    };
    const { gust } = file;
    const all = worlds();
    const world = all.find(({ id }) => id === scene.bench.world) ?? all[0]!;
    const places = world.entries.length + (world.entries.some(({ id }) => id === scene.bench.id) ? 0 : 1);
    const fields = [
      this.text("Name", file.name, 40, (v) => (file.name = v), "What is it called?"),
      this.text("Hint", file.hint ?? "", 200, (v) => (file.hint = v || undefined), "Players pay stardust to read it"),
      this.number("Helmets", file.helmets, (n) => (file.helmets = Math.round(n)), { min: 1, max: 40, step: 1 }),
      this.number("Fewest pups, for three stars", file.par, (n) => (file.par = Math.round(n)), { min: 1, max: 40, step: 1 }),
      this.number("Gravity", gravity.y, (n) => setGravity({ y: n }), { min: 0.1, max: 2, step: 0.05 }),
      this.number("Steady wind", gravity.x, (n) => setGravity({ x: n }), { min: -1, max: 1, step: 0.05 }),
      this.number("Gusts (0 is none)", gust?.x ?? 0, (n) => (file.gust = n ? { calm: 200, blow: 200, ...gust, x: n } : undefined), { min: -2, max: 2, step: 0.05 }),
      ...(gust ? [
        this.number("Seconds of calm", seconds(gust.calm), (n) => (gust.calm = Math.round(n * 60)), { min: 0.5, max: 60, step: 0.5 }),
        this.number("Seconds of gust", seconds(gust.blow), (n) => (gust.blow = Math.round(n * 60)), { min: 0.5, max: 60, step: 0.5 }),
      ] : []),
      this.number("Bubble (seconds, 0 is none)", seconds(file.bubble ?? 0), (n) => (file.bubble = n ? Math.max(60, Math.round(n * 60)) : undefined), { min: 0, max: 600, step: 5 }),
      this.choice("Collars", { "": "None", 0: "All blue", 1: "All red", "0,1": "Blue and red in turn" }, (file.colors ?? []).join(), (v) => (file.colors = v ? v.split(",").map(Number) : undefined)),
    ];
    const special = file.specials ?? [];
    const lineup = el("div", { className: "wide" }, el("span", { textContent: "Special pups, in launch order. The list repeats." }), el("div", { className: "tools" },
      ...special.map((kind, i) => {
        const select = el("select", { id: `f-special-${i}`, ariaLabel: `Pup ${i + 1}` }, ...["", ...SPECIALS, "x"].map((v) => el("option", { value: v, textContent: v === "x" ? "remove" : v || "plain", selected: v === (kind ?? "") })));
        select.onchange = () => {
          const next = special.flatMap((k, n) => (n !== i ? [k] : select.value === "x" ? [] : [(select.value || null) as Special | null]));
          file.specials = next.length ? next : undefined;
          scene.changed("specials");
        };
        return select;
      }),
      press("Add a pup", () => {
        file.specials = [...special, special.length ? null : "long"];
        scene.changed("specials");
      })));

    const pickWorld = this.choice("World", { ...Object.fromEntries(all.map(({ id, name }) => [id, name])), "+": "New world…" }, this.addingWorld ? "+" : world.id, (v) => {
      this.addingWorld = v === "+";
      if (this.addingWorld) return;
      scene.bench = { ...scene.bench, world: v, at: undefined };
      scene.refresh();
    });
    const pickLook = this.choice("Look of this world", Object.fromEntries(Object.entries(LOOKS).map(([id, l]) => [id, l.name])), world.look, (look) => {
      saveWorld({ id: world.id, name: world.name, look });
      scene.refresh();
    });
    const number = this.number("Level number", (scene.bench.at ?? world.entries.find(({ id }) => id === scene.bench.id)?.at ?? places - 1) + 1, (n) => {
      scene.bench = { ...scene.bench, at: Math.round(n) - 1 };
      scene.refresh();
    }, { min: 1, max: places, step: 1 });

    return el("section", {}, el("h2", { textContent: "Level" }), el("div", { className: "fields" }, ...fields, lineup),
      el("h2", { textContent: "World" }), el("div", { className: "fields" }, pickWorld, ...(this.addingWorld ? [this.newWorld(all)] : [number, pickLook])),
      this.check(),
      el("div", { className: "row" }, press(scene.running ? "Stop moving" : "Watch it move", () => scene.run(!scene.running), { ariaPressed: String(scene.running) })));
  }

  private newWorld(all: WorldInfo[]) {
    const name = el("input", { id: "f-new-world", type: "text", maxLength: 40, placeholder: "Name of the world" });
    const look = el("select", { id: "f-new-look", ariaLabel: "Look" }, ...Object.entries(LOOKS).map(([id, l]) => el("option", { value: id, textContent: l.name })));
    return el("div", { className: "wide row" }, name, look, press("Make it", () => {
      const id = slug(name.value);
      if (!id) return this.say("Give the world a name first.", true);
      if (all.some((w) => w.id === id)) return this.say("There is already a world called that.", true);
      saveWorld({ id, name: name.value.trim(), look: look.value });
      this.addingWorld = false;
      this.scene.bench = { ...this.scene.bench, world: id, at: undefined };
      this.message = { text: `Made ${name.value.trim()}. Save the level to put it there.`, bad: false };
      this.scene.refresh();
    }));
  }

  /** Has the computer play the level, to see if it can be won. */
  private check() {
    const { scene } = this;
    const now = JSON.stringify(scene.file);
    const result = this.checked?.level === now ? this.checked : null;
    let text = "Checks that the level can be won, and how many helmets it takes.";
    const buttons = [press(this.checking ? "Stop checking" : "Can it be won?", () => this.startCheck(now))];
    if (this.checking) text = "Playing the level to find a way to win. This can take a minute.";
    else if (result) {
      const { best } = result;
      text = best === null ? "No way to win was found. Try closer platforms or a clearer path."
        : best > scene.file.helmets ? `It takes about ${best} helmets, and there are only ${scene.file.helmets}.`
        : `Yes, it can be won with ${best} ${best === 1 ? "helmet" : "helmets"}.`;
      const par = result.perfect ?? (best ?? 0) + 1;
      const helmets = Math.min(40, Math.max(par + 3, (best ?? 0) * 2));
      if (best !== null && result.perfect !== null) text += ` Three stars, with everything picked up, takes ${par}.`;
      if (best !== null && (scene.file.par !== par || scene.file.helmets !== helmets)) buttons.push(press(`Use ${helmets} helmets, ${par} for three stars`, () => {
        Object.assign(scene.file, { par, helmets });
        this.checked = { level: JSON.stringify(scene.file), best, perfect: result.perfect };
        scene.changed("helmets");
      }));
    }
    return el("div", { className: "check" }, el("p", { textContent: text, role: "status" }), el("div", { className: "row" }, ...buttons));
  }

  private startCheck(level: string) {
    if (this.checking) {
      this.levelChanged();
      return this.show();
    }
    const wrong = this.wrong(false);
    if (wrong) return this.say(wrong, true);
    const { file } = this.scene;
    // With lots to spare, so it can say how many a level needs even if there are too few.
    const roomy = readLevel({ ...structuredClone(file), helmets: Math.max(file.helmets, 20), par: Math.min(file.par, file.helmets) }, inSpace(this.scene.look));
    const work = checking(roomy);
    // A little at a time, so the page never freezes.
    const slice = () => {
      const until = performance.now() + 24;
      for (let n = 0; n < 400; n++) {
        const { done, value } = work.next();
        if (done) {
          this.checking = 0;
          this.checked = { level, ...value };
          return this.show();
        }
        if (performance.now() > until) break;
      }
      this.checking = window.setTimeout(slice, 4);
    };
    this.checking = window.setTimeout(slice, 30);
    this.show();
  }

  /** The level as text, to copy out or paste in, and the levels that can be opened. */
  private json() {
    const { scene } = this;
    const box = el("textarea", { id: "f-json", spellcheck: false, rows: 14, value: this.typed ?? writeLevel(scene.file), ariaLabel: "The level as JSON" });
    box.oninput = () => (this.typed = box.value);
    const open = el("select", { id: "f-open", ariaLabel: "Level to open" }, el("option", { value: "", textContent: "Open a level…" }), ...worlds().map((w) => {
      const group = el("optgroup", { label: w.name });
      group.append(...w.entries.map((e) => el("option", { value: `${w.id}/${e.id}`, textContent: `${e.at + 1}. ${e.file.name}${e.draft ? " (mine)" : ""}` })));
      return group;
    }));
    open.onchange = () => {
      const found = entries().find((e) => `${e.world}/${e.id}` === open.value);
      if (!found) return;
      this.typed = null;
      this.message = { text: `Opened ${found.file.name}.`, bad: false };
      scene.open({ file: structuredClone(found.file), world: found.world, id: found.id, at: found.at });
    };
    const { id, world } = scene.bench;
    const mine = entries().find((e) => e.id === id && e.world === world)?.draft;
    const details = el("details", { open: this.jsonOpen }, el("summary", { textContent: "JSON" }), box, el("div", { className: "row" },
      press("Copy JSON", () => {
        const text = writeLevel(scene.file);
        navigator.clipboard.writeText(text).then(() => this.say("Copied."), () => {
          box.select();
          this.message = { text: "Copying was blocked. The text is selected, so copy it by hand.", bad: true };
        });
      }),
      press("Load this JSON", () => this.load(box.value))));
    details.ontoggle = () => (this.jsonOpen = details.open);
    return el("section", {}, el("h2", { textContent: "Levels" }), el("div", { className: "row" }, open,
      press("New level", () => {
        this.typed = null;
        this.message = { text: "A new level. Add things, then give it a name.", bad: false };
        scene.open({ file: starter(), world: scene.bench.world });
      }),
      press("Save as a copy", () => this.save(true)),
      mine ? press("Delete my version", () => this.forget(id!, world), { className: "bad" }) : null,
      import.meta.env.DEV && press("Save to project files", () => void this.saveToProject(), { className: "main" })), details);
  }

  private load(text: string) {
    let file: unknown;
    try {
      file = JSON.parse(text);
    } catch (e) {
      return this.say(`That isn't valid JSON. ${(e as Error).message}`, true);
    }
    const wrong = levelProblem(file);
    if (wrong) return this.say(wrong, true);
    this.typed = null;
    this.message = { text: "Loaded.", bad: false };
    this.scene.bench = { ...this.scene.bench, file: modernise(file as LevelFile) };
    this.scene.changed("load");
    this.show();
  }

  private wrong(named = true): string | null {
    const { file } = this.scene;
    if (!file.name.trim()) return named ? "Give the level a name first." : levelProblem({ ...file, name: "New level" });
    return levelProblem(JSON.parse(JSON.stringify(file)));
  }

  private play() {
    const wrong = this.wrong(false);
    if (wrong) this.say(wrong, true);
    else this.scene.play();
  }

  /** Where the level will be saved, or null after saying what is in the way. */
  private ready(asCopy = false): (Bench & { id: string; at: number }) | null {
    const { bench } = this.scene;
    const wrong = this.wrong();
    if (wrong) return this.say(wrong, true), null;
    const id = (!asCopy && bench.id) || slug(bench.file.name);
    if (!id) return this.say("The name needs a letter or a number in it.", true), null;
    // Stars are kept by name, so two levels can't share one.
    const other = entries().find((e) => e.file.name.trim().toLowerCase() === bench.file.name.trim().toLowerCase() && (e.id !== bench.id || e.world !== bench.world || asCopy));
    const moving = other && other.id === bench.id && !asCopy;
    if ((other && !moving) || (!bench.id && entries().some((e) => e.id === id))) return this.say("Another level is already called that. Change the name first.", true), null;
    const world = worlds().find((w) => w.id === bench.world)!;
    const at = (asCopy ? undefined : bench.at) ?? world.entries.find((e) => e.id === id)?.at ?? world.entries.length;
    return { ...bench, file: structuredClone(bench.file), id, at };
  }

  private save(asCopy = false) {
    const ready = this.ready(asCopy);
    if (!ready) return;
    const { id, world, at, file } = ready;
    // It may have been a version of mine in another world before.
    if (!asCopy) for (const e of entries()) if (e.id === id && e.draft) dropDraft(id, e.world);
    saveDraft({ id, world, at, file });
    this.scene.bench = ready;
    this.message = { text: `Saved ${file.name} in this browser. It is in the menu now.`, bad: false };
    this.scene.refresh();
  }

  private forget(id: string, world: string) {
    if (!this.root.querySelector(".sure")) {
      this.say("This deletes the version saved in this browser. Press again to delete it.", true);
      this.root.querySelector(".row .bad")?.classList.add("sure");
      return;
    }
    dropDraft(id, world);
    const original = entries().find((e) => e.id === id && e.world === world);
    this.message = { text: original ? "Deleted. This is the level as it comes with the game." : "Deleted. It is still here until you open another level.", bad: false };
    if (original) this.scene.open({ file: structuredClone(original.file), world, id, at: original.at });
    else {
      this.scene.bench = { ...this.scene.bench, id: undefined, at: undefined };
      this.scene.refresh();
    }
  }

  /** Only on a computer running the project: write the JSON files the game is made from. */
  private async saveToProject() {
    const ready = this.ready();
    if (!ready) return;
    const { id, at, file } = ready;
    const { name, look } = worlds().find((w) => w.id === ready.world)!;
    // The page reloads when the files change, so remember first.
    const saved = `Saved to levels/${ready.world}/${id}.json.`;
    this.scene.bench = { ...ready, note: saved };
    this.scene.refresh();
    this.scene.bench = ready;
    try {
      const reply = await fetch("/__levels", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ world: { id: ready.world, name, look }, id, at, file }) });
      if (!reply.ok) throw new Error(await reply.text());
    } catch (e) {
      return this.say(`It could not be saved. ${(e as Error).message}`, true);
    }
    dropDraft(id, ready.world);
    dropWorld(ready.world);
    this.say(saved);
  }
}
