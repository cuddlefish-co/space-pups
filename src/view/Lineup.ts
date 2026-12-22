import Phaser from "phaser";
import type { LevelData, PupKind, SurfaceDef, Vec } from "../core/types.ts";
import { PUP, WORLD } from "../core/rules.ts";
import { type Mood, PupView } from "./PupView.ts";

/** With more pups than this, they wait in two rows. */
const ROW = 7;
/** How much higher the back row stands, so its faces can be counted. */
const BACK_ROW = 17;
/** The widest gap between neighbours. Big crowds stand closer together. */
const GAP = 26;
/** The last place to stand before the edge of the screen. */
const END = WORLD.WIDTH - 18;
/** How far behind the pup at the sling the others wait, so it is clear who is still to go. */
const APART = 44;

const GROUND: SurfaceDef = { type: "platform", x: WORLD.WIDTH / 2, y: WORLD.GROUND_Y + 10, width: WORLD.WIDTH * 2, height: 20 };
const FLOOR = WORLD.GROUND_Y - PUP.RADIUS - PUP.LIFT;

/**
 * The origin: a pup of the sling's crew holds on to the post and to the first link, and
 * never leaves. Behind it waits one pup for each helmet that is left.
 */
export class Lineup {
  /** Front first. */
  private queue: PupView[] = [];
  /** The one who holds the first link. */
  readonly holder: PupView;
  private level: LevelData;
  private rows: number;
  private gap: number;

  constructor(scene: Phaser.Scene, level: LevelData, kinds: PupKind[]) {
    this.level = level;
    this.rows = level.helmets > ROW ? 2 : 1;
    const columns = Math.ceil(level.helmets / this.rows) - 1 + (this.rows - 1) / 2;
    this.gap = Math.min(GAP, (END - level.origin.x - APART) / Math.max(1, columns));
    this.holder = new PupView(scene, { color: 1 });
    this.holder.stand(GROUND);
    this.holder.look(Math.PI);
    this.holder.moveTo(level.origin.x, level.origin.y);
    this.holder.setDepth(5.99);
    for (const kind of kinds) {
      const view = new PupView(scene, kind, undefined, level.magnets !== undefined);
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
  get front(): Vec & { color: number } {
    return { ...this.holder.torso, color: this.holder.color };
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
  rejoin(view: PupView) {
    view.setHelmet(false);
    const i = this.queue.push(view) - 1;
    const to = this.slot(i);
    view.hopTo(to, () => {
      view.stand(GROUND);
      view.moveTo(to.x, to.y);
      view.look(Math.PI);
      this.shuffle();
    });
    this.order();
  }

  /** The pup at the sling says something, or anyone in the line. */
  chirp(how: { pitch?: number; volume?: number }, anyone = false) {
    const { everyone } = this;
    everyone[anyone ? Math.floor(Math.random() * everyone.length) : 0]!.chirp(how);
  }

  /** Everyone still waiting reacts, in a ripple from the front. */
  feel(mood: Mood) {
    this.everyone.forEach((v, i) => v.feel(mood, mood === "hide" ? i * 15 : i * 45));
  }

  /** One small wave from the pup at the sling as another sets off. */
  wave() {
    this.holder.feel("wave");
  }

  /** The waiting pups pair up for a high-five. */
  highFive() {
    const { rows } = this;
    this.queue.forEach((left, i) => {
      // Partners stand in the same row: 0 with 2 and 1 with 3 when there are two.
      const right = this.queue[i + rows];
      if (i % (rows * 2) >= rows || !right) return;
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
    this.queue.forEach((v, i) => v.setDepth(5.98 - i * 0.005 - (i % this.rows) * 0.1));
  }

  private slot(i: number): Vec {
    const back = i % this.rows;
    return {
      x: this.level.origin.x + APART + (Math.floor(i / this.rows) + back / 2) * this.gap,
      y: FLOOR - back * BACK_ROW,
    };
  }

  /** Where dizzy pups sit: at the far end, filling the room the line leaves as it gets shorter. */
  dizzySpot(i: number): Vec {
    const back = i % this.rows;
    return { x: END - (Math.floor(i / this.rows) + back / 2) * this.gap, y: FLOOR - back * BACK_ROW };
  }
}
