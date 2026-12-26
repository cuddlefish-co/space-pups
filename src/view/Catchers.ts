import Phaser from "phaser";
import { CATCH } from "../core/home.ts";
import { PUP, WORLD } from "../core/rules.ts";
import type { SurfaceDef, Vec } from "../core/types.ts";
import type { PupView } from "./PupView.ts";
import { sound } from "./sound.ts";
import { drawLimb } from "./tentacle.ts";
import { COLORS } from "./theme.ts";

/** Where each of the four stands, from the middle: two on each side. */
const PLACES = [-CATCH.WIDTH / 2 + 5, -30, 30, CATCH.WIDTH / 2 - 5];
/** Who holds on to whom, in that order. The mat is what goes across, and the ones on a side also hold each other. */
const ARMS: Array<readonly [number, number, { rise: number; front?: boolean }]> = [
  [0, 3, { rise: 13 }], [0, 3, { rise: 9 }], [1, 2, { rise: 6 }],
  [0, 1, { rise: 3 }], [2, 3, { rise: 3 }],
  [1, 2, { rise: 1, front: true }],
];
/** How long it takes them to join tentacles, and how long someone lies on those, in ms. */
const JOIN = 420;
const LIE = 700;
/** How many times faster than usual they walk. */
const HURRY = 2.1;

/**
 * The pups who work the launcher let go of it, stand together and link their tentacles
 * into a mat, for whoever has to jump down from high up. It gives way under them, and
 * pulls the ones who hold it together.
 */
export class Catchers {
  private scene: Phaser.Scene;
  private back: Phaser.GameObjects.Graphics;
  private front: Phaser.GameObjects.Graphics;
  /** From left to right. */
  private pups: PupView[];
  private posts: Vec[];
  private ground: SurfaceDef;
  private floor: number;
  /** Where the middle of the mat is, once they have got there. */
  private x: number | null = null;
  /** How far they have reached for each other: 1 is linked. */
  private joined = 0;
  /** How far the mat is pushed down, how fast that changes, and how far the one on it would push it lying still. */
  private dent = 0;
  private speed = 0;
  private load = 0;
  private rider: PupView | null = null;

  constructor(scene: Phaser.Scene, crew: PupView[], ground = WORLD.GROUND_Y) {
    this.scene = scene;
    this.pups = [...crew].sort((a, b) => a.x - b.x);
    this.posts = this.pups.map(({ x, y }) => ({ x, y }));
    this.ground = { type: "platform", x: WORLD.WIDTH / 2, y: ground + 10, width: WORLD.WIDTH * 2, height: 20 };
    this.floor = ground - PUP.RADIUS - PUP.LIFT;
    this.back = scene.add.graphics().setDepth(6.15);
    this.front = scene.add.graphics().setDepth(6.5);
    this.pups.forEach((pup, i) => {
      pup.calm();
      pup.hold(0);
      pup.tilt(0);
      pup.setDepth(6.4 + i * 0.005);
    });
    const step = (_: number, delta: number) => this.update(Math.min(delta, 50) / 1000);
    scene.events.on("update", step);
    this.back.once("destroy", () => scene.events.off("update", step));
  }

  /** Go and stand there, link up if they haven't yet, and then say so. */
  goTo(x: number, ready: () => void) {
    this.x = null;
    const ms = Math.max(1, ...this.pups.map((pup, i) => pup.walkTo({ x: x + PLACES[i]!, y: this.floor }, this.ground, HURRY)));
    this.scene.time.delayedCall(ms + 20, () => {
      this.x = x;
      for (const pup of this.pups) pup.look(-Math.PI / 2);
      if (!this.joined) sound.grab();
      this.scene.tweens.add({ targets: this, joined: 1, duration: this.joined ? 1 : JOIN, ease: "Sine.inOut", onComplete: () => {
        sound.link(2);
        this.pups[1]!.chirp({ pitch: 1.2, volume: 0.35 });
        this.scene.time.delayedCall(240, ready);
      } });
    });
  }

  /** Where the middle of a pup is that touches the mat. */
  get top(): Vec {
    const [a, b] = [this.pups[1]!, this.pups[2]!];
    return { x: this.x ?? (a.x + b.x) / 2, y: (a.under.y + b.under.y) / 2 - 7 + this.dent - PUP.RADIUS - PUP.LIFT };
  }

