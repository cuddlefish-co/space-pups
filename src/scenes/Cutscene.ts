import Phaser from "phaser";
import { WORLD } from "../core/rules.ts";
import type { Vec } from "../core/types.ts";
import { stopMusic } from "../view/music.ts";
import { onScreen } from "../view/screen.ts";
import { context, sound } from "../view/sound.ts";
import { button, label, setupCamera } from "../view/theme.ts";

const { WIDTH, HEIGHT } = WORLD;

/** A story told without words. A tap pauses it, and it can be skipped. */
export abstract class Cutscene extends Phaser.Scene {
  /** Never seen before, so the game starts after it. */
  protected first = false;
  private air!: Phaser.GameObjects.Graphics;
  private puffs: Array<Vec & { vx: number; vy: number; r: number; age: number; life: number; color: number }> = [];
  /** Only there while the story is running. */
  private controls: Array<{ destroy(): void }> = [];
  /** Time in the story, which stands still while it is paused. */
  protected clock = 0;

  /** Draws whatever moves, every frame. */
  protected abstract draw(time: number, seconds: number): void;

  /** Call this first in `init`. */
  protected begin() {
    this.puffs = [];
    this.clock = 0;
  }

  /** The smoke, the buttons and the pausing. */
  protected stage() {
    // Only the sounds of the story itself
    stopMusic();
    this.air = this.add.graphics().setDepth(8);
    this.input.on("pointerup", (_p: unknown, over: unknown[]) => over.length || this.hold());
    this.input.keyboard?.on("keydown-SPACE", () => this.hold());
    // They stay put when the view of the story moves
    const hint = onScreen(this, () => label(this, WIDTH / 2, HEIGHT - 14, "Tap to pause", 13, "#ffe6cc").setAlpha(0.6).setDepth(40));
    this.controls = [onScreen(this, () => button(this, WIDTH - 60, 40, 96, 46, "Skip", () => this.leave()).setDepth(40)), hint];
    this.events.on("pause", () => hint.setVisible(false));
    this.events.on("resume", () => hint.active && hint.setVisible(true));
    this.events.once("shutdown", () => this.events.off("pause").off("resume"));
  }

  override update(_time: number, delta: number) {
    const s = Math.min(delta, 50) / 1000;
    this.draw((this.clock += delta), s);
    this.air.clear();
    this.puffs = this.puffs.filter((p) => (p.age += s * 1000) < p.life);
    for (const p of this.puffs) {
      p.x += p.vx * s;
      p.y += p.vy * s;
      p.vx *= 1 - s * 1.6;
      p.vy *= 1 - s * 1.6;
      const t = p.age / p.life;
      this.air.fillStyle(p.color, 0.5 * (1 - t)).fillCircle(p.x, p.y, p.r * (0.5 + t));
    }
  }

  protected puff(at: Vec, color: number, r: number, life: number, speed: number, wind = 0) {
    const a = -Math.PI * Math.random();
    this.puffs.push({ ...at, vx: Math.cos(a) * speed + wind, vy: Math.sin(a) * speed, r: r * (0.6 + Math.random() * 0.7), age: 0, life, color });
  }

  /** All of the smoke is gone at once, for a cut to another place. */
  protected clearAir() {
    this.puffs = [];
  }

  /** Everything stops where it is until the next tap. */
  private hold() {
    if (!this.controls.length) return;
    void context()?.suspend();
    this.scene.pause();
    this.scene.launch("PausedScene", { over: this.scene.key });
  }

  /** Back to the page of its world. */
  leave() {
    this.scene.start("MenuScene", {});
  }

  // Everything below waits on the scene's own clock, so nothing carries on once the scene is left.

  protected wait(ms: number) {
    return new Promise<void>((done) => this.time.delayedCall(ms, done));
  }

  protected move(targets: object, to: object, duration: number, ease = "Sine.inOut") {
    return new Promise<void>((onComplete) => this.tweens.add({ targets, ...to, duration, ease, onComplete: () => onComplete() }));
  }

  /** The whole crew at once, from inside the ship. */
  protected chorus(pitch: number) {
    [0, 1, 2].forEach((i) => this.time.delayedCall(i * 110, () => sound.chirp("gurgle", i * 5 + 2, { pitch: pitch * (1 + i * 0.08), volume: 0.35 })));
  }

  /** From here on there is nothing left to pause or skip. */
  protected endControls() {
    this.controls.forEach((c) => c.destroy());
    this.controls = [];
  }
}

/** Laid over the story while it is paused. A tap anywhere carries on. */
export class PausedScene extends Phaser.Scene {
  constructor() {
    super("PausedScene");
  }

  create({ over }: { over: string }) {
    setupCamera(this);
    // The picture stays in full view behind the words
    this.cameras.main.setBackgroundColor("rgba(0,0,0,0)");
    label(this, WIDTH / 2, 112, "Paused", 52).setStroke("#0a0a1e", 7);
    label(this, WIDTH / 2, 160, "Tap to carry on", 22, "#ffe6cc").setStroke("#0a0a1e", 5);
    const carryOn = () => {
      void context()?.resume();
      this.scene.resume(over);
      this.scene.stop();
    };
    button(this, WIDTH - 60, 40, 96, 46, "Skip", () => {
      carryOn();
      (this.scene.get(over) as Cutscene).leave();
    });
    this.input.on("pointerup", (_p: unknown, over: unknown[]) => over.length || carryOn());
    this.input.keyboard?.on("keydown-SPACE", carryOn);
  }
}
