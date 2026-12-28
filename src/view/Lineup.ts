import Phaser from "phaser";
import type { LevelData, PupKind, SurfaceDef, Vec } from "../core/types.ts";
import { BASE, PUP, WORLD, sidesOf } from "../core/rules.ts";
import { hasCollar } from "../core/pupTypes.ts";
import { COLORS } from "./theme.ts";
import { REACTIONS, type ReactionId } from "./reactions.ts";
import { type Mood, PupView } from "./PupView.ts";

/** The widest gap between neighbours. Big crowds stand closer together. */
const GAP = 22;
/** How far behind the pup at the sling the others wait, so it is clear who is still to go. */
const APART = 40;

export const GROUND: SurfaceDef = { type: "platform", x: WORLD.WIDTH / 2, y: WORLD.GROUND_Y + 10, width: WORLD.WIDTH * 2, height: 20 };
/** What the holder stands on, so the first link can reach the lowest platforms. */
const BLOCK: SurfaceDef = { type: "platform", x: BASE.ORIGIN.x, y: (BASE.ORIGIN.y + PUP.RADIUS + PUP.LIFT + WORLD.GROUND_Y) / 2, width: 30, height: WORLD.GROUND_Y - BASE.ORIGIN.y - PUP.RADIUS - PUP.LIFT };
export const FLOOR = WORLD.GROUND_Y - PUP.RADIUS - PUP.LIFT;

/**
 * The origin: a pup of the sling's crew holds on to the post and to the first link, and
 * never leaves. Behind it waits one pup for each helmet that is left.
 */
export class Lineup {
  /** Front first. */
  private queue: PupView[] = [];
  /** The one who holds the first link. */
  readonly holder: PupView;
  private scene: Phaser.Scene;
  private level: LevelData;
  private gap: number;
  /** The last place to stand before the side. */
  private end: number;

  constructor(scene: Phaser.Scene, level: LevelData, kinds: PupKind[]) {
    this.scene = scene;
    this.level = level;
    this.end = sidesOf(level)[1] - 18;
    this.gap = Math.min(GAP, (this.end - level.origin.x - APART) / Math.max(1, level.helmets - 1));
    this.holder = standHolder(scene, !level.ladder);
    for (const kind of kinds) {
      const view = new PupView(scene, kind, undefined, hasCollar(kind, level));
      view.stand(GROUND);
      view.look(Math.PI);
      this.queue.push(view);
    }
    this.queue.forEach((v, i) => {
      // Counted from the back, so everyone keeps their voice after a rewind.
      v.voice = this.queue.length - i;
      const at = this.slot(i);
      v.moveTo(at.x, at.y);
    });
    this.order();
  }

  /** Where links to the origin start. */
  get front(): Vec & { color: number; skin: number; under: Vec } {
    return { ...this.holder.torso, under: this.holder.under, color: this.holder.color, skin: this.holder.skin };
  }

  /** How many are waiting, which is how many helmets are left. */
  get waiting(): number {
    return this.queue.length;
  }

  private get everyone(): PupView[] {
    return [this.holder, ...this.queue];
  }

  /** The front pup leaves for the sling and the others shuffle up. */
  take(): PupView {
    const view = this.queue.shift()!;
    view.setDepth(6);
    this.shuffle();
    return view;
  }

  /** A pup is back, and hands its helmet in until it is its turn again. */
  rejoin(view: PupView, i = this.queue.length) {
    view.setHelmet(false);
    this.queue.splice(i, 0, view);
    const to = this.slot(i);
    view.hopTo(to, () => {
      view.stand(GROUND);
      view.moveTo(to.x, to.y);
      view.look(Math.PI);
      this.shuffle();
    });
    this.shuffle();
  }

  /** A pup that missed from low down lands on its feet and walks back to the end of the line. `done` is called when it is there. */
  comeBack(view: PupView, done: () => void) {
    this.queue.push(view);
    this.order();
    view.touchDown(() => {
      const ms = view.walkTo(this.slot(this.queue.indexOf(view)), GROUND, 1.6);
      view.chirp();
      view.look(Math.PI);
      this.scene.time.delayedCall(ms, done);
    });
  }

