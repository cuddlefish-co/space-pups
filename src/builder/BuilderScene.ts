import Phaser from "phaser";
import type { Vec } from "../core/types.ts";
import { type LevelFile, inSpace, readLevel } from "../core/levelFile.ts";
import { BASE, REACH } from "../core/rules.ts";
import { restingPoint } from "../core/Round.ts";
import { Stage } from "../core/Stage.ts";
import { showGoal } from "../view/GoalView.ts";
import { standHolder } from "../view/Lineup.ts";
import { drawAtRest } from "../view/Launcher.ts";
import { PupView, goOutside } from "../view/PupView.ts";
import { type Bench, bench, saveBench, worlds } from "../view/library.ts";
import { drawBackdrop, look, useLook } from "../view/looks.ts";
import { playMusic } from "../view/music.ts";
import { Scenery } from "../view/scenery.ts";
import { COLORS, setupCamera } from "../view/theme.ts";
import { Panel } from "./Panel.ts";
import { type Kind, type Part, type Thing, add, copy, ends, get, handles, middle, nudge, pull, remove, under } from "./things.ts";

const GRAB = { mouse: 16, touch: 30 };

/** A small level to start from. */
export const starter = (): LevelFile => ({
  name: "",
  helmets: 10,
  par: 5,
  goals: [{ x: 300, y: 804 }],
  surfaces: [
    { type: "platform", x: 430, y: 980, width: 160, height: 14 },
    { type: "platform", x: 270, y: 932, width: 160, height: 14 },
    { type: "platform", x: 400, y: 884, width: 160, height: 14 },
    { type: "platform", x: 300, y: 836, width: 160, height: 14 },
  ],
});

/** The level builder: the level on the left, and a panel of tools and settings beside it. */
export class BuilderScene extends Phaser.Scene {
  bench!: Bench;
  chosen: Thing | null = null;
  /** Picked in the panel, and placed by the next tap on the level. */
  tool: Kind | null = null;
  /** Let moving things move. */
  running = false;
  private panel!: Panel;
  private stage!: Stage;
  private scenery!: Scenery;
  private marks!: Phaser.GameObjects.Graphics;
  private backdrop: Phaser.GameObjects.GameObject[] = [];
  private shownLook = "";
  private dirty = true;
  private held: { part: Part; grip: Vec; moved: boolean } | null = null;
  private past: string[] = [];
  private future: string[] = [];
  /** The level as of the last step that can be undone, and what kind of change came after it. */
  private settled = "";
  private lastChange = { what: "", at: 0 };

  constructor() {
    super("BuilderScene");
  }

  init(data: { open?: Bench }) {
    this.bench = data.open ?? bench() ?? { file: starter(), world: worlds()[0]!.id };
    // Its world may have been removed since.
    const all = worlds();
    if (!all.some(({ id }) => id === this.bench.world)) this.bench.world = all[0]!.id;
    this.chosen = null;
    this.tool = null;
    this.running = false;
    this.backdrop = [];
    this.shownLook = "";
    this.held = null;
    this.past = [];
    this.future = [];
    this.settled = JSON.stringify(this.bench.file);
  }

  create() {
    setupCamera(this);
    document.body.classList.add("building");
    this.panel = new Panel(this);
    this.fit();
    const keys = (e: KeyboardEvent) => this.key(e);
    window.addEventListener("keydown", keys);
    this.events.once("shutdown", () => {
      window.removeEventListener("keydown", keys);
      this.panel.destroy();
      document.body.classList.remove("building");
      this.fit();
    });
    this.listen();
    this.draw();
    this.keep(true);
  }

  /** The panel takes or gives back part of the screen, so measure what is left straight away. */
  private fit() {
    this.scale.getParentBounds();
    this.scale.refresh();
  }

  get file(): LevelFile {
    return this.bench.file;
  }

  get look(): string {
    return worlds().find(({ id }) => id === this.bench.world)?.look ?? "space";
  }

