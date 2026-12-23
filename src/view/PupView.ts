import Phaser from "phaser";
import type { PupKind, SurfaceDef, Vec } from "../core/types.ts";
import { PUP, WORLD, hangs, has } from "../core/rules.ts";
import type { OutfitId } from "../core/shop.ts";
import { outfit } from "./storage.ts";
import { angleDiff, dist } from "../core/Round.ts";
import { drawTentacle, mix } from "./tentacle.ts";
import { VOICES, chirpOf } from "./chirp.ts";
import { sound } from "./sound.ts";
import { drawHelmet } from "./helmet.ts";
import { COLORS, label } from "./theme.ts";

const LEGS = 6;
const STANCE = 14; // how far the outer feet stand from the middle
const GROUND: SurfaceDef = {
  type: "platform", x: WORLD.WIDTH / 2, y: WORLD.GROUND_Y + 10, width: WORLD.WIDTH * 2, height: 20,
};
const WALK_SPEED = 85; // pixels per second
/** Dizzy pups sit still this long, in ms, then walk over to the others at this speed. */
const DIZZY_FOR = 1500;
const WANDER_SPEED = 55;
/** Every ordinary pup is this big, wherever it is. */
export const PUP_SIZE = 0.54;
/** How high the middle of a pup of size 1 sits above whatever it stands on. */
export const STAND = 35;
/** How much narrower everything about the head is than it would otherwise be. */
export const SLIM = 0.8;

/** How big the head is next to the tentacles. */
const HEAD_SCALE = 0.78;
/** Babies are smaller. */
const BABY = { size: 0.74 };

/** How waiting pups feel about the last launch. */
export type Mood = "wave" | "hide" | "party";
const MOODS = {
  wave: { duration: 650, hops: 1, height: 5 },
  hide: { duration: 1500, hops: 0, height: 0 },
  party: { duration: 1900, hops: 5, height: 34 },
};

/** One pup: a green alien cat on six tentacles. */
export class PupView {
  readonly color: number;
  kind: PupKind;
  /** Which of the chirps is its own. */
  voice = Math.floor(Math.random() * VOICES);
  private outfit: OutfitId;
  private helmet: { steerable: boolean } | null = null;
  /** Where it is in the game, which counts every pup as the same height above its surface. */
  private at: Vec = { x: 0, y: 0 };
  /** The colour of its snores. */
  dream = "#b8c4ff";
  /** In the middle of a hop to somewhere. */
  hopping = false;
  private sail: Phaser.GameObjects.Graphics | null = null;
  /** Collar colour on levels with magnets, to show which one pulls this pup. */
  private collar: number | null;
  /** Raised to cheer, or over the eyes. */
  private arms: Phaser.GameObjects.Graphics;
  private mood: Phaser.Tweens.Tween | null = null;
  /** How far off the ground a hop has taken it. */
  private hop = 0;
  private scene: Phaser.Scene;
  private body: Phaser.GameObjects.Container;
  private legs: Phaser.GameObjects.Graphics;
  private glint: Phaser.GameObjects.Graphics;
  /** Which way the pup is flying, so its tentacles trail behind. */
  private heading: number | null = null;
  private flying: number | null = null;
  /** What the pup is standing on; null in the air. */
  private surface: SurfaceDef | null = null;
  /** Where it stands relative to the surface, so it rides along when that moves. */
  private rel: Vec = { x: 0, y: 0 };
  private asleep = false;
  /** The bubble a black hole sends it down in. */
  private bubble: Phaser.GameObjects.Graphics | null = null;
  private breath: Phaser.Tweens.Tween | null = null;
  private zzz: Phaser.GameObjects.Text | null = null;
  private stride = 0;
  private size = PUP_SIZE;
  private swirls: Phaser.GameObjects.Graphics[] = [];
  /** It has left the scene. */
  gone = false;
  private walk: Phaser.Tweens.Tween | null = null;
  private pin: Phaser.GameObjects.Graphics;
  private head: Phaser.GameObjects.Graphics;
  /** Rocket pups only. */
  private flames: Phaser.GameObjects.Graphics;
  /** Pups with no neighbour yet are drawn darker. */
  private dim = false;

  constructor(scene: Phaser.Scene, kind: PupKind, size = PUP_SIZE, collared = false, wearing: OutfitId = outfit()) {
    this.outfit = wearing;
    this.scene = scene;
    this.kind = kind;
    this.color = COLORS.PUPS[kind.color % COLORS.PUPS.length]!;
    this.collar = collared ? COLORS.MAGNETS[kind.color]! : null;
    this.legs = scene.add.graphics().setDepth(4);
    this.head = scene.add.graphics();
    this.redraw();
    this.glint = scene.add.graphics();
    this.glint.fillStyle(0xffffff, 0.95).fillCircle(-7.9 * SLIM, -0.3, 0.65).fillCircle(8.9 * SLIM, -0.3, 0.65);
    this.arms = scene.add.graphics();
    this.flames = scene.add.graphics();
    this.body = scene.add.container(0, 0, [this.flames, this.head, this.glint, this.arms]).setDepth(6);
    // Shown on pups the player has put somewhere on purpose.
    this.pin = scene.add.graphics().setVisible(false);
    this.pin.lineStyle(2, 0xffffff, 0.9).lineBetween(0, -28, 0, -36);
    this.pin.fillStyle(0xff5566).fillCircle(0, -39, 4.5);
    this.body.add(this.pin);
    for (const part of [this.flames, this.head, this.glint, this.arms]) part.setScale(HEAD_SCALE);
    this.setSize(has(kind, "baby") ? size * BABY.size : size);
  }

