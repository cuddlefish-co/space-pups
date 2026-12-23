import Phaser from "phaser";
import type { LevelData, PupKind, Vec } from "../core/types.ts";
import type { Stage } from "../core/Stage.ts";
import { BASE, LAUNCH, PUP, WORLD } from "../core/rules.ts";
import { type Shot, pointAt, pullBack, startFlight, stepFlight } from "../core/flight.ts";
import { sound } from "./sound.ts";
import { COLORS } from "./theme.ts";
import { type Mood, PupView } from "./PupView.ts";
import { drawTentacle } from "./tentacle.ts";

/** How far the pup is drawn back for each pixel pulled. */
const DRAW_BACK = 0.15;
const CLICKS = 10;
/** The two posts the sling hangs between. */
const POST = { apart: BASE.GAP + 5, above: 20 };
/** The rope runs down behind the mat and round this wheel, so the crew can haul along the ground. */
const WHEEL = { x: BASE.LAUNCHER.x, y: WORLD.GROUND_Y - 9, radius: 6 };
/** The pups who haul on the rope: how far back the first one stands, and the gaps between them. */
const CREW = { count: 4, first: 74, gap: 23 };
const [WOOD, WOOD_DARK, WOOD_LIGHT, ROPE, BAND] = [0x9a6b43, 0x6d4729, 0xc49262, 0xe6cf9f, 0xe2645c];

