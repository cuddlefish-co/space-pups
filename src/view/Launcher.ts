import Phaser from "phaser";
import type { LevelData, PupKind, Vec } from "../core/types.ts";
import type { Stage } from "../core/Stage.ts";
import { LAUNCH, WORLD } from "../core/rules.ts";
import { type Room, type Shot, Steady, pointAt, pullBack, speedOf, startFlight, stepFlight } from "../core/flight.ts";
import { assist } from "../core/assist.ts";
import { sound } from "./sound.ts";
import { type Mood, PupView } from "./PupView.ts";
import { look } from "./looks.ts";
import { mix } from "./tentacle.ts";
import { pointerIn, toLevel, toScreen, viewOf } from "./screen.ts";
import { CREW, SLINGS } from "./slings.ts";

/** How far the pup is drawn back for each pixel pulled. */
const DRAW_BACK = 27 / LAUNCH.PULL;
const CLICKS = 10;
/** How close to the edge of the window a finger can still pull, in its pixels. */
const EDGE = 12;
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
  /** Since when the crew is away from it. */
  private left: number | null = null;
  /** When the slingshot was last let go, and from where, for the wobble after. */
  private snap: { at: number; from: Vec } | null = null;
  private preview: Phaser.GameObjects.Graphics;
  private pup: PupView | null = null;
  private angle = LAUNCH.DEFAULT_ANGLE;
  private pull = 0;
  /** The press being pulled: which pointer, where it began and how far it can go from there, and the aim then. The aim follows `hand`, which is `to` without the shaking, as of `time`. */
  private grip: { pointer: number; from: Vec; to: Vec; room: Room; hand: Steady; time: number; angle: number } | null = null;
  /** Shows that press: where it began, where it is now, and how hard it pulls. */
  private tether: Phaser.GameObjects.Graphics;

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
    this.tether = scene.add.graphics().setDepth(29);
    drawPosts(scene, this.level.launcher);
    this.crew = standCrew(scene);

    const input = scene.input;
    input.on("pointerdown", (p: Phaser.Input.Pointer, over: unknown[]) => {
      if (over.length || this.paused || this.grip || !this.pup || taken(p)) return;
      this.point(p);
      const from = pointerIn(scene, p);
      this.grip = { pointer: p.id, from, to: from, room: this.roomFrom(from), hand: new Steady(from), time: performance.now(), angle: this.angle };
      this.given = null;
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
    // The aim catches up with a pointer that has stopped
    const settle = () => {
      if (!this.grip) return;
      const { to, hand } = this.grip;
      if (Math.hypot(to.x - hand.at.x, to.y - hand.at.y) > 0.05) this.drag(to);
    };
    scene.events.on("update", settle);
    scene.events.once("shutdown", () => {
      window.removeEventListener("mousemove", follow);
      scene.events.off("update", settle);
    });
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

  /** How far a pointer can go from here before it leaves the window, which can be larger than the game. */
  private roomFrom(from: Vec): Room {
    const box = this.scene.game.canvas.getBoundingClientRect();
    const at = toScreen(this.scene, from);
    const x = box.left + (at.x * box.width) / WORLD.WIDTH;
    const y = box.top + (at.y * box.height) / WORLD.HEIGHT;
    const each = WORLD.WIDTH / box.width / viewOf(this.scene).zoom;
    return { left: (x - EDGE) * each, right: (window.innerWidth - EDGE - x) * each, down: (window.innerHeight - EDGE - y) * each };
  }

  private drag(to: Vec) {
    const grip = this.grip!;
    const { from, angle, room } = grip;
    const { zoom } = viewOf(this.scene);
    const time = performance.now();
    const hand = grip.hand.follow(to, time - grip.time, zoom);
    grip.to = to;
    grip.time = time;
    const before = Math.floor((this.pull / LAUNCH.PULL) * CLICKS);
    const aim = pullBack(angle, { x: hand.x - from.x, y: hand.y - from.y }, LAUNCH.TRAVEL / zoom, room);
    this.angle = aim.angle;
    this.pull = aim.pull;
    const now = Math.floor((this.pull / LAUNCH.PULL) * CLICKS);
    if (now !== before) sound.stretch(now / CLICKS);
    this.draw();
  }

  private release() {
    const { pup, grip } = this;
    // Back where it began, the pointer cancels, even if the aim hasn't caught up with it
    const back = grip && Math.hypot(grip.to.x - grip.from.x, grip.to.y - grip.from.y) < LAUNCH.MIN_PULL;
    const shot = back ? null : this.shot;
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

  /** The last shot that was helped along, kept until the aim or the level changes. */
  private helped: { key: string; shot: Shot } | null = null;

  /** The shot shown last during this pull, which the help sticks to if it can. */
  private given: Shot | null = null;

  private get shot(): Shot | null {
    if (this.pull < LAUNCH.MIN_PULL) return null;
    const shot = { angle: this.angle, speed: speedOf(this.pull) };
    if (!this.level.puzzle || !this.pup) return shot;
    const { kind } = this.pup;
    const key = [shot.angle, shot.speed, kind.special, kind.color, ...this.stage.surfaces.map((s) => s.slid)].join();
    if (this.helped?.key !== key) this.helped = { key, shot: assist(this.stage, shot, kind, this.given ?? undefined) };
    this.given = this.helped.shot;
    return this.helped.shot;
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
    this.drawTether();
    if (!this.pup) return;
    const { x, y } = this.seat;
    this.pup.look(this.angle);
    this.pup.moveTo(x, y);
    for (const c of this.crew) c.look(this.angle);
    if (!this.paused) this.drawPath();
  }

  /** Without the path to show how far a shot goes: a band from where the press began to where it is now. The ring at the start fills up with power, clear of the finger. */
  private drawTether() {
    const g = this.tether.clear();
    if (this.trace || !this.grip || !this.pup) return;
    const { from, to } = this.grip;
    const power = (speedOf(this.pull) - LAUNCH.MIN_SPEED) / (LAUNCH.MAX_SPEED - LAUNCH.MIN_SPEED);
    const pulling = this.pull >= LAUNCH.MIN_PULL;
    // Green for a hop, then yellow, and red for all there is
    const color = !pulling ? 0xc6cffa : power < 0.5 ? mix(0x8fe04a, 0xffd34d, power * 2) : mix(0xffd34d, 0xff5a4d, power * 2 - 1);
    const long = Math.hypot(to.x - from.x, to.y - from.y);
    const [cos, sin] = long ? [(to.x - from.x) / long, (to.y - from.y) / long] : [0, 1];
    const at = (along: number, across: number) => new Phaser.Math.Vector2(from.x + cos * along - sin * across, from.y + sin * along + cos * across);
    const ring = 17;
    if (long > ring) g.fillStyle(color, 0.55).fillPoints([at(ring, -2), at(ring, 2), at(long, 6), at(long, -6)], true);
    g.fillStyle(0x0a0a1e, 0.55).fillCircle(from.x, from.y, ring + 3).lineStyle(5, 0xffffff, 0.25).strokeCircle(from.x, from.y, ring);
    if (pulling) {
      g.lineStyle(5, color).beginPath().arc(from.x, from.y, ring, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.03, power)).strokePath();
      // The way the pup will go, which is the other way
      const [c, s] = [Math.cos(this.angle), Math.sin(this.angle)];
      const tip = (along: number, across: number) => new Phaser.Math.Vector2(from.x + c * along - s * across, from.y + s * along + c * across);
      g.fillStyle(0xffffff).fillPoints([tip(9, 0), tip(-5, 7), tip(-2, 0), tip(-5, -7)], true);
    } else g.fillStyle(0xffffff, 0.8).fillCircle(from.x, from.y, 4);
    if (long > ring) g.fillStyle(color, 0.35).fillCircle(to.x, to.y, 15).lineStyle(3, color).strokeCircle(to.x, to.y, 15).fillStyle(0xffffff).fillCircle(to.x, to.y, 4);
  }

  /** The crew lets go of everything, to help somebody. */
  dismiss() {
    this.left = this.scene.time.now;
    sound.letGo();
  }

  /** They are back where they were and take hold of it again. */
  resume() {
    this.left = null;
    this.crew.forEach((c, i) => {
      c.look(this.angle);
      c.setDepth(crewDepth(i));
    });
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
      away: this.left === null ? undefined : Math.min(1, (now - this.left) / 260),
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

const crewDepth = (i: number) => 5.7 - i * 0.02;

/** The pups who work the launcher, on the ground. */
export function standCrew(scene: Phaser.Scene): PupView[] {
  const ground = { type: "platform" as const, x: 0, y: WORLD.GROUND_Y + 10, width: 1200, height: 20 };
  return Array.from({ length: CREW.count }, (_, i) => {
    const pup = new PupView(scene, { color: i + 1 });
    pup.stand(ground);
    pup.setDepth(crewDepth(i));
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