  /** One of the waiting pups steps to the front. */
  toFront(i: number) {
    this.queue.unshift(...this.queue.splice(i, 1));
    this.shuffle();
  }

  /** Where everyone waiting is, front first. */
  get spots(): Vec[] {
    return this.queue.map(({ x, y }) => ({ x, y }));
  }

  /** Which waiting pup is at a point, counting from the front, or -1. */
  at(p: Vec): number {
    const near = this.queue.map((v) => Math.hypot((v.x - p.x) * 1.5, v.y + 8 - p.y));
    const i = near.indexOf(Math.min(...near));
    return i >= 0 && near[i]! < 30 ? i : -1;
  }

  /** The pup at the sling says something, or anyone in the line. */
  chirp(how: { pitch?: number; volume?: number }, anyone = false) {
    const { everyone } = this;
    everyone[anyone ? Math.floor(Math.random() * everyone.length) : 0]!.chirp(how);
  }

  /** Everyone still waiting reacts, in a ripple from the front. */
  feel(mood: Mood) {
    this.everyone.forEach((v, i) => v.feel(mood, i * 45));
  }

  /** Everyone still waiting takes it badly for a moment. */
  react(id: ReactionId) {
    this.everyone.forEach((v, i) => REACTIONS[id].start(v, { delay: i * 15 }));
  }

  /** One small wave from the pup at the sling as another sets off. */
  wave() {
    this.holder.feel("wave");
  }

  /** The waiting pups pair up for a high-five. */
  highFive() {
    this.queue.forEach((left, i) => {
      const right = this.queue[i + 1];
      if (i % 2 || !right) return;
      right.highFive(-1, this.gap, i * 25);
      left.highFive(1, this.gap, i * 25);
    });
  }

  private shuffle() {
    this.order();
    this.queue.forEach((v, i) => {
      if (!v.hopping) v.walkTo(this.slot(i), GROUND);
    });
  }

  private order() {
    this.queue.forEach((v, i) => v.setDepth(5.98 - i * 0.005));
  }

  private slot(i: number): Vec {
    return { x: this.level.origin.x + APART + i * this.gap, y: FLOOR };
  }

  /** Makes room for so many more who come home, behind the ones who never left, and says where each of them goes. */
  welcome(n: number): Vec[] {
    this.gap = Math.min(GAP, (this.end - this.level.origin.x - APART) / Math.max(1, this.queue.length + n - 1));
    this.shuffle();
    return Array.from({ length: n }, (_, i) => this.slot(this.queue.length + i));
  }

  /** Where dizzy pups sit: at the far end, filling the room the line leaves as it gets shorter. */
  dizzySpot(i: number): Vec {
    return { x: this.end - i * this.gap, y: FLOOR };
  }
}

/** The pup who holds the first link, on its block. Where there is a ladder it has nothing to hold, and stands on the ground. */
export function standHolder(scene: Phaser.Scene, block = true): PupView {
  const { x, y, width = 0, height = 0 } = BLOCK;
  const [left, top] = [x - width / 2, y - height / 2];
  if (!block) {
    const holder = new PupView(scene, { color: 1 });
    holder.stand(GROUND);
    holder.look(Math.PI);
    holder.moveTo(BASE.ORIGIN.x, FLOOR);
    holder.setDepth(5.99);
    return holder;
  }
  const g = scene.add.graphics().setDepth(5.3);
  g.fillStyle(COLORS.PLATFORM).fillRoundedRect(left, top, width, height + 2, 4);
  g.fillStyle(COLORS.PLATFORM_TOP).fillRoundedRect(left, top, width, 5, 2.5);
  const holder = new PupView(scene, { color: 1 });
  holder.stand(BLOCK);
  holder.look(Math.PI);
  holder.moveTo(BASE.ORIGIN.x, BASE.ORIGIN.y);
  holder.setDepth(5.99);
  return holder;
}
