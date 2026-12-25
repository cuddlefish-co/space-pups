import type Phaser from "phaser";
import { assist } from "../core/assist.ts";
import { type Shot, startFlight, stepFlight } from "../core/flight.ts";
import { readLevel } from "../core/levelFile.ts";
import { type Move, fall, moveTo, over } from "../core/moves.ts";
import { type Link, Round, isGoal } from "../core/Round.ts";
import { FLIGHT, PUP, hangs, isThing } from "../core/rules.ts";
import type { LevelData, PupKind, SurfaceDef, Vec } from "../core/types.ts";
import { Grips, LINK_GROW, drawHold, drawLink } from "../view/link.ts";
import { PupView } from "../view/PupView.ts";
import { Scenery } from "../view/scenery.ts";
import { label } from "../view/theme.ts";
import type { Cell, Exhibit } from "./exhibits.ts";

/** Somewhere no arm reaches. */
const NOWHERE = { x: -5000, y: 0 };
const PLAIN: PupKind = { color: 0 };
const HEAVY: PupKind = { color: 0, special: "heavy" };
const STICKY: PupKind = { color: 0, special: "sticky" };
const NOODLE: PupKind = { color: 0, special: "noodle" };
const GOO: PupKind = { color: 0, special: "goo" };
const ROPE: PupKind = { color: 0, special: "line" };

/** A piece of a level with its own rules, pups and pictures, small enough for a cell. */
class Demo {
  readonly round: Round;
  private scene: Phaser.Scene;
  private level: LevelData;
  private scenery: Scenery;
  private views = new Map<number, PupView>();
  private blobs = new Set<PupView>();
  private lines: Phaser.GameObjects.Graphics;
  private grown = new Map<string, number>();
  private text: Phaser.GameObjects.Text;
  private left = 0;
  private lift: { id: number; by: number[] } | null = null;
  private c: Cell;

  constructor(scene: Phaser.Scene, c: Cell, surfaces: SurfaceDef[], more: { colors?: number[]; launcher?: Vec }) {
    this.scene = scene;
    this.c = c;
    this.level = {
      ...readLevel({ name: "gallery", puzzle: true, helmets: 1, par: 1, goals: [NOWHERE], surfaces: surfaces.map((s) => ({ ...s, x: c.x + s.x, y: c.floor + s.y })), ...(more.colors && { magnets: [] }) }),
      origin: { x: 5000, y: 0 }, ...(more.launcher && { launcher: { x: c.x + more.launcher.x, y: c.floor + more.launcher.y } }),
    };
    this.round = new Round(this.level);
    this.scenery = new Scenery(scene, this.round.stage, true);
    this.lines = scene.add.graphics().setDepth(5);
    this.text = label(scene, c.x, c.floor - c.height + 44, "", 13).setDepth(21).setStroke("#0a0a1e", 4);
  }

  say(text: string) {
    this.text.setText(text);
  }

  /** The surface with this number, counting from 0. Every level has the net under the sling before them. */
  private index(n: number): number {
    return n + 1;
  }

  /** A pup, or a blob of goo, comes in from below and lands here. Pups are numbered from 1 in the order they land. */
  shoot(kind: PupKind, surface: number, x: number, y = -300) {
    const { c, round, scene } = this;
    const i = this.index(surface);
    const view = new PupView(scene, kind, undefined, this.level.magnets !== undefined, "none");
    const goo = isThing(kind);
    view.setHelmet(!goo);
    this.blobs.add(view);
    view.moveTo(c.x, c.floor + 6);
    const s = round.surfaces[i]!;
    const at = { x: c.x + x, y: goo || s.type === "wall" || hangs(s) ? c.floor + y : s.y - (s.height ?? 20) / 2 - PUP.RADIUS - PUP.LIFT };
    view.hopTo(at, () => {
      this.blobs.delete(view);
      if (goo) {
        view.destroy();
        const made = this.scenery.add(round.set(kind, at.x, at.y, i)!);
        scene.tweens.add({ targets: made, scaleX: { from: 0.3, to: 1 }, scaleY: { from: 0.2, to: 1 }, duration: 480, ease: "Elastic.out" });
        return;
      }
      const id = round.land(at.x, at.y, i, kind);
      view.standOn(round.surfaces[i]!);
      view.moveTo(at.x, at.y);
      this.views.set(id, view);
      this.walk();
    });
  }

  private walk() {
    for (const p of this.round.pups) if (!isGoal(p.id)) this.views.get(p.id)?.walkTo(p, this.round.surfaces[p.surface]!);
  }