/**
 * A sling between two posts at the bottom of the screen. The next pup sits in it,
 * and a team of pups on the ground hauls it down on a rope. It points at the pointer until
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
  /** The pups on the rope, nearest first. */
  private crew: PupView[] = [];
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
    this.preview = scene.add.graphics().setDepth(3);
    drawPosts(scene, this.level.launcher);
    this.standCrew();

    const input = scene.input;
    input.on("pointerdown", (p: Phaser.Input.Pointer, over: unknown[]) => {
      if (over.length || this.paused || this.grip || !this.pup || taken(p)) return;
      this.point(p);
      this.grip = { pointer: p.id, from: { x: p.worldX, y: p.worldY }, angle: this.angle };
      this.draw();
    });
    input.on("pointermove", (p: Phaser.Input.Pointer, over: unknown[]) => {
      if (this.grip?.pointer === p.id) this.drag({ x: p.worldX, y: p.worldY });
      else if (!this.grip && !p.wasTouch && !over.length && !this.paused && !taken(p)) this.point(p);
    });
    input.on("pointerup", (p: Phaser.Input.Pointer) => {
      if (this.grip?.pointer !== p.id) return;
      this.drag({ x: p.worldX, y: p.worldY });
      this.release();
    });
    input.on("pointerupoutside", (p: Phaser.Input.Pointer) => {
      if (this.grip?.pointer === p.id) this.release();
    });

    // A long pull can leave the canvas, where Phaser stops following the mouse.
    const follow = (e: MouseEvent) => {
      if (!this.grip) return;
      const box = scene.game.canvas.getBoundingClientRect();
      this.drag({
        x: ((e.clientX - box.left) / box.width) * WORLD.WIDTH,
        y: ((e.clientY - box.top) / box.height) * WORLD.HEIGHT,
      });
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

  private point(p: Phaser.Input.Pointer) {
    this.angle = pointAt(this.level.launcher, { x: p.worldX, y: p.worldY }) ?? this.angle;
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

  /** The sling, the rope and the crew, every frame because they wobble after a launch. */
  drawBand(holder: PupView) {
    const g = this.band;
    g.clear();
    const rest = this.level.launcher;
    let at = this.seat;
    let hauled = this.pull * DRAW_BACK;
    if (!this.pup) {
      // Empty: twang back and forth, then hang slack.
      const t = this.snap ? (this.scene.time.now - this.snap.at) / 1000 : 9;
      const swing = Math.exp(-t * 6) * Math.cos(t * 38);
      const from = this.snap?.from ?? rest;
      at = { x: rest.x + (from.x - rest.x) * swing, y: rest.y + 10 + (from.y - rest.y) * swing };
      // The crew stumbles forward again more gently.
      hauled = Math.hypot(from.x - rest.x, from.y - rest.y) * Math.max(0, 1 - t * 2.2) ** 2;
    }

    // Rope from the pouch, round the wheel, and through every pair of tentacles.
    const effort = hauled / (LAUNCH.PULL * DRAW_BACK);
    const floor = WORLD.GROUND_Y - PUP.RADIUS - PUP.LIFT;
    const grips = this.crew.map((c, i) => {
      const strain = this.grip ? Math.sin(this.scene.time.now / 45 + i * 2) * effort * 0.8 : 0;
      c.haul(WHEEL.x - CREW.first - i * CREW.gap - hauled + strain, floor, -0.2 * effort);
      return { x: c.torso.x + 4, y: c.torso.y + 8 };
    });
    const rope = (points: Vec[]) => {
      for (const [width, color] of [[3.6, WOOD_DARK], [2.2, ROPE]] as const) {
        g.lineStyle(width, color).strokePoints(points.map((p) => new Phaser.Math.Vector2(p.x, p.y)));
      }
    };
    g.fillStyle(WOOD_DARK).fillRect(WHEEL.x - 3, WHEEL.y, 6, WORLD.GROUND_Y - WHEEL.y);
    rope([{ x: at.x, y: at.y + 11 }, { x: WHEEL.x + WHEEL.radius, y: WHEEL.y }]);
    const slack = 7 * (1 - effort);
    const [low, first] = [{ x: WHEEL.x, y: WHEEL.y + WHEEL.radius }, grips[0]!];
    rope([low, { x: (low.x + first.x) / 2, y: (low.y + first.y) / 2 + slack }, ...grips, { x: grips.at(-1)!.x - 13, y: grips.at(-1)!.y + 6 }]);
    g.fillStyle(WOOD).fillCircle(WHEEL.x, WHEEL.y, WHEEL.radius).fillStyle(WOOD_DARK).fillCircle(WHEEL.x, WHEEL.y, 3);
    this.crew.forEach((c, i) => {
      if (c.moody) return;
      const grip = grips[i]!;
      for (const s of [-1, 1]) {
        drawTentacle(g, { x: c.torso.x + s * 5, y: c.torso.y + 3 }, { x: c.torso.x + s * 8, y: c.torso.y + 9 }, { x: grip.x + s * 3, y: grip.y }, c.color, 4.4, 3.2, false, COLORS.GLORP);
      }
    });

    // The pup who holds the first link keeps a grip on the post.
    if (!holder.moody) {
      const post = { x: rest.x + POST.apart + 3, y: rest.y - 2 };
      drawTentacle(g, { x: holder.torso.x - 5, y: holder.torso.y + 3 }, { x: (holder.x + post.x) / 2, y: holder.torso.y + 6 }, post, holder.color, 4.4, 3.2, false, COLORS.GLORP);
    }

    // Elastic from each post to the pouch, thinner the further it stretches.
    for (const s of [-1, 1]) {
      const top = { x: rest.x + s * POST.apart, y: rest.y - POST.above + 5 };
      const side = { x: at.x + s * 10, y: at.y + 8 };
      const thick = Math.max(3.5, 6.5 - Math.hypot(side.x - top.x, side.y - top.y) / 22);
      g.lineStyle(thick + 1.6, 0x8f3431).lineBetween(top.x, top.y, side.x, side.y);
      g.lineStyle(thick, BAND).lineBetween(top.x, top.y, side.x, side.y);
      g.fillStyle(BAND).fillCircle(top.x, top.y, 4.5);
    }
    g.fillStyle(WOOD_DARK).fillRoundedRect(at.x - 12, at.y + 3, 24, 11, 5.5);
    g.fillStyle(WOOD).fillRoundedRect(at.x - 10, at.y + 4, 20, 7, 3.5);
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

  private standCrew() {
    const ground = { type: "platform" as const, x: 0, y: WORLD.GROUND_Y + 10, width: 1200, height: 20 };
    for (let i = 0; i < CREW.count; i++) {
      const pup = new PupView(this.scene, { color: i + 1 });
      pup.stand(ground);
      pup.setDepth(5.7 - i * 0.02);
      this.crew.push(pup);
    }
  }
}

/** The two short posts of the sling, standing on the ground, and the mat between them. */
export function drawPosts(scene: Phaser.Scene, { x, y }: Vec) {
  const ground = WORLD.GROUND_Y;
  const top = y - POST.above;
  const g = scene.add.graphics().setDepth(5.4);
  g.fillStyle(0x8f3431).fillRoundedRect(x - BASE.GAP + 6, ground - 5, BASE.GAP * 2 - 12, 8, 4);
  g.fillStyle(BAND).fillRoundedRect(x - BASE.GAP + 6, ground - 5, BASE.GAP * 2 - 12, 4, 2);
  for (const s of [-1, 1]) {
    const post = x + s * POST.apart;
    g.lineStyle(5, WOOD_DARK).lineBetween(post, ground - 26, post + s * 15, ground);
    g.fillStyle(WOOD_DARK).fillRoundedRect(post - 5, top, 10, ground - top + 4, 4);
    g.fillStyle(WOOD).fillRoundedRect(post - 5, top, 7, ground - top + 4, 3);
    g.fillStyle(WOOD_LIGHT).fillRoundedRect(post - 4, top + 1, 3, ground - top, 1.5);
  }
}