  /** How far the body is drawn from where it is in the game: down on to its legs, and lower still when asleep. */
  private get sink(): Vec {
    const { surface } = this;
    if (!surface || hangs(surface)) return { x: 0, y: 0 };
    const foot = footing(surface, this.at, 0);
    const far = Math.hypot(foot.x - this.at.x, foot.y - this.at.y) || 1;
    const by = Math.max(0, PUP.RADIUS + PUP.LIFT - STAND * this.size) + (this.asleep ? 10 * this.size : 0);
    return { x: ((foot.x - this.at.x) / far) * by, y: ((foot.y - this.at.y) / far) * by };
  }

  /** Say something in its own voice. */
  chirp(how?: { pitch?: number; volume?: number }) {
    sound.chirp(chirpOf(this.kind), this.voice, how);
  }

  /** It missed, and sounds like it. */
  sigh() {
    sound.chirp("sadGurgle", this.voice, { pitch: has(this.kind, "baby") ? 1.35 : 1 });
  }

  get x() {
    return this.at.x;
  }
  get y() {
    return this.at.y;
  }

  /** Where the body is drawn, hops included, so arms stay attached to it. */
  get torso(): Vec {
    return { x: this.body.x, y: this.body.y };
  }

  get sleeping(): boolean {
    return this.asleep;
  }

  moveTo(x: number, y: number) {
    if (this.surface) this.rel = { x: x - this.surface.x, y: y - this.surface.y };
    this.at = { x, y };
    const { sink } = this;
    this.body.setPosition(x + sink.x, y - this.hop + sink.y);
    this.zzz?.setPosition(this.body.x + 15, this.body.y - 20);
    this.drawLegs();
  }

  /** Keep up with a moving surface. */
  ride() {
    if (!this.surface) return;
    const [x, y] = [this.surface.x + this.rel.x, this.surface.y + this.rel.y];
    if (Math.abs(x - this.x) + Math.abs(y - this.y) > 0.01) this.moveTo(x, y);
  }

  setAsleep(asleep: boolean) {
    if (this.asleep === asleep) return;
    const { x, y } = this;
    this.asleep = asleep;
    this.moveTo(x, y);
    this.redraw();
    this.glint.setVisible(!asleep);
    this.zzz?.destroy();
    this.zzz = null;
    if (asleep) {
      this.zzz = label(this.scene, this.body.x + 15, this.body.y - 20, "z z", 15, this.dream).setDepth(6);
      this.scene.tweens.add({ targets: this.zzz, alpha: { from: 0.3, to: 1 }, duration: 900, yoyo: true, repeat: -1 });
      this.breath = this.scene.tweens.add({ targets: this.body, scaleY: this.size * 1.06, duration: 1500, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    } else {
      this.breath?.remove();
      this.setSize(this.size);
      this.cheer(0);
    }
  }

  /** The one size all pups share, except mega pups and babies. */
  get full(): number {
    return has(this.kind, "mega") ? PUP_SIZE * 1.4 : has(this.kind, "baby") ? PUP_SIZE * BABY.size : PUP_SIZE;
  }

  /** Pups put a helmet on to be launched, and keep it on once they have landed. */
  setHelmet(on: boolean, steerable = false) {
    this.helmet = on ? { steerable } : null;
    this.redraw();
  }

  dress(kind: PupKind) {
    const { x, y } = this;
    this.kind = kind;
    this.setSize(this.full);
    this.moveTo(x, y);
    this.redraw();
  }

  private redraw() {
    this.head.clear();
    if (has(this.kind, "rocket")) drawJets(this.head);
    if (has(this.kind, "glide")) drawPack(this.head);
    drawHead(this.head, this.collar, this.dim, this.swirls.length ? "none" : this.asleep ? "asleep" : "open");
    drawBadge(this.head, this.kind, this.color, this.collar);
    if (this.helmet) drawHelmet(this.head, 0, -4, 26.5, this.helmet.steerable);
    drawOutfit(this.head, this.outfit, this.helmet ? 13 : 0);
  }

  /** Show how it feels, after a moment. A new mood replaces the last. */
  feel(mood: Mood, delay = 0) {
    this.calm();
    const { duration, hops, height } = MOODS[mood];
    this.mood = this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration,
      delay,
      onUpdate: (tween) => {
        const t = tween.getValue() ?? 1;
        const y = this.y;
        this.hop = hops ? Math.abs(Math.sin(t * Math.PI * hops)) * height * this.size : 0;
        // Arms come up quickly and go down again at the end.
        const up = Math.min(1, t * 7, (1 - t) * 7);
        this.arms.clear();
        if (mood === "hide") {
          this.glint.setVisible(up < 0.6);
          this.tilt(Math.sin(t * 40) * 0.05 * up);
          coverEyes(this.arms, up, this.color);
        } else {
          this.tilt(Math.sin(t * Math.PI * hops * 2) * (mood === "party" ? 0.4 : 0.12));
          raiseArms(this.arms, up, Math.sin(t * Math.PI * hops * 4), this.color);
        }
        this.moveTo(this.x, y);
      },
      onComplete: () => this.calm(),
    });
  }