  /** What dragging a pup here would do, and do it if it can. */
  move(id: number, surface: number, x: number) {
    if (this.views.has(id)) this.act(id, moveTo(this.round, id, this.index(surface), this.c.x + x));
  }

  /** Dragged along its ledge. */
  drag(id: number, x: number) {
    if (!this.views.has(id)) return;
    this.round.drag(id, { x: this.c.x + x, y: 0 });
    this.round.drop();
    this.walk();
  }

  /** Dragged off its ledge to one side: -1 left, 1 right. */
  over(id: number, side: number) {
    if (this.views.has(id)) this.act(id, over(this.round, id, side));
  }

  /** The arrow under it is pressed. */
  letGo(id: number) {
    if (this.views.has(id)) this.act(id, fall(this.round, id));
  }

  private act(id: number, move: Move | null) {
    const { round } = this;
    const view = this.views.get(id)!;
    if (!move) return;
    if (move.problem) {
      this.say(move.problem);
      return view.struggle();
    }
    for (const n of move.friends) if (move.kind === "boost") this.views.get(n)?.feel("wave");
    round.go(id, move);
    const { friend } = move;
    this.lift = friend || move.friends.length ? { id, by: friend ? [friend.id] : move.friends } : null;
    if (friend) this.views.get(friend.id)?.walkTo(friend.at, round.surfaces[round.pup(friend.id).surface]!);
    const points = [...move.path.slice(1, -1), round.at(id)];
    const there = () => {
      this.lift = null;
      const { surface, dangles } = round.pup(id);
      if (dangles === undefined) view.standOn(round.surfaces[surface]!);
      else view.dangle(round.surfaces[surface]!);
      view.moveTo(view.x, view.y);
      this.walk();
    };
    if (move.kind === "drop" && view.slumps) view.slumpTo(points, 900, there);
    else view.travel(points, 850, 0, there);
  }

  /** Dots along the way a shot goes, red if it lands nowhere. */
  trace(shot: Shot, helped: boolean) {
    const { stage } = this.round;
    const f = startFlight(this.level.launcher, helped ? assist(stage, shot, PLAIN) : shot, PLAIN);
    const color = helped ? 0xffffff : 0xff5566;
    const g = this.scene.add.graphics().setDepth(4);
    this.traces.push(g);
    for (let i = 0; ; i++) {
      const e = stepFlight(f, stage);
      if (e?.type === "land" || f.y > this.c.floor || i > 400) break;
      if (i % 3 === 0) g.fillStyle(color, 0.85).fillCircle(f.x, f.y, 2);
    }
    g.lineStyle(2.5, color).strokeCircle(f.x, f.y, 8);
  }
  private traces: Phaser.GameObjects.Graphics[] = [];

  update(time: number, delta: number) {
    for (this.left += Math.min(delta, 100); this.left >= FLIGHT.TICK_MS; this.left -= FLIGHT.TICK_MS) this.round.tick();
    for (const v of this.views.values()) v.ride();
    this.scenery.update(time);
    const g = this.lines.clear();
    const { now } = this.scene.time;
    const holds = [...(this.lift ? [this.lift] : []), ...this.round.pups.flatMap(({ id, dangles }) => (dangles === undefined || this.lift?.id === id ? [] : [{ id, by: [dangles] }]))];
    const arm = (id: number) => {
      const { x, y, under, color, skin, girth } = this.views.get(id)!;
      return { at: { x, y }, under, color, skin, girth, thick: 3.6 };
    };
    const grips = new Grips();
    for (const { id, by } of holds) for (const n of by) {
      drawHold(g, arm(n), arm(id), time, this.round.stage);
      grips.take(n, this.views.get(id)!, 2);
    }
    const links = this.round.links.filter((l) => l.every((id) => this.views.has(id)) && !holds.some(({ id, by }) => l.includes(id) && by.some((n) => l.includes(n))));
    const key = (l: Link) => [...l].sort().join();
    for (const k of this.grown.keys()) if (!links.some((l) => key(l) === k)) this.grown.delete(k);
    for (const l of links) {
      if (!this.grown.has(key(l))) this.grown.set(key(l), now + 250);
      const age = now - this.grown.get(key(l))!;
      if (age > 0) for (const [id, other] of [l, [l[1], l[0]]] as const) grips.take(id, this.views.get(other)!);
      if (age > 0) drawLink(g, { ...arm(l[0]), thick: 3.4 }, { ...arm(l[1]), thick: 3.4 }, { meet: 0.5, age: Math.min(age, LINK_GROW * 4), time, beat: 0, stage: this.round.stage });
    }
    for (const [id, v] of this.views) grips.show(id, v);
  }

