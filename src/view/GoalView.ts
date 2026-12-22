import Phaser from "phaser";
import { PARTS, type PartId } from "../core/parts.ts";
import { PUP } from "../core/rules.ts";
import type { Goal, SurfaceDef, Vec } from "../core/types.ts";
import { restingPoint, dist } from "../core/Round.ts";
import { PupView } from "./PupView.ts";
import { drawPart } from "./parts.ts";
import { sound } from "./sound.ts";
import { COLORS } from "./theme.ts";

/** The colour of its snores, and of the circle round it. Helpers on the way snore in blue. */
const DREAM = "#ff9ecb";

/** What the player is trying to reach. */
export interface GoalView {
  /** How much of the way it reaches out to whoever links to it. */
  readonly arm: number;
  /** Where it is right now, so the arm that holds it stays attached. */
  readonly torso: Vec & { color: number };
  /** What the aim says when a shot would get there. */
  readonly called: string;
  chirp(how?: { pitch?: number; volume?: number }): void;
  /** The line has reached it, or let go again. */
  setAwake(awake: boolean): void;
  /** The bubble shrinks as time runs out: 1 is full size, 0 is snug. */
  setAir(left: number): void;
  /** The bubble pops harmlessly and there is another. */
  newBubble(): void;
  rescue(): void;
}

export function showGoal(scene: Phaser.Scene, at: Goal, surfaces: SurfaceDef[], n: number, bubble: boolean): GoalView {
  return at.part ? new PartView(scene, at, at.part, bubble) : new SleepyView(scene, at, surfaces, n, bubble);
}

function blow(scene: Phaser.Scene, at: Vec) {
  const g = scene.add.graphics({ x: at.x, y: at.y }).setDepth(7);
  g.fillStyle(0xbfe6ff, 0.12).fillCircle(0, 0, 32);
  g.lineStyle(2, 0xdff4ff, 0.7).strokeCircle(0, 0, 32);
  g.lineStyle(3, 0xffffff, 0.8).beginPath().arc(0, 0, 25, Math.PI * 1.1, Math.PI * 1.4).strokePath();
  return g;
}

/** Someone to rescue: a pup fast asleep, dreaming in pink, until the line reaches it. */
class SleepyView implements GoalView {
  readonly arm = 0.24;
  readonly called = "the sleeper";
  private scene: Phaser.Scene;
  private at: Vec;
  private pup: PupView;
  private bubble: Phaser.GameObjects.Graphics | null = null;

  constructor(scene: Phaser.Scene, at: Vec, surfaces: SurfaceDef[], n: number, bubble: boolean) {
    this.scene = scene;
    this.at = at;
    this.pup = new PupView(scene, { color: n }, undefined, false, "none");
    this.pup.dream = DREAM;
    const bed = surfaces.find((s) => s.type !== "home" && dist(restingPoint(s, at.x, at.y - 1), at) < 3);
    if (bed) this.pup.stand(bed);
    this.pup.moveTo(at.x, at.y);
    this.pup.setAsleep(true);
    if (bubble) this.bubble = blow(scene, at);
  }

  get torso() {
    return { ...this.pup.torso, color: this.pup.color };
  }

  chirp(how?: { pitch?: number; volume?: number }) {
    this.pup.chirp(how);
  }

  setAwake(awake: boolean) {
    this.pup.setAsleep(!awake);
  }

  setAir(left: number) {
    this.bubble?.setScale(0.85 + left * 0.6);
  }

  newBubble() {
    this.pup.struggle();
  }

  rescue() {
    this.pup.setAsleep(false);
    this.pup.feel("party");
    if (this.bubble) this.scene.tweens.add({ targets: this.bubble, scale: 1.9, alpha: 0, duration: 260 });
    for (let i = 0; i < 5; i++) {
      const heart = this.scene.add.graphics({ x: this.at.x + (i - 2) * 16, y: this.at.y - 24 }).setDepth(8);
      heart.fillStyle(COLORS.GOAL).fillCircle(-3.5, 0, 4.2).fillCircle(3.5, 0, 4.2).fillTriangle(-7.4, 1.8, 7.4, 1.8, 0, 10);
      this.scene.tweens.add({ targets: heart, y: heart.y - 50 - (i % 2) * 18, alpha: 0, duration: 1000, delay: i * 80, onComplete: () => heart.destroy() });
    }
  }
}