  /** Slap tentacles with the neighbour on one side: 1 is right, -1 is left. */
  highFive(side: number, neighbour: number, delay: number) {
    this.calm();
    // Half way to the neighbour, in the arms' own scale.
    const meet = neighbour / 2 / (this.size * HEAD_SCALE);
    this.mood = this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 620,
      delay,
      onUpdate: (tween) => {
        const t = tween.getValue() ?? 1;
        // Wind up, slap at the half-way point, then lower.
        const up = Math.min(1, t * 3.5, (1 - t) * 3.5);
        const reach = Phaser.Math.Clamp((t - 0.3) / 0.15, 0, 1);
        const tip = { x: side * (18 + (meet - 18) * reach), y: 8 - up * 42 };
        this.arms.clear();
        drawTentacle(this.arms, { x: side * 11, y: 6 }, { x: side * 22, y: 4 - up * 12 }, tip, this.color, 9, 5.5, false, COLORS.GLORP);
        if (side > 0 && t > 0.45 && t < 0.62) {
          this.arms.lineStyle(2.5, 0xfff3b0);
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            const [near, far] = [6, 6 + (t - 0.45) * 60];
            this.arms.lineBetween(tip.x + Math.cos(a) * near, tip.y + Math.sin(a) * near, tip.x + Math.cos(a) * far, tip.y + Math.sin(a) * far);
          }
        }
      },
      onComplete: () => this.calm(),
    });
  }

  calm() {
    if (!this.mood) return;
    this.mood.remove();
    this.mood = null;
    const y = this.y;
    this.hop = 0;
    this.arms.clear();
    this.glint.setVisible(!this.asleep);
    this.tilt(0);
    this.moveTo(this.x, y);
  }

  setSize(size: number) {
    this.size = size;
    this.body.setScale(size);
  }

  setDepth(depth: number) {
    this.body.setDepth(depth);
    this.legs.setDepth(depth - 0.005);
  }

  setPlaced(placed: boolean) {
    this.pin.setVisible(placed);
  }

  look(angle: number) {
    this.glint.setPosition(Math.cos(angle) * 1.4, Math.sin(angle) * 0.5);
  }

  /** In flight the body stays upright and only the tentacles stream a little. */
  fly(v: Vec) {
    this.flying = Math.atan2(v.y, v.x);
    this.heading = Math.atan2(Math.min(v.y, 0) * 0.5 - 9, v.x * 0.8);
    this.look(this.flying);
  }

  /** Open or fold the parasail, leaning the way it is steered. */
  glide(open: boolean, steer = 0) {
    if (open && !this.sail) {
      this.sail = this.scene.add.graphics();
      drawSail(this.sail);
      this.body.addAt(this.sail, 0);
    } else if (!open) {
      this.sail?.destroy();
      this.sail = null;
    }
    this.tilt(open ? steer * 0.22 : 0);
  }

  /** Flight is over, one way or another. */
  settle() {
    this.glide(false);
    this.burn(false);
    this.flying = null;
    this.heading = null;
  }

  tilt(rotation: number) {
    this.body.setRotation(rotation);
  }

  /** Dim pups that have no neighbour yet. */
  setLinked(linked: boolean) {
    if (this.dim === !linked) return;
    this.dim = !linked;
    this.redraw();
    this.glint.setAlpha(linked ? 1 : 0.5);
    this.drawLegs();
  }

  /** Rocket pups: fire or cut the jets, which push the way the pup is flying. */
  burn(on: boolean) {
    this.flames.clear();
    if (!on) return;
    const back = (this.flying ?? 0) + Math.PI;
    const [cos, sin] = [Math.cos(back), Math.sin(back)];
    for (const s of [-1, 1]) {
      const [x, y] = [s * 20, 12];
      const long = 26 + Math.random() * 14;
      this.flames.fillStyle(0xff9a4f, 0.9).fillTriangle(x - sin * 6, y + cos * 6, x + sin * 6, y - cos * 6, x + cos * long, y + sin * long);
      this.flames.fillStyle(0xffe27a).fillTriangle(x - sin * 3, y + cos * 3, x + sin * 3, y - cos * 3, x + cos * long * 0.55, y + sin * long * 0.55);
    }
    const puff = this.scene.add
      .circle(this.x + cos * 40, this.y + 8 + sin * 40, 4 + Math.random() * 4, 0xd5dbee, 0.4)
      .setDepth(3.5);
    this.scene.tweens.add({ targets: puff, scale: 2.4, alpha: 0, duration: 650, onComplete: () => puff.destroy() });
  }

  /** Stop walking and go where the player drags. */
  dragTo(to: Vec) {
    this.walk?.remove();
    this.stride = to.x + to.y;
    this.moveTo(to.x, to.y);
  }

  stand(surface: SurfaceDef) {
    this.surface = surface;
    this.tilt(0);
  }

  standOn(surface: SurfaceDef) {
    this.stand(surface);
    this.scene.tweens.add({ targets: this.body, scaleY: { from: 0.65 * this.size, to: this.size }, scaleX: { from: 1.3 * this.size, to: this.size }, duration: 260, ease: "Back.out" });
  }

  /** Walk along the surface, which may itself be moving. Returns how long it takes in ms. */
  walkTo(to: Vec, surface: SurfaceDef): number {
    this.walk?.remove();
    const from = { x: this.x - surface.x, y: this.y - surface.y };
    const end = { x: to.x - surface.x, y: to.y - surface.y };
    const length = dist(from, end);
    if (length < 0.5) return 0;
    const duration = Math.max(200, (length / WALK_SPEED) * 1000);

    const round = surface.type === "asteroid";
    const a0 = Math.atan2(from.y, from.x);
    const turn = angleDiff(a0, Math.atan2(end.y, end.x));
    const r0 = Math.hypot(from.x, from.y);
    const r1 = Math.hypot(end.x, end.y);
    this.walk = this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration,
      onUpdate: (tween) => {
        const t = tween.getValue() ?? 1;
        this.stride = t * length;
        const r = r0 + (r1 - r0) * t;
        const x = round ? Math.cos(a0 + turn * t) * r : from.x + (end.x - from.x) * t;
        const y = round ? Math.sin(a0 + turn * t) * r : from.y + (end.y - from.y) * t;
        this.moveTo(surface.x + x, surface.y + y);
      },
    });
    return duration;
  }

  /**
   * It didn't hold on to anything: it drops to the ground and sits there dizzy
   * for a moment, then slowly walks over to sit with the others, still dizzy.
   * With nowhere to go it wanders off home.
   */
  tumble(to: Vec | null) {
    this.calm();
    this.walk?.remove();
    this.surface = null;
    this.setPlaced(false);
    this.setAsleep(false);
    this.setHelmet(false);
    const floor = WORLD.GROUND_Y - PUP.RADIUS - PUP.LIFT;
    const from = Math.min(this.y, floor);
    this.walk = this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: Math.sqrt(floor - from) * 34 + 1,
      onUpdate: (tween) => this.moveTo(this.x, from + (floor - from) * (tween.getValue() ?? 1) ** 2),
      onComplete: () => this.sitDizzy(to),
    });
  }

  private sitDizzy(to: Vec | null) {
    sound.flop();
    this.standOn(GROUND);
    this.moveTo(this.x, WORLD.GROUND_Y - PUP.RADIUS - PUP.LIFT);
    this.setDizzy(true);
    this.walk = this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: DIZZY_FOR,
      onUpdate: (tween) => this.tilt(Math.sin((tween.getValue() ?? 1) * Math.PI * 4) * 0.12),
      onComplete: () => this.wander(to),
    });
  }

  /** Sit with the other dizzy pups, swaying a little. */
  sitWith(at: Vec) {
    this.stand(GROUND);
    this.setHelmet(false);
    this.setDizzy(true);
    this.moveTo(at.x, at.y);
    this.walk = this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 2600,
      repeat: -1,
      onUpdate: (tween) => this.tilt(Math.sin((tween.getValue() ?? 1) * Math.PI * 2 + at.x) * 0.09),
    });
  }

  private wander(to: Vec | null) {
    const { x, y } = this;
    const out = to ? to.x : x < WORLD.WIDTH / 2 ? -50 : WORLD.WIDTH + 50;
    this.walk = this.scene.tweens.addCounter({
      from: x,
      to: out,
      duration: (Math.abs(out - x) / WANDER_SPEED) * 1000,
      onUpdate: (tween) => {
        const now = tween.getValue() ?? out;
        this.stride = Math.abs(now - x);
        this.tilt(Math.sin(this.stride / 16) * 0.07);
        this.moveTo(now, y);
      },
      onComplete: () => (to ? this.sitWith(to) : this.destroy()),
    });
  }

  /** Swirls for eyes, turning slowly. */
  setDizzy(dizzy: boolean) {
    if (dizzy === this.swirls.length > 0) return;
    for (const s of this.swirls) s.destroy();
    this.swirls = [];
    if (dizzy) {
      for (const s of [-1, 1]) {
        const g = this.scene.add.graphics({ x: s * 8.4 * SLIM * HEAD_SCALE, y: -0.5 * HEAD_SCALE }).setScale(HEAD_SCALE * 0.95);
        drawSwirl(g);
        this.body.add(g);
        this.swirls.push(g);
        this.scene.tweens.add({ targets: g, rotation: Math.PI * 2, duration: 1500, repeat: -1 });
      }
    }
    this.redraw();
    this.glint.setVisible(!dizzy && !this.asleep);
  }

  /** The swirls stop, and it finds its feet again. */
  comeTo() {
    this.walk?.remove();
    this.tilt(0);
    this.setDizzy(false);
    this.cheer(0);
  }

  /** Stuck in goo: wriggle without getting anywhere. */
  struggle() {
    this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 380,
      onUpdate: (tween) => this.tilt(Math.sin((tween.getValue() ?? 1) * Math.PI * 6) * 0.25),
    });
  }

  /** Hop in an arc, as from the lineup onto the launch pad. */
  hopTo(to: Vec, done: () => void) {
    this.calm();
    this.walk?.remove();
    this.popBubble();
    const size = this.full;
    const from = { x: this.x, y: this.y, size: this.size };
    this.surface = null;
    this.hopping = true;
    this.tilt(0);
    this.setDizzy(false);
    this.walk = this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 260,
      onUpdate: (tween) => {
        const t = tween.getValue() ?? 1;
        this.setSize(from.size + (size - from.size) * t);
        this.moveTo(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * 40);
      },
      onComplete: () => {
        this.hopping = false;
        done();
      },
    });
  }

  private popBubble() {
    this.bubble?.destroy();
    this.bubble = null;
  }

  /** A black hole whirls it round, then it floats down to the others in a bubble: dizzy, not hurt. */
  whirl(hole: Vec, home: Vec) {
    this.setDizzy(true);
    const { size } = this;
    this.setHelmet(false);
    this.walk = this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 700,
      onUpdate: (tween) => {
        const t = tween.getValue() ?? 1;
        this.setSize(size * (1 - t * 0.3));
        this.tilt(t * 12);
        const r = 28 + t * 18;
        this.moveTo(hole.x + Math.cos(t * 13) * r, hole.y + Math.sin(t * 13) * r);
      },
      onComplete: () => {
        const bubble = this.scene.add.graphics();
        this.bubble = bubble;
        bubble.fillStyle(0xbfe6ff, 0.15).fillCircle(0, 4, 42);
        bubble.lineStyle(2.5, 0xdff4ff, 0.8).strokeCircle(0, 4, 42);
        bubble.lineStyle(4, 0xffffff, 0.8).beginPath().arc(0, 4, 33, Math.PI * 1.1, Math.PI * 1.4).strokePath();
        this.body.add(bubble);
        sound.pop();
        const from = { x: this.x, y: this.y };
        this.walk = this.scene.tweens.addCounter({
          from: 0,
          to: 1,
          duration: 2200,
          ease: "Sine.inOut",
          onUpdate: (tween) => {
            const t = tween.getValue() ?? 1;
            this.tilt(Math.sin(t * 12) * 0.5 * (1 - t));
            this.moveTo(from.x + (home.x - from.x) * t, from.y + (home.y - from.y) * t - Math.sin(t * Math.PI) * 60);
          },
          onComplete: () => {
            this.popBubble();
            this.setSize(size);
            this.sitWith(home);
          },
        });
      },
    });
  }

  cheer(delay: number) {
    this.scene.tweens.add({ targets: this.body, scale: 1.25 * this.size, angle: 14, yoyo: true, repeat: 3, duration: 130, delay });
  }

  get moody(): boolean {
    return this.mood !== null;
  }

  /** Shift along the ground while hauling on a rope, leaning back. */
  haul(x: number, y: number, lean: number) {
    this.stride = Math.abs(x) + 1;
    if (!this.mood) this.tilt(lean);
    this.moveTo(x, y);
  }

  destroy() {
    this.gone = true;
    this.mood?.remove();
    this.walk?.remove();
    this.body.destroy();
    this.legs.destroy();
    this.zzz?.destroy();
  }

  private drawLegs() {
    const g = this.legs;
    g.clear();
    g.setY(-this.hop);
    const { x, y, size, surface } = this;
    const [skin, color] = [shade(COLORS.GLORP, this.dim), shade(this.color, this.dim)];
    if (surface && hangs(surface)) {
      // Wrapped round a vine or a rope, half of them above and half below, and hand over hand when it climbs.
      for (let i = 0; i < LEGS; i++) {
        const [up, side] = [i % 2 ? 1 : -1, i % 4 < 2 ? -1 : 1];
        const step = this.stride > 0 ? Math.sin(this.stride / 6 + i * 2.1) * 4 : 0;
        const grip = { x: surface.x + side * 2, y: y + up * (21 + Math.floor(i / 2) * 7) * size + step };
        const root = { x: x + side * 7 * size, y: y + up * 5 * size };
        drawTentacle(g, root, { x: x + side * 14 * size, y: (root.y + grip.y) / 2 }, grip, color, 8 * size, 3.6 * size, false, skin);
      }
      return;
    }
    const { sink } = this;
    // Which way the tentacles leave the body: down to the surface, or behind.
    const below = surface && footing(surface, { x, y }, 0);
    const down = below ? Math.atan2(below.y - y, below.x - x) : (this.heading ?? -Math.PI / 2) + Math.PI;
    const [dx, dy] = [Math.cos(down), Math.sin(down)];
    // Outer tentacles first, so the middle ones overlap them.
    for (const i of [0, 5, 1, 4, 2, 3]) {
      const side = (i / (LEGS - 1)) * 2 - 1;
      const flip = surface ? 1 : -1;
      // Roots sit side by side along the lower rim of the body.
      const spread = side * flip * 7.5 * size;
      const depth = (7 - Math.abs(side) * 5) * size;
      const root = { x: x + sink.x + dx * depth + dy * spread, y: y + sink.y + dy * depth - dx * spread };
      if (surface) {
        const step = this.stride > 0 ? Math.sin(this.stride / 6 + i * 2.1) * 4 * size : 0;
        const foot = footing(surface, { x, y }, side * STANCE * size + step);
        const bulge = side * (this.asleep ? 9 : 4) * size;
        const bend = {
          x: root.x + (foot.x - root.x) * 0.55 + dy * bulge,
          y: root.y + (foot.y - root.y) * 0.55 - dx * bulge,
        };
        drawTentacle(g, root, bend, foot, color, 8 * size, 2.8 * size, false, skin);
      } else {
        const back = down + side * 0.32;
        const wave = Math.sin((x + y) / 22 + i * 1.7) * 7 * size;
        const cos = Math.cos(back);
        const sin = Math.sin(back);
        const reach = (30 - Math.abs(side) * 5) * size;
        drawTentacle(
          g, root,
          { x: root.x + cos * reach * 0.55 - sin * wave, y: root.y + sin * reach * 0.55 + cos * wave },
          { x: root.x + cos * reach + sin * wave, y: root.y + sin * reach - cos * wave },
          color, 8 * size, 2.2 * size, false, skin,
        );
      }
    }
  }
}