  /** The level was changed. Quick changes of the same kind are undone together. */
  changed(what: string) {
    const now = JSON.stringify(this.file);
    if (now === this.settled) return;
    const at = Date.now();
    if (what !== this.lastChange.what || at - this.lastChange.at > 1200) this.past.push(this.settled);
    if (this.past.length > 200) this.past.shift();
    this.lastChange = { what, at };
    this.future = [];
    this.settled = now;
    this.panel.levelChanged();
    this.refresh();
  }

  /** Put a different level on the table. */
  open(next: Bench) {
    this.bench = next;
    this.past = [];
    this.future = [];
    this.settled = JSON.stringify(next.file);
    this.chosen = null;
    this.panel.levelChanged();
    this.refresh();
  }

  refresh() {
    if (this.chosen && !get(this.file, this.chosen)) this.chosen = null;
    this.dirty = true;
    this.keep(true);
    this.panel.show();
  }

  step(back: boolean) {
    const [from, to] = back ? [this.past, this.future] : [this.future, this.past];
    const next = from.pop();
    if (next === undefined) return;
    to.push(this.settled);
    this.settled = next;
    this.lastChange = { what: "", at: 0 };
    this.bench = { ...this.bench, file: JSON.parse(next) as LevelFile };
    this.panel.levelChanged();
    this.refresh();
  }

  get canStep() {
    return { back: this.past.length > 0, forward: this.future.length > 0 };
  }

  choose(thing: Thing | null) {
    this.chosen = thing;
    this.panel.show();
  }

  pick(kind: Kind | null) {
    this.tool = kind;
    this.panel.show();
  }

  removeChosen() {
    if (!this.chosen) return;
    remove(this.file, this.chosen);
    this.chosen = null;
    this.changed("remove");
  }

  copyChosen() {
    if (!this.chosen) return;
    this.chosen = copy(this.file, this.chosen);
    this.changed("copy");
  }

  play() {
    this.keep(true);
    this.scene.start("GameScene", { test: { file: structuredClone(this.file), look: this.look } });
  }

  leave() {
    this.keep(false);
    this.scene.start("MenuScene");
  }

  /** Remembered in the browser, so a reload picks up where this was. */
  private keep(open: boolean) {
    saveBench({ ...this.bench, open });
  }

  update(time: number) {
    if (this.dirty) this.draw();
    if (this.running) this.stage.tick();
    this.scenery.update(time);
    this.mark(time);
  }

  private draw() {
    this.dirty = false;
    if (this.shownLook !== this.look) {
      this.shownLook = this.look;
      useLook(this.look);
      playMusic(look().music);
      this.tweens.killAll();
      for (const c of [...this.children.list]) c.destroy();
      drawBackdrop(this, { level: true, moving: false });
      this.backdrop = [...this.children.list];
    } else {
      this.tweens.killAll();
      for (const c of [...this.children.list]) if (!this.backdrop.includes(c)) c.destroy();
    }
    const space = inSpace(this.look);
    const level = readLevel(this.file, space);
    goOutside(this, space);
    this.stage = new Stage(level);
    // Everything waits in the middle of its path, where its position says it is.
    if (!this.running) this.stage.surfaces.forEach((s, i) => Object.assign(s, { x: level.surfaces[i]!.x, y: level.surfaces[i]!.y }));
    this.scenery = new Scenery(this, this.stage);
    standHolder(this, !level.ladder);
    drawAtRest(this, level.launcher);
    level.goals.forEach((at, i) => showGoal(this, at, level.surfaces, i, { bubble: level.bubble !== undefined, space }));
    (level.sleepers ?? []).forEach((at, i) => {
      const s = level.surfaces[at.surface]!;
      const pup = new PupView(this, { color: i });
      pup.helper = true;
      const rest = restingPoint(s, at.x, at.y);
      pup.stand(s);
      pup.moveTo(rest.x, rest.y);
      if (space) pup.setLost(true);
      else pup.setAsleep(true);
    });
    this.marks = this.add.graphics().setDepth(40);
  }

