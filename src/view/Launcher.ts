import Phaser from "phaser";
import type { LevelData, PupKind, Vec } from "../core/types.ts";
import type { Stage } from "../core/Stage.ts";
import { LAUNCH, WORLD } from "../core/rules.ts";
import { type Shot, pointAt, pullBack, startFlight, stepFlight } from "../core/flight.ts";
import { sound } from "./sound.ts";
import { type Mood, PupView } from "./PupView.ts";
import { look } from "./looks.ts";
import { pointerIn, toLevel } from "./screen.ts";
import { CREW, SLINGS } from "./slings.ts";

/** How far the pup is drawn back for each pixel pulled. */
const DRAW_BACK = 0.15;
const CLICKS = 10;
/**
 * What launches the pups, at the bottom of the screen. The next pup sits in it and a team of
 * pups on the ground works it. How it looks depends on the world (see slings.ts). It points at the pointer until
 * the player presses, pulls back and lets go: the pup flies the opposite way to the pull, and a longer pull flies further.
 * Letting go without pulling cancels.
 */
export class Launcher {
  /** Where the current aim would touch down, or null if it misses. */
  target: (Vec & { surface: number; ticks: number }) | null = null;
  /** Whether to draw the path. Without it there is no target either. */
  trace = true;
  /** Set while the player has hold of a landed pup, or the level is over. */
  private paused = false;
  private level: LevelData;
  private stage: Stage;
  private onLaunch: (pup: PupView, shot: Shot, from: Vec) => void;
  private scene: Phaser.Scene;
  private band: Phaser.GameObjects.Graphics;
  /** The part of the launcher in front of the pup. */
  private glass: Phaser.GameObjects.Graphics;
  /** The pups who work it, nearest first. */
  readonly crew: PupView[];
  /** When the slingshot was last let go, and from where, for the wobble after. */
  private snap: { at: number; from: Vec } | null = null;
  private preview: Phaser.GameObjects.Graphics;
  private pup: PupView | null = null;
  private angle = LAUNCH.DEFAULT_ANGLE;
  private pull = 0;
  /** The press being pulled: which pointer, where it began, and the aim then. */
  private grip: { pointer: number; from: Vec; angle: number } | null = null;

  /** `taken` says whether a pointer belongs to something else, such as a landed pup. */
  constructor(
    scene: Phaser.Scene, stage: Stage,
    taken: (p: Phaser.Input.Pointer) => boolean, onLaunch: (pup: PupView, shot: Shot, from: Vec) => void,
  ) {
    this.stage = stage;
    this.level = stage.level;
    this.onLaunch = onLaunch;
    this.scene = scene;
    this.band = scene.add.graphics().setDepth(5.9);
    this.glass = scene.add.graphics().setDepth(6.1);
    this.preview = scene.add.graphics().setDepth(3);
    drawPosts(scene, this.level.launcher);
    this.crew = standCrew(scene);

    const input = scene.input;
    input.on("pointerdown", (p: Phaser.Input.Pointer, over: unknown[]) => {
      if (over.length || this.paused || this.grip || !this.pup || taken(p)) return;
      this.point(p);
      this.grip = { pointer: p.id, from: pointerIn(scene, p), angle: this.angle };
      this.draw();
    });
    input.on("pointermove", (p: Phaser.Input.Pointer, over: unknown[]) => {
      if (this.grip?.pointer === p.id) this.drag(pointerIn(scene, p));
      else if (!this.grip && !p.wasTouch && !over.length && !this.paused && !taken(p)) this.point(p);
    });
    input.on("pointerup", (p: Phaser.Input.Pointer) => {
      if (this.grip?.pointer !== p.id) return;
      this.drag(pointerIn(scene, p));
      this.release();
    });
    input.on("pointerupoutside", (p: Phaser.Input.Pointer) => {
      if (this.grip?.pointer === p.id) this.release();
    });

    // A long pull can leave the canvas, where Phaser stops following the mouse.
    const follow = (e: MouseEvent) => {
      if (!this.grip) return;
      const box = scene.game.canvas.getBoundingClientRect();
      this.drag(toLevel(scene, {
        x: ((e.clientX - box.left) / box.width) * WORLD.WIDTH,
        y: ((e.clientY - box.top) / box.height) * WORLD.HEIGHT,
      }));
    };
    window.addEventListener("mousemove", follow);
    scene.events.once("shutdown", () => window.removeEventListener("mousemove", follow));
  }

  setTrace(trace: boolean) {
    this.trace = trace;
    this.draw();
  }

  /** Redraw the path, for levels where things move while the player aims. */
  refresh() {
    if (this.pup && this.pull) this.draw();
  }

  get loaded(): boolean {
    return this.pup !== null;
  }

  /** Put an item on the next pup, or take it off. */
  dress(kind: PupKind) {
    this.pup?.dress(kind);
    this.draw();
  }

  get aiming(): boolean {
    return this.grip !== null;
  }

  pause(paused: boolean) {
    this.paused = paused;
    this.grip = null;
    this.pull = 0;
    this.draw();
  }

  load(pup: PupView) {
    this.pup = pup;
    this.draw();
  }

  /** The pup gets out again, to make way for another. */
  unload(): PupView {
    const pup = this.pup!;
    this.pup = null;
    this.draw();
    return pup;
  }

  private point(p: Phaser.Input.Pointer) {
    this.angle = pointAt(this.level.launcher, pointerIn(this.scene, p)) ?? this.angle;
    this.draw();
  }