/** The point on a surface that is `along` pixels to one side of a pup. */
function footing(s: SurfaceDef, p: Vec, along: number): Vec {
  if (s.type === "asteroid") {
    const r = s.radius ?? 40;
    const a = Math.atan2(p.y - s.y, p.x - s.x) + along / r;
    return { x: s.x + Math.cos(a) * r, y: s.y + Math.sin(a) * r };
  }
  const half = (s.width ?? 100) / 2;
  const tall = (s.height ?? 20) / 2;
  // Clinging pups hold on to sides and undersides.
  if (p.y > s.y - tall && Math.abs(p.x - s.x) > half) {
    const side = Math.sign(p.x - s.x);
    return { x: s.x + side * half, y: Phaser.Math.Clamp(p.y + along * side, s.y - tall, s.y + tall) };
  }
  if (p.y > s.y + tall) return { x: Phaser.Math.Clamp(p.x - along, s.x - half, s.x + half), y: s.y + tall };
  return { x: Phaser.Math.Clamp(p.x + along, s.x - half, s.x + half), y: s.y - (s.height ?? 20) / 2 };
}

const shade = (color: number, dim: boolean) => (dim ? mix(color, COLORS.SPACE, 0.45) : color);

/** Two little jets, worn on the back so they show either side of the head. */
function drawJets(g: Phaser.GameObjects.Graphics) {
  for (const s of [-1, 1]) {
    g.fillStyle(0xe2445c).fillTriangle(s * 14, -9, s * 26, -9, s * 20, -20);
    g.fillStyle(0xe8edfa).fillRoundedRect(s * 20 - 6, -9, 12, 20, 2);
    g.fillStyle(0xaab6d6).fillRect(s * 20 + 2, -8, 3, 18);
    g.fillStyle(0x596390).fillRect(s * 20 - 4, 11, 8, 4);
  }
}