  /** Someone lands on it. The heavier, the deeper. */
  catch(pup: PupView, off: () => void) {
    const heavy = pup.slumps;
    this.rider = pup;
    this.load = heavy ? 9 : 5;
    this.speed = heavy ? 290 : 190;
    sound.cushion(heavy);
    pup.landed();
    this.scene.time.delayedCall(LIE, () => {
      this.rider = null;
      this.load = 0;
      off();
    });
  }

  /** Let go of each other and walk back to where they came from. */
  disband(done: () => void) {
    sound.letGo();
    this.scene.tweens.add({ targets: this, joined: 0, duration: JOIN / 2, onComplete: () => {
      this.x = null;
      for (const pup of this.pups) {
        pup.hold(0);
        pup.tilt(0);
      }
      const ms = Math.max(1, ...this.pups.map((pup, i) => pup.walkTo(this.posts[i]!, this.ground, HURRY)));
      this.scene.time.delayedCall(ms + 20, () => {
        this.back.destroy();
        this.front.destroy();
        done();
      });
    } });
  }

  private update(s: number) {
    // It can be gone since this frame began
    if (!this.back.scene) return;
    // In small steps, or it would shake itself apart when frames are slow
    for (let left = s; left > 0; left -= 0.008) {
      const dt = Math.min(left, 0.008);
      this.speed += ((this.load - this.dent) * 260 - this.speed * 11) * dt;
      this.dent = Phaser.Math.Clamp(this.dent + this.speed * dt, -6, 16);
    }
    if (this.x !== null) this.pups.forEach((pup, i) => {
      // They lean back to keep it tight, and whoever lands on it pulls them in
      const side = i < 2 ? -1 : 1;
      pup.tilt(side * (0.13 - this.dent * 0.014) * this.joined);
      pup.moveTo(this.x! + PLACES[i]! - side * Math.max(0, this.dent) * 0.35, this.floor);
    });
    if (this.rider) {
      const { x, y } = this.top;
      this.rider.stand({ type: "platform", x, y: y + PUP.RADIUS + PUP.LIFT + 10, width: CATCH.WIDTH, height: 20 });
      this.rider.dragTo({ x, y });
    }
    this.draw();
  }

  private draw() {
    this.back.clear();
    this.front.clear();
    if (!this.joined) return;
    this.pups.forEach((pup, i) => pup.hold(3, i === 0 ? 0 : i === 3 ? 3 : i === 1 ? 1 : 2));
    const now = this.scene.time.now;
    ARMS.forEach(([a, b, { rise, front = false }], n) => {
      const [one, other] = [this.pups[a]!, this.pups[b]!];
      const [p, q] = [{ x: one.under.x + one.girth * 0.6, y: one.under.y }, { x: other.under.x - other.girth * 0.6, y: other.under.y }];
      const across = a < 2 && b > 1;
      const steps = across ? 28 : 10;
      const path = Array.from({ length: steps + 1 }, (_, k): Vec => {
        const t = k / steps;
        const x = p.x + (q.x - p.x) * t;
        const u = (x - this.top.x) / 30;
        // Up from under their chins, then flat, and deepest under whoever lies there. They wind round each other
        const flat = Math.sin(Math.PI * t) ** 0.6;
        const wind = across ? Math.sin(t * Math.PI * 5 + n * 1.9) * 2.4 * flat : 0;
        const sag = across ? Math.max(-4, this.dent) * Math.exp(-(u ** 2) * 0.8) * 0.95 : 0;
        return { x, y: p.y + (q.y - p.y) * t - rise * flat + sag + wind + Math.sin(now / 260 + n) * 0.5 * flat };
      });
      const g = front ? this.front : this.back;
      const reach = Math.round((steps / 2) * this.joined);
      if (reach < 1) return;
      const thick = across ? 6.4 : 4.4;
      drawLimb(g, path.slice(0, reach + 1), one.color, thick, across ? 4.6 : 3, across, COLORS.GLORP);
      drawLimb(g, [...path].reverse().slice(0, reach + 1), other.color, thick, across ? 4.6 : 3, across, COLORS.GLORP);
      // The tips curl round each other
      if (this.joined === 1) {
        const { x, y } = path[steps / 2]!;
        g.lineStyle(2, one.color).strokeCircle(x - 1.5, y, 2.6).lineStyle(2, other.color).strokeCircle(x + 1.5, y, 2.6);
      }
    });
  }
}