  destroy() {
    this.scenery.destroy();
    for (const v of [...this.views.values(), ...this.blobs]) v.destroy();
    for (const g of [this.lines, this.text, ...this.traces]) g.destroy();
  }
}

type Step = [ms: number, act: (d: Demo) => void];

/** One mechanism. Places are counted from the middle of the floor of its cell, and the steps happen this many ms after the start. */
const shown = (name: string, use: string, surfaces: SurfaceDef[], steps: Step[], more: { colors?: number[]; launcher?: Vec } = {}): Exhibit => ({
  name, use,
  show(scene, c) {
    let demo: Demo | null = null;
    let timers: Phaser.Time.TimerEvent[] = [];
    let last = 0;
    return {
      every: steps.at(-1)![0] + 2600,
      play() {
        for (const t of timers) t.remove();
        demo?.destroy();
        const d = (demo = new Demo(scene, c, surfaces, more));
        timers = steps.map(([ms, act]) => scene.time.delayedCall(ms, () => act(d)));
      },
      update(time) {
        demo?.update(time, last ? time - last : 0);
        last = time;
      },
    };
  },
});

const shelf = (x: number, y: number, width: number, more: Partial<SurfaceDef> = {}): SurfaceDef => ({ type: "platform", x, y, width, height: 10, ...more });
const wall = (x: number, y: number, width: number, height: number, more: Partial<SurfaceDef> = {}): SurfaceDef => ({ type: "wall", x, y, width, height, ...more });
/** How one piece is written in a level. */
const inLevel = (s: object) => `In "surfaces": ${JSON.stringify(s)}`;
const PAD = '"slides" on any platform or wall: how far it goes while the pad with that number works.\n';
const MOVES = "Drag the pup there. All the numbers are in MOVES in src/core/moves.ts\n";