/** A folded sail on its back, showing at both sides. */
function drawPack(g: Phaser.GameObjects.Graphics) {
  for (const s of [-1, 1]) {
    g.fillStyle(0xff7f6b).fillRoundedRect(s * 20 - 5, -8, 10, 20, 5);
    g.fillStyle(0xffe6cc).fillRect(s * 20 - 5, -1, 10, 5);
  }
}

function drawSail(g: Phaser.GameObjects.Graphics) {
  g.lineStyle(1.5, 0xe8edfa, 0.8).lineBetween(-32, -50, -9, -10).lineBetween(32, -50, 9, -10).lineBetween(0, -50, 0, -14);
  g.fillStyle(0xff7f6b).slice(0, -46, 36, Math.PI * 1.04, -Math.PI * 0.04).fillPath();
  g.fillStyle(0xffe6cc).fillEllipse(0, -63, 18, 30);
}

/** Hats go on top of a helmet, which lifts them by `up`. */
function drawOutfit(g: Phaser.GameObjects.Graphics, wearing: OutfitId, up: number) {
  g.save().translateCanvas(0, wearing === "bow" ? 0 : -up).scaleCanvas(wearing === "bow" ? 1 : SLIM, 1);
  drawWorn(g, wearing);
  g.restore();
}

function drawWorn(g: Phaser.GameObjects.Graphics, wearing: OutfitId) {
  if (wearing === "party") {
    g.fillStyle(0xff66aa).fillTriangle(-9, -13, 9, -13, 0, -37);
    g.fillStyle(0xffe27a).fillCircle(0, -37, 3.6).fillCircle(-3, -18, 1.8).fillCircle(3.5, -22, 1.6).fillCircle(-0.5, -28, 1.4);
  } else if (wearing === "bow") {
    g.fillStyle(0xe2445c).fillTriangle(-12, 11, -12, 22, 0, 16.5).fillTriangle(12, 11, 12, 22, 0, 16.5);
    g.fillStyle(0xff8a96).fillCircle(0, 16.5, 3.2);
  } else if (wearing === "wool") {
    g.fillStyle(0x3f7fd0).slice(0, -9, 16.5, Math.PI, 0).fillPath();
    g.fillStyle(0xf2f6ff).fillRoundedRect(-18, -12, 36, 6, 3).fillCircle(0, -27, 4.5);
  } else if (wearing === "crown") {
    g.fillStyle(COLORS.STAR).fillRect(-12, -19, 24, 7);
    for (const x of [-8, 0, 8]) g.fillTriangle(x - 4.5, -18, x + 4.5, -18, x, -30);
    g.fillStyle(0xe2445c).fillCircle(0, -15.5, 2).fillStyle(0x4fb8ff).fillCircle(-7.5, -15.5, 1.6).fillCircle(7.5, -15.5, 1.6);
  }
}