/** A four-pointed twinkle around 0,0. */
function twinkle(g: Phaser.GameObjects.Graphics, r: number) {
  g.fillStyle(0xfff6c8).fillTriangle(-r * 0.2, 0, r * 0.2, 0, 0, -r).fillTriangle(-r * 0.2, 0, r * 0.2, 0, 0, r);
  g.fillTriangle(0, -r * 0.2, 0, r * 0.2, -r, 0).fillTriangle(0, -r * 0.2, 0, r * 0.2, r, 0);
}

/** A piece of the ship, glinting where it fell. It can't reach out, so whoever links to it does all the work. */
class PartView implements GoalView {
  readonly arm = 0;
  readonly called: string;
  private scene: Phaser.Scene;
  private at: Vec;
  private part: Phaser.GameObjects.Graphics;
  private glow: Phaser.GameObjects.Graphics;
  private held = false;
  private bubble: Phaser.GameObjects.Graphics | null = null;

  constructor(scene: Phaser.Scene, at: Vec, id: PartId, bubble: boolean) {
    this.scene = scene;
    this.at = { x: at.x, y: at.y };
    this.called = `the ${PARTS[id].name.toLowerCase()}`;
    this.glow = scene.add.graphics({ x: at.x, y: at.y }).setDepth(3);
    for (const [r, a] of [[34, 0.07], [27, 0.09], [20, 0.12]] as const) this.glow.fillStyle(0xffe9a0, a).fillCircle(0, 0, r);
    scene.tweens.add({ targets: this.glow, scale: 1.25, duration: 1100, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    // Pups rest above their tentacles, and a part stands right on the ground.
    this.part = scene.add.graphics({ x: at.x, y: at.y + PUP.RADIUS + PUP.LIFT - 20 }).setDepth(5.5);
    drawPart(this.part, id);
    for (const [i, [x, y]] of ([[-19, -15], [20, -6], [-8, 9]] as const).entries()) {
      const star = scene.add.graphics({ x: at.x + x, y: at.y + y }).setDepth(7).setScale(0);
      twinkle(star, 8);
      scene.tweens.add({ targets: star, scale: 1, angle: 45, duration: 380, yoyo: true, repeat: -1, delay: i * 700, repeatDelay: 1500 });
    }
    if (bubble) this.bubble = blow(scene, at);
  }

  get torso() {
    return { x: this.part.x, y: this.part.y, color: 0xffe9a0 };
  }

  chirp() {
    sound.clink();
  }

  setAwake(held: boolean) {
    if (held === this.held) return;
    this.held = held;
    this.glow.setAlpha(held ? 2 : 1);
    if (held) this.wobble();
  }

  private wobble() {
    this.scene.tweens.add({ targets: this.part, angle: { from: -9, to: 9 }, duration: 90, yoyo: true, repeat: 2, onComplete: () => this.part.setAngle(0) });
  }

  setAir(left: number) {
    this.bubble?.setScale(0.85 + left * 0.6);
  }

  newBubble() {
    this.wobble();
  }

  rescue() {
    if (this.bubble) this.scene.tweens.add({ targets: this.bubble, scale: 1.9, alpha: 0, duration: 260 });
    this.part.setDepth(9);
    this.scene.tweens.add({ targets: this.part, y: this.part.y - 34, scale: 1.5, duration: 420, ease: "Back.out" });
    this.scene.tweens.add({ targets: this.part, angle: { from: -8, to: 8 }, duration: 420, yoyo: true, repeat: -1, delay: 420, ease: "Sine.inOut" });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const star = this.scene.add.graphics({ x: this.at.x, y: this.at.y - 20 }).setDepth(8);
      twinkle(star, 9);
      this.scene.tweens.add({ targets: star, x: star.x + Math.cos(a) * 68, y: star.y + Math.sin(a) * 68, angle: 120, alpha: 0, duration: 900, ease: "Cubic.out", onComplete: () => star.destroy() });
    }
  }
}