  private drag(to: Vec) {
    const { from, angle } = this.grip!;
    const before = Math.floor((this.pull / LAUNCH.PULL) * CLICKS);
    const aim = pullBack(angle, { x: to.x - from.x, y: to.y - from.y }, WORLD.HEIGHT - 20 - from.y);
    this.angle = aim.angle;
    this.pull = aim.pull;
    const now = Math.floor((this.pull / LAUNCH.PULL) * CLICKS);
    if (now !== before) sound.stretch(now / CLICKS);
    this.draw();
  }

  private release() {
    const { pup, shot } = this;
    const from = this.seat;
    this.grip = null;
    this.pull = 0;
    if (pup && shot) {
      this.pup = null;
      this.snap = { at: this.scene.time.now, from };
      this.onLaunch(pup, shot, from);
    }
    this.draw();
  }

  private get shot(): Shot | null {
    if (this.pull < LAUNCH.MIN_PULL) return null;
    const power = (this.pull - LAUNCH.MIN_PULL) / (LAUNCH.PULL - LAUNCH.MIN_PULL);
    return { angle: this.angle, speed: LAUNCH.MIN_SPEED + (LAUNCH.MAX_SPEED - LAUNCH.MIN_SPEED) * power };
  }

  /** Where the pup sits: drawn back from the launch point while pulling. */
  get seat(): Vec {
    const { x, y } = this.level.launcher;
    const back = this.pull * DRAW_BACK;
    return { x: x - Math.cos(this.angle) * back, y: y - Math.sin(this.angle) * back };
  }

  private draw() {
    this.preview.clear();
    this.target = null;
    if (!this.pup) return;
    const { x, y } = this.seat;
    this.pup.look(this.angle);
    this.pup.moveTo(x, y);
    for (const c of this.crew) c.look(this.angle);
    if (!this.paused) this.drawPath();
  }

  feel(mood: Mood) {
    this.crew.forEach((c, i) => c.feel(mood, i * 45));
  }

  /** The launcher and its crew, every frame because they wobble after a launch. */
  drawBand() {
    const { band, glass, crew, angle, scene: { time: { now } } } = this;
    band.clear();
    glass.clear();
    const rest = this.level.launcher;
    let at = this.seat;
    let hauled = this.pull * DRAW_BACK;
    const since = this.snap ? (now - this.snap.at) / 1000 : 9;
    if (!this.pup) {
      // Empty: twang back and forth, then hang slack.
      const swing = Math.exp(-since * 6) * Math.cos(since * 38);
      const from = this.snap?.from ?? rest;
      at = { x: rest.x + (from.x - rest.x) * swing, y: rest.y + 10 + (from.y - rest.y) * swing };
      // The crew stumbles forward again more gently.
      hauled = Math.hypot(from.x - rest.x, from.y - rest.y) * Math.max(0, 1 - since * 2.2) ** 2;
    }
    SLINGS[look().sling].draw(band, glass, {
      at, rest, angle, hauled, since, crew, effort: hauled / (LAUNCH.PULL * DRAW_BACK), loaded: this.pup !== null, time: now,
    });
  }

  private drawPath() {
    const g = this.preview;
    const { launcher } = this.level;
    const { shot } = this;
    if (!shot || !this.trace) {
      // Not pulled yet, or no trace: only show which way the sling points.
      for (let d = 44; d < 150; d += 14) {
        g.fillStyle(0xffffff, 0.6 * (1 - d / 160)).fillCircle(launcher.x + Math.cos(this.angle) * d, launcher.y + Math.sin(this.angle) * d, 2.6);
      }
      return;
    }
    const f = startFlight(launcher, shot, this.pup!.kind);
    const stage = this.stage.clone();
    for (let i = 1; ; i++) {
      stage.tick();
      const event = stepFlight(f, stage);
      if (event?.type === "land") this.target = { x: f.x, y: f.y, surface: event.surface, ticks: i };
      if (event?.type === "land" || event?.type === "miss") break;
      if (i % 3 === 0) g.fillStyle(0xffffff, 0.75).fillCircle(f.x, f.y, 2.6);
    }
    if (!this.target) {
      g.lineStyle(4, 0xff5566);
      g.lineBetween(f.x - 9, f.y - 9, f.x + 9, f.y + 9).lineBetween(f.x - 9, f.y + 9, f.x + 9, f.y - 9);
    }
  }
}

/** The pups who work the launcher, on the ground. */
export function standCrew(scene: Phaser.Scene): PupView[] {
  const ground = { type: "platform" as const, x: 0, y: WORLD.GROUND_Y + 10, width: 1200, height: 20 };
  return Array.from({ length: CREW.count }, (_, i) => {
    const pup = new PupView(scene, { color: i + 1 });
    pup.stand(ground);
    pup.setDepth(5.7 - i * 0.02);
    return pup;
  });
}

/** This world's launcher and its crew, standing still with nobody in it. */
export function drawAtRest(scene: Phaser.Scene, rest: Vec) {
  drawPosts(scene, rest);
  SLINGS[look().sling].draw(scene.add.graphics().setDepth(5.9), scene.add.graphics().setDepth(6.1), {
    at: { x: rest.x, y: rest.y + 10 }, rest, angle: LAUNCH.DEFAULT_ANGLE, effort: 0, hauled: 0, since: 9, loaded: false, time: 0, crew: standCrew(scene),
  });
}

/** The parts of this world's launcher that never move. */
export function drawPosts(scene: Phaser.Scene, at: Vec) {
  SLINGS[look().sling].stand(scene.add.graphics().setDepth(5.4), at);
}