/** The dome of the head: how wide it is at each height. */
const HEAD = { top: -16, bottom: 15, half: 19 };
const headHalf = (y: number) => {
  const mid = 2;
  const v = y < mid ? (mid - y) / (mid - HEAD.top) : (y - mid) / (HEAD.bottom - mid);
  return HEAD.half * (1 - Math.abs(v) ** 2.4) ** (1 / 2.2);
};

/** Pale on top and deeper green towards the chin, with sleepy slits for eyes. */
export function drawHead(g: Phaser.GameObjects.Graphics, tips: number | null, dim = false, eyes: "open" | "asleep" | "none" = "open") {
  const skin = shade(COLORS.GLORP, dim);
  const dark = shade(COLORS.GLORP_DARK, dim);
  const light = shade(COLORS.GLORP_LIGHT, dim);
  g.save().scaleCanvas(SLIM, 1);
  // Antennae grow out of the head, wide at the base, with only a small knob
  for (const s of [-1, 1]) {
    const end = { x: s * 7.6, y: -27 };
    drawTentacle(g, { x: s * 7, y: -11 }, { x: s * 6.6, y: -19 }, end, mix(skin, light, 0.4), 5.5, 1.8);
    g.fillStyle(tips === null ? mix(skin, light, 0.2) : shade(tips, dim)).fillCircle(end.x, end.y, 2);
  }
  // Little rounded ears, low on the sides
  for (const s of [-1, 1]) {
    g.fillStyle(mix(skin, light, 0.35)).fillTriangle(s * 10, -13, s * 19.5, -13, s * 18, -1).fillCircle(s * 18.6, -12.2, 1.9);
    g.fillStyle(dark, 0.6).fillTriangle(s * 14.5, -10.5, s * 18, -11, s * 17.4, -5);
  }
  for (let y = HEAD.top; y < HEAD.bottom; y++) {
    const t = (y - HEAD.top) / (HEAD.bottom - HEAD.top);
    const half = headHalf(y + 0.5);
    g.fillStyle(t < 0.45 ? mix(light, skin, t / 0.45) : mix(skin, dark, (t - 0.45) * 0.9)).fillRect(-half, y, half * 2, 1.4);
  }
  // A thin rim on top tells pups apart in a crowd.
  const rim: Phaser.Math.Vector2[] = [];
  for (let i = -20; i <= 20; i++) {
    const y = HEAD.top + (Math.abs(i) / 20) ** 2 * 15;
    rim.push(new Phaser.Math.Vector2(Math.sign(i) * headHalf(y), y));
  }
  g.lineStyle(1.3, dark, 0.9).strokePoints(rim);
  // Shaded muzzle
  g.fillStyle(dark, 0.22).fillEllipse(0, 7.5, 17, 11).fillEllipse(0, 8, 12, 8);
  for (const s of eyes === "none" ? [] : [-1, 1]) {
    if (eyes === "asleep") {
      g.lineStyle(1.6, COLORS.EYE).beginPath().arc(s * 8.4, -2.5, 4, 0.3, Math.PI - 0.3).strokePath();
      continue;
    }
    drawSquint(g, s, dark);
  }
  // Small dull nose and a flat, unimpressed mouth
  g.fillStyle(shade(0x8b8048, dim)).fillTriangle(-1.9, 4.6, 1.9, 4.6, 0, 6.6);
  g.lineStyle(1, 0x2f4a24, 0.9).lineBetween(0, 6.6, 0, 8.4);
  g.lineBetween(0, 8.4, -3.4, 9.3).lineBetween(0, 8.4, 3.4, 9.3);
  g.restore();
}