export const mechanics = (): Exhibit[] => [
  shown("Scale", `${inLevel({ type: "platform", x: 200, y: 900, width: 76, height: 12, pad: { id: 1, by: "heavy" } })}\n${PAD}${inLevel({ type: "wall", x: 300, y: 800, width: 60, height: 12, slides: [{ pad: 1, x: 0, y: -60 }] })}\nOnly a heavy pup is heavy enough.`,
    [shelf(-42, -45, 60, { height: 12, pad: { id: 1, by: "heavy" }, slides: [{ pad: 1, x: 0, y: 12 }] }), wall(48, -40, 12, 56, { bouncy: true, slides: [{ pad: 1, x: 0, y: -62 }] })],
    [[500, (d) => d.shoot(PLAIN, 0, -58)], [2000, (d) => d.shoot(HEAVY, 0, -26)]]),
  shown("Coloured button", `${inLevel({ type: "platform", x: 200, y: 900, width: 60, height: 12, pad: { id: 2, by: "red" } })}\n"by" is "blue" or "red", and the level needs "magnets": [] and "colors": [0, 1].\nOnly a collar of the same colour works it.`,
    [shelf(-42, -45, 66, { height: 12, pad: { id: 1, by: "red" } }), wall(48, -40, 12, 56, { bouncy: true, slides: [{ pad: 1, x: 0, y: -62 }] })],
    [[500, (d) => d.shoot({ color: 0 }, 0, -60)], [2000, (d) => d.shoot({ color: 1 }, 0, -26)]], { colors: [0, 1] }),
  shown("Crowd plate", `${inLevel({ type: "platform", x: 200, y: 900, width: 96, height: 12, pad: { id: 1, by: "weight", need: 3 } })}\nWorks while it carries this many pups. A heavy one counts as two.`,
    [shelf(-32, -45, 92, { height: 12, pad: { id: 1, by: "weight", need: 3 }, slides: [{ pad: 1, x: 0, y: 12 }] }), wall(60, -40, 12, 56, { bouncy: true, slides: [{ pad: 1, x: 0, y: -62 }] })],
    [[400, (d) => d.shoot(PLAIN, 0, -64)], [1500, (d) => d.shoot(PLAIN, 0, -32)], [2600, (d) => d.shoot(PLAIN, 0, 0)]]),
  shown("Magnet pulls", `${inLevel({ type: "platform", x: 300, y: 900, width: 46, height: 10, rail: { color: 0, x: -130, y: 0 } })}\nIt starts here and can go that far. A pup with a collar of the same colour (0 blue, 1 red) within 110 pulls it, also through walls, and it follows when the pup is dragged (roll in src/core/Stage.ts). The level needs "magnets": [].`,
    [shelf(0, -20, 120), shelf(44, -80, 44, { rail: { color: 0, x: -90, y: 0 } })],
    [[500, (d) => d.shoot({ color: 0 }, 0, 10)], [2600, (d) => d.drag(1, -40)], [4300, (d) => d.drag(1, 40)]], { colors: [0, 1] }),
  shown("Magnet pushes", `The same rail. A collar of the other colour pushes the piece away, until it is out of reach or at the end.`,
    [shelf(-50, -20, 60), wall(-22, -75, 12, 50, { bouncy: true, rail: { color: 0, x: 80, y: 0 } })],
    [[500, (d) => d.shoot({ color: 1 }, 0, -50)]], { colors: [0, 1] }),
  shown("Slides that add up", `${inLevel({ type: "platform", x: 300, y: 900, width: 50, height: 10, slides: [{ pad: 1, x: 0, y: -40 }, { pad: 2, x: -40, y: 0 }] })}\nOne piece can listen to several pads, and it goes back when they stop.`,
    [shelf(-62, -40, 46, { height: 12, pad: { id: 1, by: "weight", need: 1 } }), shelf(62, -40, 46, { height: 12, pad: { id: 2, by: "weight", need: 1 } }), shelf(0, -50, 40, { slides: [{ pad: 1, x: 0, y: -44 }, { pad: 2, x: 0, y: -44 }] })],
    [[500, (d) => d.shoot(PLAIN, 0, -62)], [2300, (d) => d.shoot(PLAIN, 1, 62)]]),
  shown("Held still", 'A pup with "specials": ["sticky"] holds the piece it lands on where it is, whatever its pads do (press in src/core/Round.ts).',
    [shelf(-52, -40, 56, { height: 12, pad: { id: 1, by: "heavy" } }), shelf(44, -40, 56, { slides: [{ pad: 1, x: 0, y: -70 }] })],
    [[500, (d) => d.shoot(STICKY, 1, 44)], [2000, (d) => d.shoot(HEAVY, 0, -52)], [3200, (d) => d.say("It stays put")]]),
  shown("Helped aim", 'assist(stage, shot, kind) in src/core/assist.ts\nIn a level with "puzzle": true, a shot that would miss (red) becomes the closest one that lands (white).',
    [shelf(48, -75, 44)],
    [[500, (d) => d.trace({ angle: -1.25, speed: 8.4 }, false)], [1900, (d) => d.trace({ angle: -1.25, speed: 8.4 }, true)]], { launcher: { x: -30, y: -5 } }),
  shown("Drop", `${MOVES}Drag a pup off the side of its ledge. By itself it can drop 80.`,
    [shelf(-38, -95, 62), shelf(28, -25, 76)],
    [[500, (d) => d.shoot(PLAIN, 0, -38)], [2200, (d) => d.over(1, 1)]]),
  shown("Noodle drop", `${MOVES}In the lineup: "specials": ["noodle"]\nA noodle goes twice as far as the others: 160 by itself, and 340 when a friend lets it down.`,
    [shelf(-38, -108, 62), shelf(28, -10, 76)],
    [[500, (d) => d.shoot(NOODLE, 0, -38)], [2200, (d) => d.over(1, 1)]]),
  shown("Noodle up", `${MOVES}In the lineup: "specials": ["noodle"]\nOne friend underneath gets a noodle 144 up, where others need two.`,
    [shelf(0, -10, 110), shelf(20, -100, 64)],
    [[400, (d) => d.shoot(PLAIN, 0, -10)], [1500, (d) => d.shoot(NOODLE, 0, 26)], [3400, (d) => d.move(2, 1, 20)]]),
  shown("Hang from a friend", `${MOVES}With a friend next to it, a pup dragged off the side hangs there, and drops when the arrow under it is pressed, up to 170 in all. The friend comes to the edge. Heavy pups are too much to hold, and babies can't hold anybody.`,
    [shelf(-38, -127, 68), shelf(28, -24, 76)],
    [[400, (d) => d.shoot(PLAIN, 0, -20)], [1300, (d) => d.shoot(PLAIN, 0, -54)], [2900, (d) => d.over(1, 1)], [4900, (d) => d.letGo(1)]]),
  shown("Pull up", `${MOVES}A pup can be dragged up to a friend it is linked to, who pulls with two tentacles. Not if it is heavy, or if the friend is a baby.`,
    [shelf(-30, -80, 80), shelf(38, -38, 60)],
    [[400, (d) => d.shoot(PLAIN, 0, -14)], [1400, (d) => d.shoot(PLAIN, 1, 28)], [3400, (d) => d.move(2, 0, -10)]]),
  shown("Leg up", `${MOVES}Each friend underneath gives 72 more, two at most. Heavy pups can lift but not be lifted.`,
    [shelf(0, -20, 90), shelf(20, -88, 64)],
    [[400, (d) => d.shoot(PLAIN, 0, 16)], [1700, (d) => d.move(1, 1, 20)], [2900, (d) => { d.say(""); d.shoot(HEAVY, 0, -20); }], [4500, (d) => d.move(1, 1, 20)]]),
  shown("Two friends high", `${MOVES}Two friends underneath reach 144.`,
    [shelf(0, -24, 110), shelf(20, -132, 64)],
    [[400, (d) => d.shoot(PLAIN, 0, 32)], [1300, (d) => d.shoot(PLAIN, 0, 0)], [2200, (d) => d.shoot(PLAIN, 0, -32)], [3700, (d) => d.move(1, 1, 20)]]),
  shown("Climb across", `${MOVES}Along the arms of a friend it is linked to, as long as no wall is between them. Too much for heavy pups.`,
    [shelf(-62, -70, 40), shelf(38, -45, 90)],
    [[400, (d) => d.shoot(PLAIN, 1, 6)], [1500, (d) => d.shoot(PLAIN, 0, -52)], [3400, (d) => d.move(2, 1, 60)]]),
  shown("Squeeze through", "A gap of 18 between two walls is too narrow to fly through (that takes 24) and wide enough to drop, climb or be lifted through.",
    [shelf(-46, -95, 50), shelf(0, -25, 100), wall(-42, -62, 60, 10, { bouncy: true }), wall(37, -62, 62, 10, { bouncy: true })],
    [[500, (d) => d.shoot(PLAIN, 0, -40)], [2200, (d) => d.over(1, 1)]]),
  shown("Reach through a hole", "No arm gets through a wall (apart in src/core/Round.ts). A hole of 12 lets one through, but not a pup (armPath in src/core/arms.ts).",
    [shelf(-54, -35, 40), shelf(6, -35, 40), shelf(64, -35, 36), wall(-25, -60, 8, 70, { bouncy: true }), wall(35, -86, 8, 30, { bouncy: true }), wall(35, -44, 8, 30, { bouncy: true })],
    [[400, (d) => d.shoot(PLAIN, 0, -54)], [1300, (d) => d.shoot(PLAIN, 1, 6)], [2200, (d) => d.shoot(PLAIN, 2, 64)]]),
  shown("Goo ledge", 'In the lineup: "specials": ["goo", null]\nIt sets on the side of anything that isn\'t springy, with room for one pup (splat in src/core/Round.ts).',
    [wall(-50, -75, 14, 120)],
    [[500, (d) => d.shoot(GOO, 0, -31, -60)], [1900, (d) => d.shoot(PLAIN, 1, -21)]]),
  shown("Goo rope", 'In the lineup: "specials": ["goo", null]\nUnder something it runs down into a rope. Pups climb it, and get on to what it hangs from.',
    [shelf(0, -100, 100)],
    [[500, (d) => d.shoot(GOO, 0, 0, -83)], [1900, (d) => d.shoot(PLAIN, 1, 0, -45)], [3500, (d) => d.move(1, 0, 0)]]),
  shown("Launched rope", 'In the lineup: "specials": ["line", null]\nIt hooks on to the ledge it lands on and hangs past its nearer end (hook in src/core/Round.ts). Pups climb up and down it, and step off next to it.',
    [shelf(-20, -112, 56), shelf(52, -40, 40)],
    [[500, (d) => d.shoot(ROPE, 0, 4, -120)], [1900, (d) => d.shoot(PLAIN, 2, 17, -45)], [3500, (d) => d.move(1, 1, 52)]]),
  shown("Goo goes along", "Goo stuck to a piece that slides or drifts goes wherever it goes, with whoever is on it.",
    [wall(18, -50, 14, 70, { slides: [{ pad: 1, x: 0, y: -52 }] }), shelf(-55, -35, 56, { height: 12, pad: { id: 1, by: "heavy" } })],
    [[400, (d) => d.shoot(GOO, 0, 37, -30)], [1700, (d) => d.shoot(PLAIN, 2, 47)], [3000, (d) => d.shoot(HEAVY, 1, -55)]]),
];