  /** How far links reach, and handles on whatever is selected. */
  private mark(time: number) {
    const g = this.marks.clear();
    for (const [at, color] of [[BASE.ORIGIN, COLORS.ORIGIN], ...this.file.goals.map((p) => [p, COLORS.GOAL] as const)] as Array<[Vec, number]>) {
      g.lineStyle(1.5, color, 0.3).strokeCircle(at.x, at.y, REACH);
    }
    const { chosen, file } = this;
    if (!chosen || !get(file, chosen)) return;
    const pulse = 0.65 + Math.sin(time / 220) * 0.25;
    g.lineStyle(2.5, 0xffffff, pulse);
    const both = ends(file, chosen);
    const item = get(file, chosen) as unknown as { x: number; y: number; width?: number; height?: number; radius?: number };
    if (both) g.lineBetween(both[0].x, both[0].y, both[1].x, both[1].y);
    else if (item.width || item.height) g.strokeRoundedRect(item.x - (item.width ?? 10) / 2 - 6, item.y - (item.height ?? 20) / 2 - 6, (item.width ?? 10) + 12, (item.height ?? 20) + 12, 8);
    else g.strokeCircle(item.x, item.y, (item.radius ?? 24) + 6);
    if (chosen.list === "goals" || chosen.list === "sleepers") g.fillStyle(0xffffff, 0.05).fillCircle(item.x, item.y, REACH);
    for (const { part, at } of handles(file, chosen)) {
      if (part === "path") g.lineStyle(2, 0x8fd6c8, 0.9).lineBetween(item.x, item.y, at.x, at.y);
      g.fillStyle(0x05051a).fillCircle(at.x, at.y, 9).fillStyle(part === "path" ? 0x8fd6c8 : 0xffffff).fillCircle(at.x, at.y, 6.5);
    }
  }

  private listen() {
    const at = (p: Phaser.Input.Pointer) => ({ x: p.worldX, y: p.worldY });
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      // Finish with whatever is being typed in the panel.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      this.stopRunning();
      if (this.tool) {
        this.chosen = add(this.file, this.tool, at(p));
        this.tool = null;
        this.changed("add");
        this.held = { part: "all", grip: { x: 0, y: 0 }, moved: false };
        return;
      }
      const found = under(this.file, at(p), this.chosen, p.wasTouch ? GRAB.touch : GRAB.mouse);
      this.choose(found?.thing ?? null);
      if (!found) return;
      const from = found.part === "all" ? middle(this.file, found.thing) : at(p);
      this.held = { part: found.part, grip: { x: at(p).x - from.x, y: at(p).y - from.y }, moved: false };
    });
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      if (!this.held || !this.chosen || !p.isDown) {
        this.input.setDefaultCursor(this.tool ? "copy" : under(this.file, at(p), this.chosen, GRAB.mouse) ? "grab" : "default");
        return;
      }
      // A tap that wobbles a little only selects.
      if (!this.held.moved && Math.hypot(p.x - p.downX, p.y - p.downY) < 8) return;
      this.held.moved = true;
      pull(this.file, this.chosen, this.held.part, at(p), this.held.grip);
      this.changed("drag");
    });
    const drop = () => {
      this.held = null;
      this.lastChange = { what: "", at: 0 };
    };
    this.input.on("pointerup", drop);
    this.input.on("pointerupoutside", drop);
  }

  run(on: boolean) {
    this.running = on;
    this.dirty = true;
    this.panel.show();
  }

  private stopRunning() {
    if (this.running) this.run(false);
  }

  private key(e: KeyboardEvent) {
    if (e.target instanceof HTMLElement && e.target.matches("input, textarea, select")) return;
    const command = e.metaKey || e.ctrlKey;
    const arrow = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] }[e.key];
    if (command && e.key.toLowerCase() === "z") this.step(!e.shiftKey);
    else if (command && e.key.toLowerCase() === "d" && this.chosen) this.copyChosen();
    else if (command) return;
    else if (e.key === "Escape") {
      this.tool = null;
      this.choose(null);
    } else if ((e.key === "Delete" || e.key === "Backspace") && this.chosen) this.removeChosen();
    else if (arrow && this.chosen) {
      nudge(this.file, this.chosen, arrow[0]!, arrow[1]!);
      this.changed("nudge");
    } else return;
    e.preventDefault();
  }
}