/**
 * One sleepy slit of an eye: `s` is -1 for the left and 1 for the right. The
 * slant tips it down towards the nose, or away from it if negative.
 */
export function drawSquint(g: Phaser.GameObjects.Graphics, s: number, dark: number, x = 8.4, y = -0.6, slant = 0.13) {
  const [cos, sin] = [Math.cos(-slant * s), Math.sin(-slant * s)];
  const at = (u: number, v: number) => new Phaser.Math.Vector2(s * x + u * cos - v * sin, y + u * sin + v * cos);
  const eye: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const u = Math.cos(a) * 4.3;
    eye.push(at(u, Math.sin(a) * (1 - (u / 5.4) ** 2) * (Math.sin(a) < 0 ? 0.7 : 1.7)));
  }
  g.fillStyle(0x10240f).fillPoints(eye, true);
  // Heavy lid and puffy cheek
  g.lineStyle(1.3, dark, 0.9).strokePoints([at(-4.5, -1), at(4.5, -1)]);
  g.lineStyle(1, dark, 0.35).strokePoints([at(-3.3, 3), at(3.3, 3)]);
}

/** One spiral eye, turning round 0,0. */
function drawSwirl(g: Phaser.GameObjects.Graphics) {
  g.fillStyle(0xf4fbe4).fillCircle(0, 0, 6.6);
  const line: Phaser.Math.Vector2[] = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 5;
    const r = 0.4 + (i / 40) * 5.2;
    line.push(new Phaser.Math.Vector2(Math.cos(a) * r, Math.sin(a) * r));
  }
  g.lineStyle(1.5, 0x10240f).strokePoints(line);
}

/** Two tentacles waved overhead. */
function raiseArms(g: Phaser.GameObjects.Graphics, up: number, wave: number, color: number) {
  for (const s of [-1, 1]) {
    const tip = { x: s * (19 + wave * 5), y: 10 - up * 38 };
    drawTentacle(g, { x: s * 11, y: 8 }, { x: s * 25, y: 8 - up * 8 }, tip, color, 8, 3, true, COLORS.GLORP);
  }
}

/** Two tentacles curled over the eyes: it can't look. */
function coverEyes(g: Phaser.GameObjects.Graphics, up: number, color: number) {
  for (const s of [-1, 1]) {
    const tip = { x: s * (11.5 - up * 8.5), y: 11 - up * 11.5 };
    drawTentacle(g, { x: s * 12, y: 11 }, { x: s * 18, y: 9 - up * 12 }, tip, COLORS.GLORP_DARK, 13.5, 14.5, false, COLORS.GLORP_DARK);
    drawTentacle(g, { x: s * 12, y: 11 }, { x: s * 18, y: 9 - up * 12 }, tip, mix(color, COLORS.GLORP, 0.5), 10.5, 11.5, true);
  }
}

/** What marks a special pup out. */
function drawBadge(g: Phaser.GameObjects.Graphics, kind: PupKind, own: number, collar: number | null) {
  if (collar !== null) {
    g.lineStyle(3.5, collar).beginPath().arc(0, -1, 16, Math.PI * 0.2, Math.PI * 0.8).strokePath();
    g.fillStyle(collar).fillCircle(0, 17.5, 3.4);
  }
  if (has(kind, "long")) {
    // Two extra arms, curled up and ready
    for (const s of [-1, 1]) {
      drawTentacle(g, { x: s * 14, y: 5 }, { x: s * 34, y: 6 }, { x: s * 31, y: -16 }, own, 7, 3.5, true, COLORS.GLORP);
      drawTentacle(g, { x: s * 31, y: -16 }, { x: s * 27, y: -25 }, { x: s * 23, y: -16 }, own, 3.5, 2);
    }
  }
  if (has(kind, "baby")) {
    // A dummy to suck on, and one curl of hair
    g.fillStyle(0xff9ec4).fillEllipse(0, 9, 13, 8);
    g.fillStyle(0xffffff, 0.55).fillEllipse(-2.5, 7.4, 4.5, 1.8);
    g.lineStyle(2, 0x7fd4ff).strokeCircle(0, 13, 4);
    drawTentacle(g, { x: 0, y: -15 }, { x: 6, y: -24 }, { x: -3, y: -22 }, own, 3.4, 1.6);
  }
  if (has(kind, "heavy")) {
    // A brass diving collar and a lead weight
    g.fillStyle(0x6b7390).fillRoundedRect(-12, 13, 24, 13, 4);
    g.fillStyle(0xaab6d6).fillRoundedRect(-12, 13, 24, 4, 2);
    g.lineStyle(3.5, 0xd9a441).beginPath().arc(0, -1, 16, Math.PI * 0.18, Math.PI * 0.82).strokePath();
  }
  if (has(kind, "sticky")) {
    // Goo dripping over its head
    g.fillStyle(COLORS.GOO).fillEllipse(0, -13, 21, 9);
    for (const [x, long] of [[-8, 9], [-2.5, 5], [4, 10], [8.5, 6]] as const) g.fillRoundedRect(x - 2.5, -13, 5, long, 2.5);
    g.fillStyle(0xffffff, 0.6).fillEllipse(-5, -15, 6, 2.4);
  }
  if (has(kind, "split")) {
    // A dotted line down the middle, ready to come apart
    g.lineStyle(2, COLORS.GLORP_DARK);
    for (let y = -15; y < 15; y += 6) g.lineBetween(0, y, 0, y + 3);
  }
}
