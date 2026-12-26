import Phaser from "phaser";
import type { PupKind, SurfaceDef, Vec } from "../core/types.ts";
import { PUP, WORLD, hangs, has, isThing } from "../core/rules.ts";
import { JUMP, jump, slumpEnd } from "../core/home.ts";
import type { OutfitId } from "../core/shop.ts";
import { drawForge, drawScouter, drawVulpine } from "./gear.ts";
import { outfit } from "./storage.ts";
import { angleDiff, dist } from "../core/Round.ts";
import { BODIES, type BodyId, type Busy, bodyOf, drawBody, inFront, overhead, pour, share } from "./bodies.ts";
import { drawTentacle, mix } from "./tentacle.ts";
import { VOICES, chirpOf } from "./chirp.ts";
import { sound } from "./sound.ts";
import { drawHelmet } from "./helmet.ts";
import { COLORS, label } from "./theme.ts";

const LEGS = 6;
const STANCE = 10; // how far the outer feet stand from the middle
const GROUND: SurfaceDef = {
  type: "platform", x: WORLD.WIDTH / 2, y: WORLD.GROUND_Y + 10, width: WORLD.WIDTH * 2, height: 20,
};
const WALK_SPEED = 85; // pixels per second
/** Dizzy pups sit still this long, in ms, then walk over to the others at this speed. */
const DIZZY_FOR = 1500;
const WANDER_SPEED = 55;
/** How far a dizzy pup sinks on its tentacles, for a pup of size 1: in a heap when it sits, and still a bit low when it walks. */
const HEAP = 20;
const STOOP = 10;
/** All but the heavy ones have a short torso, and less of it to sink. */
const SHORT = 0.75;
/** Every ordinary pup is this big, wherever it is: the size of the repair crew in Baja. */
export const PUP_SIZE = 0.474;
/** How high the middle of a pup of size 1 sits above whatever it stands on. */
export const STAND = BODIES.wader.stand;
/** The same for a pup of any kind: a noodle is taller. */
export const standOf = (kind: PupKind) => BODIES[bodyOf(kind)].stand;
/** How much narrower everything about the head is than it would otherwise be. */
export const SLIM = 0.8;

/** How big the head is next to the tentacles. */
const HEAD_SCALE = 0.78;
/** Babies are smaller. */
const BABY = { size: 0.74 };

/** How waiting pups feel about the last launch. */
export const MOODS = {
  wave: { duration: 650, hops: 1, height: 5 },
  hide: { duration: 1500, hops: 0, height: 0 },
  // Tentacles up, for a small joy and for a big one.
  cheer: { duration: 1100, hops: 0, height: 0 },
  party: { duration: 2600, hops: 0, height: 0 },
  // How they celebrated before. Only the gallery shows these for now.
  dance: { duration: 3380, hops: 0, height: 0 },
  jump: { duration: 1900, hops: 5, height: 34 },
};
export type Mood = keyof typeof MOODS;
/** How many times over a mood that stays would have run by the end, which nobody waits for. */
const FOR_GOOD = 2000;
/** How long the dance stays on one side, in ms, give or take a little for each pup. */
const BEAT = 260;

/** Every pup made in this scene from now on is out in space or not, which decides whether helmets can come off. */
export const goOutside = (scene: Phaser.Scene, space: boolean) => void scene.data.set("space", space);
const outside = (scene: Phaser.Scene): boolean => scene.data.get("space") === true;

/** One pup: a green alien whose head runs out into its tentacles, in a shape that goes with what it can do (see bodies.ts). A blob of goo waiting its turn is one too, without the cat. */
export class PupView {
  /** The colour of its tentacles, which are green like the rest of it unless its type says otherwise. */
  get color(): number {
    if (this.kind.boost === "sticky") return COLORS.GOO;
    if (this.collar !== null) return mix(this.skin, 0xffffff, 0.12);
    return COLORS.PUPS[this.kind.color % COLORS.PUPS.length]!;
  }
  /** The colour of its head and body. */
  get skin(): number {
    return this.collar === null ? COLORS.GLORP : COLORS.MAGNET_PUPS[this.kind.color] ?? COLORS.GLORP;
  }
  kind: PupKind;
  /** Which of the chirps is its own. */
  voice = Math.floor(Math.random() * VOICES);
  private outfit: OutfitId;
  private helmet: boolean;
  /** Where it is in the game, which counts every pup as the same height above its surface. */
  private at: Vec = { x: 0, y: 0 };
  /** The colour of its snores, or of its question mark. */
  dream = "#b8c4ff";
  /** In the middle of a hop to somewhere. */
  hopping = false;
  private sail: Phaser.GameObjects.Graphics | null = null;
  /** Collar colour on levels with magnets, to show which one pulls this pup. */
  private collar: number | null;
  /** Raised to cheer, or over the eyes. */
  private arms: Phaser.GameObjects.Graphics;
  private mood: Phaser.Tweens.Tween | null = null;
  /** What its tentacles do instead of standing. It has six, and an arm that goes up is one of them. */
  private busy: Busy = { held: 0, left: 0, face: 0, up: 0, sway: 0, side: 0, front: false, out: 0 };
  /** How far off the ground a hop has taken it. */
  private hop = 0;
  /** How far a dance has swung the body away from its feet. */
  private swing: Vec = { x: 0, y: 0 };
  /** Its own rhythm: how long it stays on one side, and how far into the dance it starts. */
  private beat = BEAT * (0.88 + Math.random() * 0.26);
  private offbeat = Math.random() * BEAT * 2;
  /** Which way its face points in a dance: -1 left, 1 right, 0 ahead. */
  private facing = 0;
  /** Which way it is turned when it isn't up to anything, and how far it has got with that. */
  private ahead = 0;
  private turning: Phaser.Tweens.Tween | null = null;
  private scene: Phaser.Scene;
  private body: Phaser.GameObjects.Container;
  private legs: Phaser.GameObjects.Graphics;
  /** Tentacles in front of the face. */
  private over: Phaser.GameObjects.Graphics;
  private glint: Phaser.GameObjects.Graphics;
  private sweat: Phaser.GameObjects.Graphics | null = null;
  /** A face it is making, or the back of its head. */
  private face: Eyes | null = null;
  /** Head down in the sand, and how far its kicking has got. */
  private planted: Phaser.Tweens.Tween | null = null;
  private kick = 0;
  /** Which way the pup is flying, so its tentacles trail behind. */
  private heading: number | null = null;
  private flying: number | null = null;
  /** How far it leans into its flight, and how far it is tilted besides. */
  private lean = 0;
  private turned = 0;
  /** What the pup is standing on; null in the air. */
  private surface: SurfaceDef | null = null;
  /** Where it stands relative to the surface, so it rides along when that moves. */
  private rel: Vec = { x: 0, y: 0 };
  /** Over the edge of what it stands on, with its tentacles in the air. */
  private dangling = false;
  private parted = false;
  private teetering = false;
  /** How far it leant when it stopped teetering. */
  private leant = 0;
  /** The side it is slumping over an edge to: how far all of it leans, and how far it sags. */
  private slide: { lean: number; sag: number } | null = null;
  /** Heavy pups: the side it last slumped to. Its body trails on the other one. */
  private trail = 0;
  private asleep = false;
  /** Put there to help, not to be rescued: nothing over its head says it is lost, and it links without a fuss. */
  helper = false;
  /** Awake, but it doesn't know where to go. */
  private lost = false;
  private searching: Phaser.Time.TimerEvent | null = null;
  /** The bubble a black hole sends it down in. */
  private bubble: Phaser.GameObjects.Graphics | null = null;
  private breath: Phaser.Tweens.Tween | null = null;
  private zzz: Phaser.GameObjects.Text | null = null;
  private stride = 0;
  /** Which way it walks: -1 left or 1 right, and how much it lifts its tentacles, from 0 to 1. */
  private way = 1;
  private pace = 0;
  private resting: Phaser.Time.TimerEvent | null = null;
  private size = PUP_SIZE;
  private swirls: Phaser.GameObjects.Graphics[] = [];
  private spell: Phaser.Time.TimerEvent | null = null;
  /** How far it has sunk because it is dizzy. */
  private slump = 0;
  private slumping: Phaser.Tweens.Tween | null = null;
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
    this.helmet = outside(scene);
    this.scene = scene;
    this.kind = kind;
    // Helpers on levels with magnets have a shade of green, and so no collar
    this.collar = collared ? COLORS.MAGNETS[kind.color] ?? null : null;
    this.legs = scene.add.graphics().setDepth(4);
    this.over = scene.add.graphics().setDepth(6.004);
    this.head = scene.add.graphics();
    this.redraw();
    this.glint = scene.add.graphics();
    this.drawGlint();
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

  /** How far the body is drawn from where it is in the game: down on to its legs, and lower still when asleep or dizzy. */
  private get sink(): Vec {
    const { surface, slide } = this;
    // It stays down while it slumps over an edge
    if (slide) return { x: 0, y: PUP.RADIUS + PUP.LIFT - (BODIES[this.shape].stand - slide.sag) * this.size };
    if (!surface || this.dangling || hangs(surface)) return { x: 0, y: 0 };
    const foot = footing(surface, this.at, 0);
    const far = Math.hypot(foot.x - this.at.x, foot.y - this.at.y) || 1;
    const by = Math.max(0, PUP.RADIUS + PUP.LIFT - BODIES[this.shape].stand * this.size) + ((this.asleep ? 7 : 0) + this.slump) * (this.shape === "slouch" ? 1 : SHORT) * this.size;
    return { x: ((foot.x - this.at.x) / far) * by, y: ((foot.y - this.at.y) / far) * by };
  }

  /** A splitter that has come apart is two regular pups. */
  private get shape(): BodyId {
    const id = bodyOf(this.kind);
    return id === "twin" && this.parted ? "wader" : id;
  }

  /** Only a blob of goo or a rope, which has no face, no legs and nothing to say. */
  private get blob(): boolean {
    return isThing(this.kind);
  }

  /** Say something in its own voice. */
  chirp(how?: { pitch?: number; volume?: number }) {
    if (this.blob) return;
    sound.chirp(chirpOf(this.kind), this.voice, how);
  }

  /** It missed, and sounds like it. */
  sigh() {
    if (this.blob) return;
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

  /** How far to one side of `under` a tentacle for somebody beside it starts. */
  get girth(): number {
    return this.blob ? 0 : 9 * HEAD_SCALE * this.size;
  }

  /** Where a tentacle that reaches out starts: under the chin, below the collar of a helmet. */
  get under(): Vec {
    return { x: this.body.x, y: this.body.y + 17 * HEAD_SCALE * this.size };
  }

  /** Asleep or lost, until someone links to it. */
  get waiting(): boolean {
    return this.asleep || this.lost;
  }

  moveTo(x: number, y: number) {
    if (this.surface) this.rel = { x: x - this.surface.x, y: y - this.surface.y };
    this.at = { x, y };
    const { sink } = this;
    this.body.setPosition(x + sink.x + this.swing.x, y - this.hop + sink.y + this.swing.y);
    this.zzz?.setPosition(this.body.x + 15, this.body.y - 20 - (this.lost ? 6 : 0));
    this.drawLegs();
  }

  /** Keep up with a moving surface. */
  ride() {
    if (!this.surface) return;
    if (this.dangling) this.swing = { x: Math.sin(this.scene.time.now / 520 + this.offbeat) * 1.8, y: 0 };
    const [x, y] = [this.surface.x + this.rel.x, this.surface.y + this.rel.y];
    if (Math.abs(x - this.x) + Math.abs(y - this.y) > 0.01 || this.dangling) this.moveTo(x, y);
  }

  /** Moves it along with the page it is on, what it stands on included, by so much. */
  carry(by: number) {
    if (this.surface) this.surface = { ...this.surface, y: this.surface.y + by };
    this.moveTo(this.x, this.y + by);
  }

  setVisible(visible: boolean) {
    for (const part of [this.body, this.legs, this.over]) part.setVisible(visible);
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
      if (!this.helper) this.feel("cheer");
    }
  }

  /** Lost pups look about, and wave now and then in case somebody sees them. */
  setLost(lost: boolean) {
    if (this.lost === lost) return;
    this.lost = lost;
    this.zzz?.destroy();
    this.zzz = null;
    this.searching?.remove();
    this.searching = null;
    if (!lost) {
      if (!this.mood) this.turn(this.ahead);
      if (!this.helper) this.feel("cheer");
      return;
    }
    if (!this.helper) {
      this.zzz = label(this.scene, this.x, this.y, "?", 19, this.dream).setDepth(6);
      this.scene.tweens.add({ targets: this.zzz, alpha: { from: 0.45, to: 1 }, duration: 900, yoyo: true, repeat: -1 });
    }
    this.moveTo(this.x, this.y);
    let n = Math.floor(Math.random() * 8);
    this.searching = this.scene.time.addEvent({ delay: 1000 + Math.random() * 300, loop: true, callback: () => {
      if (this.mood) return;
      n = (n + 1) % 8;
      if (n === 7 && !this.helper) this.feel("wave");
      else this.turn([-1, -1, 0, 1, 1, 0, 0, 0][n]!);
    } });
  }

  /** The one size all pups share, except babies. */
  get full(): number {
    return has(this.kind, "baby") ? PUP_SIZE * BABY.size : PUP_SIZE;
  }

  /** Pups put a helmet on to be launched, and keep it on once they have landed. Out in space it never comes off. */
  setHelmet(on: boolean) {
    this.helmet = on || outside(this.scene);
    this.redraw();
  }

  dress(kind: PupKind) {
    const { x, y } = this;
    this.kind = kind;
    this.setSize(this.full);
    this.moveTo(x, y);
    this.drawGlint();
    this.redraw();
  }

  /** Where its heads are: a splitter has two small ones side by side. */
  private get heads(): Array<{ x: number; y: number; turn: number; wide: number; tall: number }> {
    if (has(this.kind, "split") && !this.parted) return [-1, 1].map((s) => ({ x: s * 9.8, y: 2, turn: s * 0.14, wide: 0.7, tall: 0.7 }));
    return [{ x: 0, y: 0, turn: 0, wide: BODIES[this.shape].wide ?? 1, tall: 1 }];
  }

  /** A splitter has come apart, and each of the two keeps one head. */
  part() {
    if (this.parted || !has(this.kind, "split")) return;
    this.parted = true;
    this.drawGlint();
    this.redraw();
  }

  private drawGlint() {
    this.glint.clear().fillStyle(0xffffff, 0.95);
    if (this.blob) return;
    // Not on top of a visor or an eyepiece
    const seen = this.outfit === "forge" ? [] : this.outfit === "db9000" ? [-1] : [-1, 1];
    for (const { x, y, wide, tall } of this.heads) for (const s of seen) this.glint.fillEllipse(x + eyeAt(s, this.facing).x * SLIM * wide, y + EYES.y * tall, PUPIL * 2 * SLIM * wide, PUPIL * 2 * tall);
  }

  private redraw() {
    this.head.clear();
    if (this.blob) return (has(this.kind, "line") ? drawCoil : drawBlob)(this.head, this.surface ? 29 : 3);
    if (has(this.kind, "rocket")) drawJets(this.head);
    if (has(this.kind, "glide")) drawPack(this.head);
    const inside = INSIDE.has(this.outfit);
    const { heads } = this;
    const onEach = (draw: () => void) => {
      for (const { x, y, turn, wide, tall } of heads) {
        this.head.save().translateCanvas(x, y).rotateCanvas(turn).scaleCanvas(wide, tall);
        draw();
        this.head.restore();
      }
    };
    onEach(() => drawHead(this.head, this.collar, this.dim, this.swirls.length ? "none" : this.asleep ? "asleep" : (this.face ?? "blank"), this.facing, this.skin, { baby: has(this.kind, "baby"), visor: this.outfit === "forge", deep: this.shape === "noodle" }));
    drawBadge(this.head, this.kind, this.collar);
    // Headsets and visors go under the glass, and hats on top of it
    if (inside) onEach(() => drawOutfit(this.head, this.outfit, 0, this.facing));
    if (this.helmet) drawHelmet(this.head, 0, -4, 26.5);
    if (!inside && (this.helmet || this.outfit === "bow")) drawOutfit(this.head, this.outfit, this.helmet ? 13 : 0);
    else if (!inside) onEach(() => drawOutfit(this.head, this.outfit, 0));
  }

  /** Show how it feels, after a moment. A new mood replaces the last. With `stay` it goes on until `calm`. */
  feel(mood: Mood, delay = 0, stay = false) {
    if (this.blob) return;
    this.calm();
    const { duration, hops, height } = MOODS[mood];
    this.mood = this.scene.tweens.addCounter({
      from: 0,
      to: stay ? FOR_GOOD : 1,
      duration: stay ? duration * FOR_GOOD : duration,
      delay,
      onUpdate: (tween) => {
        const t = tween.getValue() ?? 1;
        const y = this.y;
        this.hop = hops ? Math.abs(Math.sin(t * Math.PI * hops)) * height * this.size : 0;
        // Arms come up quickly and go down again at the end.
        const up = Math.min(1, t * 7, stay ? 1 : (1 - t) * 7);
        this.arms.clear();
        if (mood === "hide") {
          this.glint.setVisible(up < 0.6 && !this.face);
          this.tilt(Math.sin(t * (stay ? 7 : 40)) * 0.05 * up);
          this.lift(up, { front: true });
          coverEyes(this.arms, up, this.color, this.skin);
        } else if (mood === "dance") {
          this.lift(up, { front: true });
          this.dance(up);
        } else if (mood === "cheer" || mood === "party") {
          const sway = Math.sin(this.scene.time.now / 170 + this.offbeat);
          this.tilt(sway * 0.05 * up);
          this.lift(up, { sway: sway * 2.5 });
        } else {
          this.tilt(Math.sin(t * Math.PI * hops * 2) * (mood === "jump" ? 0.4 : 0.12));
          this.lift(up, { sway: Math.sin(t * Math.PI * hops * 4) * 3 });
        }
        this.moveTo(this.x, y);
      },
      onComplete: () => this.calm(),
    });
  }

  /** Raise the tentacles that aren't holding on to anything, or as many as it can spare. */
  private lift(up: number, { sway = 0, side = 0, front = false } = {}) {
    this.busy = { ...this.busy, up, sway, side, front, out: this.helmet ? 6 : this.heads.length > 1 ? 4 : 0 };
  }

  /** The side it is turned to because all of its tentacles go there: -1 left, 1 right, 0 ahead. */
  get side(): number {
    return this.busy.face;
  }

  /** How many of its tentacles hold on to others, or to a rope, how many of those go to the left, and the `side` they are all on. They are drawn with whatever they hold. */
  hold(count: number, left = Math.floor(count / 2), side = 0) {
    const { held, face } = this.busy;
    if (held === count && this.busy.left === left && face === side || this.blob) return;
    this.busy = { ...this.busy, held: count, left, face: side };
    this.drawLegs();
    if (face === side) return;
    this.turning?.remove();
    this.turning = this.scene.tweens.addCounter({
      from: this.ahead, to: side, duration: 180, ease: "Sine.inOut",
      onUpdate: (tween) => {
        this.ahead = tween.getValue() ?? side;
        if (!this.mood) this.turn(this.ahead);
      },
    });
  }

  /**
   * One arm points out to the side it looks at and the other is bent up beside its
   * head, which dips; then all of it flips to the other side. Every pup has a
   * rhythm of its own, so a crowd is never in step.
   */
  private dance(up: number) {
    const beats = (this.scene.time.now + this.offbeat) / this.beat;
    const side = Math.floor(beats) % 2 ? -1 : 1;
    const t = beats % 1;
    // It flips over fast, and dips slowly.
    const over = side * (Math.min(1, t * 5) * 2 - 1);
    const dip = Phaser.Math.Easing.Sine.InOut(t);
    this.swing = { x: (over * 3 + side * dip * 3) * this.size * up, y: dip * 3 * this.size * up };
    this.tilt(side * (dip * 0.42 - 0.2) * up);
    if (this.facing !== side) this.turn(side);
    danceArms(this.arms, up, side, dip, this.color, this.skin);
  }

  /** Turn its face to one side, or ahead with 0. */
  private turn(side: number) {
    this.facing = side;
    this.redraw();
    this.drawGlint();
    this.glint.setPosition(side * TURN * SLIM, 0);
  }

  /** Slap tentacles with the neighbour on one side: 1 is right, -1 is left. */
  highFive(side: number, neighbour: number, delay: number) {
    if (this.blob) return;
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
        this.lift(Math.max(0, up), { side, front: true });
        this.drawLegs();
        this.arms.clear();
        drawTentacle(this.arms, { x: side * 6, y: 14 }, { x: side * 22, y: 10 - up * 12 }, tip, this.color, 6.5, 4, false, this.skin);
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
    this.swing = { x: 0, y: 0 };
    this.lift(0);
    if (this.facing !== this.ahead) this.turn(this.ahead);
    this.arms.clear();
    this.glint.setVisible(!this.asleep && !this.face);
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
    this.over.setDepth(depth + 0.004);
  }

  /** On the edge and about to go over it, `amount` of the way: it leans out, wobbles and looks shocked. A negative amount is to the left, and 0 means it is safe again. */
  teeter(amount: number) {
    if (!amount && !this.teetering) return;
    if (!amount) this.leant = Math.abs(this.turned);
    else if (this.slumps) this.trail = Math.sign(amount);
    if (amount && this.mood) this.calm();
    if (!amount === this.teetering) this.make(amount ? "wide" : null);
    this.teetering = amount !== 0;
    const lean = Math.abs(amount);
    this.tilt(amount * 0.38 + Math.sin(this.scene.time.now / 45) * 0.12 * lean);
    this.swing = { x: amount * 7, y: lean * 1.5 };
    this.moveTo(this.x, this.y);
  }

  setPlaced(placed: boolean) {
    this.pin.setVisible(placed);
  }

  look(angle: number) {
    this.glint.setPosition(Math.cos(angle) * 1.4, Math.sin(angle) * 1.6);
  }

  /** In flight the tentacles stream a little, and the head leans with them so that the neck stays inside a helmet. */
  fly(v: Vec) {
    this.flying = Math.atan2(v.y, v.x);
    this.heading = Math.atan2(Math.min(v.y, 0) * 0.5 - 9, v.x * 0.8);
    this.lean = this.sail ? 0 : this.heading + Math.PI / 2;
    this.tilt(this.turned);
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
    this.lean = 0;
    this.tilt(this.turned);
  }

  tilt(rotation: number) {
    this.turned = rotation;
    this.body.setRotation(rotation + this.lean);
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
    const k = Math.min(1, this.size / PUP_SIZE);
    const [cos, sin] = [Math.cos(back), Math.sin(back)];
    // The flames turn with the body, but still point straight back
    this.flames.save().rotateCanvas(-this.lean);
    for (const s of [-1, 1]) {
      const [x, y] = [s * 20 * Math.cos(this.lean) - 12 * Math.sin(this.lean), s * 20 * Math.sin(this.lean) + 12 * Math.cos(this.lean)];
      const long = 26 + Math.random() * 14;
      this.flames.fillStyle(0xff9a4f, 0.9).fillTriangle(x - sin * 6, y + cos * 6, x + sin * 6, y - cos * 6, x + cos * long, y + sin * long);
      this.flames.fillStyle(0xffe27a).fillTriangle(x - sin * 3, y + cos * 3, x + sin * 3, y - cos * 3, x + cos * long * 0.55, y + sin * long * 0.55);
    }
    this.flames.restore();
    const puff = this.scene.add
      .circle(this.x + cos * 40 * k, this.y + (8 + sin * 40) * k, (4 + Math.random() * 4) * k, 0xd5dbee, 0.4)
      .setDepth(3.5);
    this.scene.tweens.add({ targets: puff, scale: 2.4, alpha: 0, duration: 650, onComplete: () => puff.destroy() });
  }

  /** Dust flies out to both sides from under it. */
  dust() {
    if (!this.surface) return;
    const at = footing(this.surface, this.at, 0);
    // Along the surface, and away from it
    const far = Math.hypot(this.x - at.x, this.y - at.y) || 1;
    const up = { x: (this.x - at.x) / far, y: (this.y - at.y) / far };
    const color = mix(COLORS.PLATFORM_TOP, 0xffffff, 0.55);
    const k = this.size / PUP_SIZE;
    for (let i = 0; i < 18; i++) {
      const s = i % 2 ? 1 : -1;
      const from = footing(this.surface, this.at, s * (4 + Math.random() * 8) * k);
      const [out, rise] = [s * (10 + Math.random() * 24) * k, (2 + Math.random() * 12) * k];
      const puff = this.scene.add.circle(from.x, from.y, (2.6 + Math.random() * 2.8) * k, color, 0.7).setDepth(6.5);
      this.scene.tweens.add({ targets: puff, x: from.x - up.y * out + up.x * rise, y: from.y + up.x * out + up.y * rise, scale: 1.9, alpha: 0, duration: 480 + Math.random() * 380, ease: "Quad.out", onComplete: () => puff.destroy() });
    }
  }

  /** Stop walking and go where the player drags. */
  dragTo(to: Vec) {
    this.walk?.remove();
    const moved = dist(this, to);
    this.stride += moved;
    if (moved > 0.3) {
      this.way = Math.sign(to.x - this.x) || this.way;
      this.pace = 1;
    }
    this.moveTo(to.x, to.y);
    this.rest();
  }

  /** Whatever it was walking to, it isn't any more: no tentacle stays in the air. */
  private halt() {
    this.walk?.remove();
    this.resting?.remove();
    this.pace = 0;
  }

  /** All its tentacles are down again a moment after it stops. */
  private rest() {
    this.resting?.remove();
    this.resting = this.scene.time.delayedCall(90, () => {
      this.pace = 0;
      this.drawLegs();
    });
  }

  /** It hangs from a friend, over the edge of this. */
  dangle(surface: SurfaceDef) {
    this.stand(surface);
    this.dangling = true;
    this.moveTo(this.x, this.y);
  }

  stand(surface: SurfaceDef) {
    this.surface = surface;
    this.tilt(0);
    if (this.blob) this.redraw();
  }

  standOn(surface: SurfaceDef) {
    this.stand(surface);
    this.scene.tweens.add({ targets: this.body, scaleY: { from: 0.65 * this.size, to: this.size }, scaleX: { from: 1.3 * this.size, to: this.size }, duration: 260, ease: "Back.out" });
  }

  /** Walk along the surface, which may itself be moving, or go faster than a walk with a `hurry` above 1. Returns how long it takes in ms. */
  walkTo(to: Vec, surface: SurfaceDef, hurry = 1): number {
    this.halt();
    const from = { x: this.x - surface.x, y: this.y - surface.y };
    const end = { x: to.x - surface.x, y: to.y - surface.y };
    const length = dist(from, end);
    if (length < 0.5) {
      this.drawLegs();
      return 0;
    }
    const duration = Math.max(200, (length / WALK_SPEED / hurry) * 1000);

    const round = surface.type === "asteroid";
    const a0 = Math.atan2(from.y, from.x);
    const turn = angleDiff(a0, Math.atan2(end.y, end.x));
    this.way = Math.sign(round ? turn : end.x - from.x) || 1;
    const r0 = Math.hypot(from.x, from.y);
    const r1 = Math.hypot(end.x, end.y);
    this.walk = this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration,
      onUpdate: (tween) => {
        const t = tween.getValue() ?? 1;
        this.stride = t * length;
        this.pace = Math.min(1, (t * length) / 6, ((1 - t) * length) / 6);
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
    this.comeDown(() => this.sitDizzy(to));
  }

  /** It didn't hold on to anything either, but it wasn't high up: it lands on its feet, none the worse for it. */
  touchDown(done: () => void) {
    // Nobody tells it to walk before it is down
    this.hopping = true;
    this.comeDown(() => {
      this.hopping = false;
      sound.land();
      this.standOn(GROUND);
      this.moveTo(this.x, WORLD.GROUND_Y - PUP.RADIUS - PUP.LIFT);
      done();
    });
  }

  /** Let go of everything and drop to the ground. */
  private comeDown(done: () => void) {
    this.calm();
    this.halt();
    this.surface = null;
    this.setPlaced(false);
    this.setAsleep(false);
    this.setLost(false);
    this.calm();
    this.setHelmet(false);
    const floor = WORLD.GROUND_Y - PUP.RADIUS - PUP.LIFT;
    const from = Math.min(this.y, floor);
    this.walk = this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: Math.sqrt(floor - from) * 34 + 1,
      onUpdate: (tween) => this.moveTo(this.x, from + (floor - from) * (tween.getValue() ?? 1) ** 2),
      onComplete: done,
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
    // Some sit on the step behind the front row.
    this.stand({ ...GROUND, y: at.y + PUP.RADIUS + PUP.LIFT + 10 });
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
    const out = to ? to.x : this.x < WORLD.WIDTH / 2 ? -50 : WORLD.WIDTH + 50;
    this.stagger(out, () => (to ? this.sitWith(to) : this.destroy()));
  }

  /** Walk slowly while dizzy, not quite upright, and sit down in a heap at the end. */
  stagger(out: number, done = () => this.sag(HEAP)) {
    this.halt();
    this.sag(STOOP);
    const { x, y } = this;
    this.walk = this.scene.tweens.addCounter({
      from: x,
      to: out,
      duration: (Math.abs(out - x) / WANDER_SPEED) * 1000,
      onUpdate: (tween) => {
        const now = tween.getValue() ?? out;
        this.stride = Math.abs(now - x);
        this.way = Math.sign(out - x) || 1;
        this.pace = Math.min(1, this.stride / 6, Math.abs(out - now) / 6);
        this.tilt(Math.sin(this.stride / 16) * 0.07);
        this.moveTo(now, y);
      },
      onComplete: done,
    });
  }

  /** Sink down on to its tentacles, or push itself up again. */
  private sag(slump: number) {
    this.slumping?.remove();
    this.slumping = this.scene.tweens.addCounter({
      from: this.slump,
      to: slump,
      duration: 280,
      ease: "Sine.out",
      onUpdate: (tween) => {
        this.slump = tween.getValue() ?? slump;
        this.moveTo(this.x, this.y);
      },
    });
  }

  /** Swirls for eyes after a moment, for this long, or until it is told otherwise if that is 0. */
  spin(delay: number, ms: number) {
    this.spell?.remove();
    this.spell = this.scene.time.delayedCall(delay, () => {
      this.setDizzy(true);
      if (ms) this.spell = this.scene.time.delayedCall(ms, () => this.setDizzy(false));
    });
  }

  /** Swirls for eyes, turning slowly, and it can't hold itself up. */
  setDizzy(dizzy: boolean) {
    if (!dizzy) this.spell?.remove();
    if (dizzy || this.slump) this.sag(dizzy ? HEAP : 0);
    if (dizzy === this.swirls.length > 0) return;
    for (const s of this.swirls) s.destroy();
    this.swirls = [];
    if (dizzy) {
      for (const [s, head] of this.heads.flatMap((h) => [[-1, h], [1, h]] as const)) {
        const g = this.scene.add.graphics({ x: (head.x + s * SWIRL.x * SLIM * head.wide) * HEAD_SCALE, y: (head.y + SWIRL.y) * HEAD_SCALE }).setScale(HEAD_SCALE * 0.95 * head.tall);
        drawSwirl(g);
        this.body.add(g);
        this.swirls.push(g);
        this.scene.tweens.add({ targets: g, rotation: Math.PI * 2, duration: 1500, repeat: -1 });
      }
    }
    this.redraw();
    this.glint.setVisible(!dizzy && !this.asleep && !this.face);
  }

  /** Makes a face until it is told otherwise, or shows the back of its head with "back". */
  make(face: Eyes | null) {
    this.face = face;
    this.sweat?.destroy();
    this.sweat = null;
    if (face === "teeth") {
      const drop = this.scene.add.graphics().setScale(HEAD_SCALE);
      this.body.add(drop);
      this.sweat = drop;
      this.scene.tweens.add({ targets: drop, alpha: 1, duration: 60_000, repeat: -1, onUpdate: () => drop.active && drawSweat(drop.clear(), this.scene.time.now / 1000) });
    }
    this.glint.setVisible(!face && !this.asleep && !this.swirls.length);
    this.redraw();
  }

  /** Upside down with its head in the sand at this place, and its tentacles kicking in the air until `unplant`. */
  plant(at: Vec) {
    this.calm();
    this.halt();
    this.surface = null;
    this.heading = Math.PI / 2;
    this.planted = this.scene.tweens.addCounter({
      from: 0, to: 1000, duration: 125000,
      onUpdate: (tween) => {
        this.kick = tween.getValue() ?? 0;
        this.tilt(Math.PI + Math.sin(this.kick * 0.7) * 0.08);
        this.moveTo(at.x, at.y);
      },
    });
  }

  /** Pulled out again, with nothing under it yet. */
  unplant() {
    this.planted?.remove();
    this.planted = null;
    this.kick = 0;
    this.heading = null;
  }

  /** The swirls stop, and it finds its feet again. */
  comeTo(glad = true) {
    this.halt();
    this.tilt(0);
    this.setDizzy(false);
    if (glad) this.feel("cheer");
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
    this.halt();
    this.popBubble();
    const size = this.full;
    const from = { x: this.x, y: this.y, size: this.size };
    this.surface = null;
    if (this.blob) this.redraw();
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

  /** Too heavy to get up first when it goes over an edge. */
  get slumps(): boolean {
    return this.shape === "slouch";
  }

  /** Go over the edge and down along these points without getting up: it sags over the side, slides off and stays a heap all the way. */
  slumpTo(points: Vec[], ms: number, done: () => void) {
    this.calm();
    this.halt();
    const start = { x: this.x, y: this.y };
    const [out, ...rest] = points as [Vec, ...Vec[]];
    const side = Math.sign(out.x - start.x) || 1;
    // Round the corner instead of out over nothing and then down
    const [near, low] = [{ x: out.x - side * Math.min(14, Math.abs(out.x - start.x)), y: out.y }, { x: out.x, y: out.y + 22 }];
    const corner = [0.25, 0.5, 0.75].map((t) => ({ x: (1 - t) ** 2 * near.x + (1 - (1 - t) ** 2) * out.x, y: out.y + t * t * 22 }));
    const stops = [start, near, ...corner, low, ...rest];
    const lengths = stops.slice(1).map((p, i) => dist(p, stops[i]!));
    const all = lengths.reduce((a, b) => a + b, 0) || 1;
    const edge = lengths[0]! + 14;
    const from = this.leant;
    this.leant = 0;
    this.trail = side;
    this.surface = null;
    this.dangling = false;
    this.hopping = true;
    const smooth = (t: number) => Phaser.Math.Easing.Sine.InOut(Phaser.Math.Clamp(t, 0, 1));
    this.walk = this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: ms,
      ease: "Sine.inOut",
      onUpdate: (tween) => {
        const t = tween.getValue() ?? 1;
        const gone = t * all;
        let left = gone;
        let i = 0;
        while (i < lengths.length - 1 && left > lengths[i]!) left -= lengths[i++]!;
        const [a, b, u] = [stops[i]!, stops[i + 1]!, lengths[i] ? Math.min(1, left / lengths[i]!) : 1];
        // It leans over more and more until it is past the edge, and is level again by the time it gets down
        const lean = smooth((gone - edge + 34) / 44) * (1 - smooth((gone - edge - 14) / Math.max(20, all - edge - 18)));
        this.slide = { lean: side * lean * 0.85, sag: lean * 7 };
        this.swing = { x: side * from * 14 * (1 - smooth(t * 3)), y: 0 };
        this.tilt(side * Math.max(from * (1 - smooth(t * 3)), lean * 0.7));
        this.moveTo(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u);
      },
      onComplete: () => {
        this.slide = null;
        this.swing = { x: 0, y: 0 };
        this.hopping = false;
        done();
      },
    });
  }

  /** On an edge high up, waiting for something soft to jump on: it leans out a little and wobbles until it jumps. */
  dither(side: number) {
    this.calm();
    this.walk?.remove();
    this.look(Math.PI / 2);
    this.walk = this.scene.tweens.addCounter({ from: 0, to: 1, duration: 1000, repeat: -1, onUpdate: () => this.teeter(side * 0.38) });
  }

  /** Jump down to a place, `up` pixels up first. Whoever is too heavy for that sags over the edge and lets itself drop. */
  jumpTo(to: Vec, { up = JUMP.UP, slump = this.slumps, gravity = JUMP.GRAVITY } = {}, done: () => void) {
    this.teeter(0);
    this.pulled();
    const side = Math.sign(to.x - this.x) || 1;
    const start = { x: this.x, y: this.y };
    const out = slump ? slumpEnd(start, side) : start;
    const { ms, at } = jump(out, to, slump ? 0 : up, gravity);
    const sag = slump ? 520 : 0;
    const lean = (amount: number) => {
      this.slide = { lean: side * amount * 0.85, sag: amount * 7 };
      this.tilt(side * amount * 0.7);
    };
    if (slump) this.trail = side;
    this.walk = this.scene.tweens.addCounter({
      from: 0,
      to: sag + ms,
      duration: sag + ms,
      onUpdate: (tween) => {
        const gone = tween.getValue() ?? sag + ms;
        if (gone < sag) {
          const t = Phaser.Math.Easing.Sine.InOut(gone / sag);
          lean(t);
          return this.moveTo(start.x + (out.x - start.x) * Math.sqrt(t), start.y + (out.y - start.y) * t * t);
        }
        const t = (gone - sag) / ms;
        if (slump) lean(1 - Phaser.Math.Easing.Sine.InOut(Math.min(1, t * 1.25)));
        const p = at(t);
        this.moveTo(p.x, p.y);
      },
      onComplete: () => {
        this.slide = null;
        this.tilt(0);
        this.hopping = false;
        done();
      },
    });
  }

  /** Off its ledge, to be moved along by somebody in front of it, until it has `landed`. */
  pulled() {
    this.calm();
    this.halt();
    this.surface = null;
    this.dangling = false;
    this.swing = { x: 0, y: 0 };
    this.hopping = true;
    this.tilt(0);
  }

  landed() {
    this.hopping = false;
  }

  /** Get to another surface along these points, for as long as it takes to climb there, with a little jump if `leap` is set. */
  travel(points: Vec[], ms: number, leap: number, done: () => void) {
    this.pulled();
    const stops = [{ x: this.x, y: this.y }, ...points];
    const lengths = stops.slice(1).map((p, i) => dist(p, stops[i]!));
    const all = lengths.reduce((a, b) => a + b, 0) || 1;
    this.walk = this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: ms,
      ease: "Sine.inOut",
      onUpdate: (tween) => {
        const t = tween.getValue() ?? 1;
        let left = t * all;
        let i = 0;
        while (i < lengths.length - 1 && left > lengths[i]!) left -= lengths[i++]!;
        const [a, b, u] = [stops[i]!, stops[i + 1]!, lengths[i] ? Math.min(1, left / lengths[i]!) : 1];
        this.moveTo(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u - Math.sin(t * Math.PI) * leap);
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

  /** Pop up out of nothing. */
  hello() {
    this.scene.tweens.add({ targets: this.body, scale: { from: 0, to: this.size }, duration: 240, ease: "Back.out" });
  }

  /** Swell and tip from side to side, as pups in a line did when it was finished. Only the gallery shows it for now. */
  bounce() {
    this.scene.tweens.add({ targets: this.body, scale: 1.25 * this.size, angle: 14, yoyo: true, repeat: 3, duration: 130 });
  }

  /** Its arms are busy, or not up to anything. */
  get moody(): boolean {
    return this.mood !== null || this.swirls.length > 0;
  }

  /** Shift along the ground while hauling on a rope, leaning back. */
  haul(x: number, y: number, lean: number) {
    this.stride = Math.abs(x) + 1;
    this.pace += ((Math.abs(x - this.x) > 0.2 ? 0.7 : 0) - this.pace) * 0.2;
    if (!this.mood) this.tilt(lean);
    this.moveTo(x, y);
  }

  destroy() {
    this.gone = true;
    this.spell?.remove();
    this.mood?.remove();
    this.halt();
    this.slumping?.remove();
    this.turning?.remove();
    this.body.destroy();
    this.legs.destroy();
    this.over.destroy();
    this.searching?.remove();
    this.zzz?.destroy();
  }

  private drawLegs() {
    const g = this.legs;
    g.clear();
    if (this.blob) return;
    g.setY(-this.hop);
    const over = this.over.clear().setY(-this.hop);
    const { x, y, size, sink } = this;
    const surface = this.dangling ? null : this.surface;
    const [skin, tips] = [shade(this.skin, this.dim), shade(this.color, this.dim)];
    const { dark, light } = tones(this.skin, this.dim);
    const middle = { x: x + sink.x + this.swing.x, y: y + sink.y + this.swing.y };
    if (surface && hangs(surface)) {
      // Wrapped round a vine or a rope, half of them above and half below, and hand over hand when it climbs.
      const { wide = 1, stand } = BODIES[this.shape];
      const longer = (stand - BODIES.wader.stand) * size;
      const { busy } = this;
      const { free, raised } = share({}, LEGS, busy);
      const arms = Array.from({ length: free.length - raised.length }, (_, i) => {
        const [up, side] = [i % 2 ? 1 : -1, i % 4 < 2 ? -1 : 1];
        const step = this.stride > 0 ? Math.sin(this.stride / 6 + i * 2.1) * 4 : 0;
        const grip = { x: surface.x + side * 2, y: y + up * (21 + Math.floor(i / 2) * 7) * size + step + (up > 0 ? longer : 0) };
        const root = { x: x + side * 7 * size, y: y + up * 5 * size + (up > 0 ? longer : 0) };
        const bend = { x: x + side * 14 * size, y: (root.y + grip.y) / 2 };
        return Array.from({ length: 9 }, (_, k) => {
          const t = k / 8;
          const go = (n: "x" | "y") => (1 - t) ** 2 * root[n] + 2 * (1 - t) * t * bend[n] + t * t * grip[n];
          return { x: go("x"), y: go("y"), r: (2.4 - 1.3 * t) * size, color: mix(skin, tips, t) };
        });
      });
      const trunk = ([[4, 11.4], [9, 10], [13, 6.6]] as const).map(([down, r], i) => ({ x, y: y + down * size + (i ? longer : 0), r: r * wide * size, color: skin }));
      const lifted = busy.front ? [] : raised.map((_, n) => Array.from({ length: 9 }, (_, k) => {
        const [across, high, r] = overhead(n || raised.length < 2 ? 1 : -1, k / 8, busy, wide);
        return { x: x + across * size, y: y + (12 + (high - 12) * busy.up) * size, r: r * size, color: mix(skin, tips, k / 8) };
      }));
      const ahead = inFront(busy);
      if (ahead) pour(over, lifted, dark, size);
      return pour(g, [...arms, ...(ahead ? [] : lifted), trunk], dark, size);
    }
    // Which way the tentacles leave the body: down to the surface, or behind.
    const below = surface && footing(surface, { x, y }, 0);
    const { slide } = this;
    const down = slide ? Math.PI / 2 + slide.lean : below ? Math.atan2(below.y - y, below.x - x) : (this.heading ?? -Math.PI / 2) + Math.PI;
    drawBody(g, this.shape, {
      turn: this.body.rotation,
      busy: this.trail && !this.busy.face ? { ...this.busy, face: this.trail } : this.busy, middle, size, dx: Math.cos(down), dy: Math.sin(down), skin, tips, rim: dark, light,
      ground: slide ? (BODIES[this.shape].stand - slide.sag) * size : below ? Math.hypot(below.x - middle.x, below.y - middle.y) : null,
      foot: surface ? (along) => footing(surface, { x, y }, along) : undefined,
      gait: this.pace > 0 ? { phase: this.stride / 6, way: this.way, pace: this.pace } : undefined,
      wave: (i) => Math.sin((x + y) / 22 + this.kick + i * 1.7) * 5 * size,
    }, over);
    // Goo boots
    if (this.kind.boost === "sticky" && below) {
      for (const side of [-1, -0.6, -0.2, 0.2, 0.6, 1]) {
        const foot = footing(surface, { x, y }, side * STANCE * size);
        g.fillStyle(COLORS.GOO).fillCircle(foot.x, foot.y - (below.y > y ? 1.4 * size : 0), (2.9 + (Math.abs(side) * 5 % 3) * 0.4) * size);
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

/** A coiled rope with a hook for the sling, with its middle this far down. */
function drawCoil(g: Phaser.GameObjects.Graphics, down: number) {
  g.save().translateCanvas(0, down);
  for (const [r, tall] of [[11, 8], [7.5, 5]] as const) {
    g.lineStyle(5.4, 0x8a6a38).strokeEllipse(0, 1, r * 2, tall * 2);
    g.lineStyle(3, 0xe6cf9f).strokeEllipse(0, 0.4, r * 2, tall * 2);
  }
  for (const [wide, color] of [[4.8, 0x596390], [2.4, 0xaab6d6]] as const) {
    g.lineStyle(wide, color).beginPath().moveTo(0, -5).lineTo(0, -13).strokePath();
    g.beginPath().arc(4.5, -13, 4.5, Math.PI, Math.PI * 2.25).strokePath();
  }
  g.restore();
}

/** A blob of goo for the sling, with its middle this far down. */
function drawBlob(g: Phaser.GameObjects.Graphics, y: number) {
  g.fillStyle(COLORS.GOO_DARK).fillEllipse(0, y + 2, 41, 35);
  g.fillStyle(COLORS.GOO).fillEllipse(0, y, 39, 33).fillCircle(-15, y + 9, 7).fillCircle(14, y + 10, 6.5).fillCircle(3, y - 13, 8);
  g.fillStyle(0xffffff, 0.65).fillEllipse(-8, y - 7, 10, 5.5).fillCircle(1, y - 12, 1.8);
  g.fillStyle(COLORS.GOO_DARK, 0.5).fillCircle(8, y + 5, 3.4).fillCircle(-4, y + 9, 2.2);
}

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

/** What is worn on the ears or the eyes, and so fits in a helmet. */
const INSIDE: ReadonlySet<OutfitId> = new Set(["vulpine", "db9000", "forge"]);

/** Hats go on top of a helmet, which lifts them by `up`. What fits in a helmet turns with the face. */
export function drawOutfit(g: Phaser.GameObjects.Graphics, wearing: OutfitId, up: number, facing = 0) {
  const turn = INSIDE.has(wearing) ? facing * TURN * SLIM * 0.6 : 0;
  const size = wearing === "vulpine" || wearing === "forge" ? 0.87 : 1;
  // The headset sits well clear of the eyes
  const wide = wearing === "vulpine" ? 1.05 : size;
  g.save().translateCanvas(turn, wearing === "bow" || INSIDE.has(wearing) ? 0 : (up ? 0 : LOWER) - up).scaleCanvas(wearing === "bow" ? 1 : SLIM * wide, size);
  drawWorn(g, wearing);
  g.restore();
}

/** How far down hats go on the head, which used to be higher. */
const LOWER = 2.5;

function drawWorn(g: Phaser.GameObjects.Graphics, wearing: OutfitId) {
  if (wearing === "vulpine") drawVulpine(g);
  else if (wearing === "db9000") drawScouter(g);
  else if (wearing === "forge") drawForge(g);
  else if (wearing === "party") {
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

/** The dome of the head, flat on top, and how wide it is at each height. Its sides go straight down into the body. */
const HEAD = { top: -13.5, bottom: 15, half: 19 };
/** Where the sides of the head start to turn in. */
const CHIN = 4;
const headHalf = (y: number) => {
  if (y < 1) return HEAD.half * (1 - Math.min(1, (1 - y) / (1 - HEAD.top)) ** 2.8) ** (1 / 2.4);
  // Round at the chin, inside the neck, so no corner shows when the body goes off to one side
  return HEAD.half * Math.sqrt(1 - Math.max(0, (y - CHIN) / (HEAD.bottom + 0.6 - CHIN)) ** 2);
};

/** The black of their eyes. */
const BLACK = 0x0a150a;
/** Where their round eyes are, set low and far apart, and how large. */
const EYES = { x: 11.2, y: 0.4, wide: 8.2, tall: 9 };
const PUPIL = 1.35;
/** Where one of them is, and how wide: when the head turns, the far one goes round the side. */
const eyeAt = (s: number, facing: number) => {
  const round = Math.max(0, s * facing);
  return { x: s * (EYES.x - round * 2.6), wide: EYES.wide * (1 - round * 0.2) };
};
/** The same in the scale of `drawHead`, for eyes that are drawn without the rest of the head. */
export const eyePlace = (s: number, facing: number) => {
  const { x, wide } = eyeAt(s, facing);
  return { x: (x + facing * TURN) * SLIM, y: EYES.y, wide: wide * SLIM, tall: EYES.tall };
};
/** Where the spirals go instead. They are larger, so a little closer together. */
export const SWIRL = { x: 10.6, y: -0.2 };
/** How far the face slides when the head turns. */
const TURN = 4.5;

/** How a face looks. Eyes are nearly all black, with a white pupil. All of them are listed in faces.ts, with what they mean. The last ones change the mouth too: `teeth` grits them, `gasp` drops its jaw, `brace` grits them with its eyes screwed shut, and `angry` bares them. `back` is the back of the head, and `blank` is `open` without the pupils, for a pup that moves them itself. */
export type Eyes = "open" | "blank" | "asleep" | "none" | "wide" | "teeth" | "gasp" | "brace" | "angry" | "sad" | "back";

/** The darker and the lighter shade of a skin. */
const tones = (tint: number, dim: boolean) => {
  const green = tint === COLORS.GLORP;
  return { dark: shade(green ? COLORS.GLORP_DARK : mix(tint, 0x2a1030, 0.42), dim), light: shade(green ? COLORS.GLORP_LIGHT : mix(tint, 0xffffff, 0.5), dim) };
};

/** The antenna of a baby: one, in the middle, that curls up into a spiral. */
function drawCurlicue(g: Phaser.GameObjects.Graphics, color: number, rim: number, knob: number) {
  const [mid, wide, turns] = [{ x: 0, y: -23.4 }, 5.6, 1.4];
  const stem = [0, 0.25, 0.5, 0.75].map((t) => ({ x: wide * t * t, y: -9 + t * (mid.y + 9), r: 2.5 - t * 0.9, color }));
  const spiral = Array.from({ length: 25 }, (_, i) => {
    const t = i / 24;
    const [a, r] = [-t * turns * Math.PI * 2, wide * (1 - t * 0.86)];
    return { x: mid.x + Math.cos(a) * r, y: mid.y + Math.sin(a) * r, r: 1.45 - t * 0.55, color };
  });
  pour(g, [[...stem, ...spiral]], rim, 0.6);
  const end = spiral.at(-1)!;
  g.fillStyle(knob).fillCircle(end.x, end.y, 1.7);
}

/** Pale on top, and at the chin the same green as the body it runs into, with round eyes far apart and a small smile. A `baby` has an antenna of its own, behind a `visor` there are no eyes to see, and a `deep` mouth is a longer v. */
export function drawHead(g: Phaser.GameObjects.Graphics, tips: number | null, dim = false, eyes: Eyes = "open", facing = 0, tint: number = COLORS.GLORP, { baby = false, visor = false, deep = false }: { baby?: boolean; visor?: boolean; deep?: boolean } = {}) {
  const skin = shade(tint, dim);
  const { dark, light } = tones(tint, dim);
  g.save().scaleCanvas(SLIM, 1);
  // Antennae grow out of the head, wide at the base, with only a small knob
  const knob = tips === null ? mix(skin, light, 0.2) : shade(tips, dim);
  if (baby) drawCurlicue(g, mix(skin, light, 0.4), dark, knob);
  for (const s of baby ? [] : [-1, 1]) {
    const end = { x: s * 7.6, y: -25 };
    drawTentacle(g, { x: s * 7, y: -9 }, { x: s * 6.6, y: -17 }, end, mix(skin, light, 0.4), 5.5, 1.8);
    g.fillStyle(knob).fillCircle(end.x, end.y, 2);
  }
  for (let y = HEAD.top; y < HEAD.bottom; y++) {
    const t = (y - HEAD.top) / (HEAD.bottom - HEAD.top);
    const half = headHalf(y + 0.5);
    g.fillStyle(t < 0.45 ? mix(light, skin, t / 0.45) : mix(skin, dark, 0.2 * Math.sin((Math.PI * (t - 0.45)) / 0.55))).fillRect(-half, y, half * 2, 1.4);
  }
  // The rim ends where that of the body takes over
  const rim: Phaser.Math.Vector2[] = [];
  for (let i = -20; i <= 20; i++) {
    const y = HEAD.top + (Math.abs(i) / 20) ** 3 * (1 - HEAD.top);
    rim.push(new Phaser.Math.Vector2(Math.sign(i) * headHalf(y), y));
  }
  g.lineStyle(1.3, dark, 0.9).strokePoints(rim);
  if (eyes === "back") {
    g.restore();
    return;
  }
  // The face, which slides over when the head turns
  g.save().translateCanvas(facing * TURN, 0);
  const calm = eyes === "open" || eyes === "blank" || eyes === "asleep" || eyes === "none";
  if (calm) g.fillStyle(dark, 0.12).fillEllipse(0, 4.2, 17, 11).fillEllipse(0, 4.6, 12, 8);
  else g.fillStyle(dark, 0.22).fillEllipse(0, 7.5, 17, 11).fillEllipse(0, 8, 12, 8);
  for (const s of visor || eyes === "none" ? [] : [-1, 1]) {
    if (eyes === "asleep") {
      g.lineStyle(1.6, COLORS.EYE).beginPath().arc(s * 10.8, -1.6, 4, 0.3, Math.PI - 0.3).strokePath();
      continue;
    }
    if (eyes === "brace") {
      g.lineStyle(1.9, 0x10240f).strokePoints([[15.5, -3.2], [7.2, 0], [15, 2.8]].map(([x, y]) => new Phaser.Math.Vector2(s * x!, y!)));
      continue;
    }
    if (eyes === "wide") {
      // Wider than ever, with the pupils gone small
      const x = eyeAt(s, facing).x - s * 1.2;
      g.fillStyle(dark).fillEllipse(x, -1.8, 12, 13.6).fillStyle(BLACK).fillEllipse(x, -1.8, 10.8, 12.4);
      g.fillStyle(0xffffff).fillCircle(x, -1.7, 1.05);
      continue;
    }
    if (eyes === "sad") {
      // Big, looking down, under brows that go up in the middle
      g.fillStyle(BLACK).fillEllipse(s * 7.6, -1.6, 7.6, 8.6).fillStyle(0xffffff).fillCircle(s * 7.2, -0.2, 1.4);
      g.lineStyle(1.8, 0x24401c).lineBetween(s * 3.6, -9.4, s * 11.6, -6.6);
      continue;
    }
    if (eyes === "angry") {
      drawSquint(g, s, dark, 8.2, 0, 0.42);
      g.fillStyle(0xffffff).fillCircle(s * 7.4, 0.9, 0.95);
      g.lineStyle(2.6, 0x24401c).lineBetween(s * 2.6, -2.4, s * 13, -7.6);
      continue;
    }
    const { x, wide } = eyeAt(s, facing);
    g.fillStyle(BLACK).fillEllipse(x, EYES.y, wide, EYES.tall);
    if (eyes !== "blank") g.fillStyle(0xffffff, 0.95).fillCircle(x, EYES.y, PUPIL);
  }
  // No nose, only a mouth
  if (eyes === "wide") {
    g.fillStyle(0x2f4a24).fillEllipse(0, 10.2, 5, 5.4);
  } else if (eyes === "sad") {
    g.lineStyle(1.7, 0x2f4a24).beginPath().arc(0, 13.4, 4.6, Math.PI * 1.14, Math.PI * 1.86).strokePath();
    g.fillStyle(0xbfe8ff).fillCircle(11.6, 7, 1.9).fillTriangle(9.9, 6.2, 13.3, 6.2, 11.6, 2.4);
  } else if (eyes === "angry") {
    g.fillStyle(0x2f3a1c).fillRoundedRect(-6.6, 7.4, 13.2, 5.2, 2).fillStyle(0xffffff).fillRoundedRect(-5.8, 8.2, 11.6, 3.6, 1.2);
    g.lineStyle(0.8, 0x4a4a4a);
    for (const x of [-3, 0, 3]) g.lineBetween(x, 8.2, x, 11.8);
  } else if (eyes === "gasp") {
    g.fillStyle(0x2f4a24).fillEllipse(0, 7.6, 9.2, 6.4);
  } else if (eyes === "teeth" || eyes === "brace") {
    drawTeeth(g);
  } else if (!baby) {
    // A small v between the eyes, and below a visor. Babies have a dummy there
    const at = visor ? 4.4 : 2.6;
    const points = [[-2.5, at], [0, at + (deep ? 4.6 : 1.9)], [2.5, at]].map(([x, y]) => new Phaser.Math.Vector2(x!, y!));
    g.lineStyle(1.25, 0x2f4a24).strokePoints(points).fillStyle(0x2f4a24);
    for (const { x, y } of points) g.fillCircle(x, y, 0.62);
  }
  g.restore().restore();
}

/** How wide the body is, either side of its middle, at some distance below the middle of the head. */
const TRUNK = [[0, 11.9], [9, 11.9], [13, 11.4], [16, 10], [18, 8.4]] as const;

/**
 * The body between the head and the tentacles, in one piece with both. `dx, dy`
 * is which way it hangs, and it is never longer than `long`. Draw it before the head.
 */
export function drawTrunk(g: Phaser.GameObjects.Graphics, { x, y }: Vec, size: number, color: number, dx = 0, dy = 1, long = Infinity, wide = 1) {
  const side = (k: number) => TRUNK.map(([d, w]) => {
    const depth = Math.min(d * size, long);
    return new Phaser.Math.Vector2(x + dx * depth - dy * w * wide * size * k, y + dy * depth + dx * w * wide * size * k);
  });
  const [left, right] = [side(-1), side(1)];
  g.fillStyle(color).fillPoints([...left, ...right.reverse()], true);
  g.lineStyle(size, tones(color, false).dark, 0.9).strokePoints(left).strokePoints(right);
}

/** The same body under a head that is drawn at some scale of its own. */
export const drawTrunkUnder = (g: Phaser.GameObjects.Graphics, at: Vec, scale: number, long?: number) =>
  drawTrunk(g, at, scale / HEAD_SCALE, COLORS.GLORP, 0, 1, long);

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

/** Two rows of gritted teeth, in the scale of a head that is SLIM. */
function drawTeeth(g: Phaser.GameObjects.Graphics) {
  g.fillStyle(0x2f3a1c).fillRoundedRect(-8.5, 5.6, 17, 5.4, 2.2).fillStyle(0xffffff).fillRoundedRect(-7.4, 6.5, 14.8, 3.6, 1.3).lineStyle(0.8, 0x4a4a4a).lineBetween(-7.4, 8.3, 7.4, 8.3);
  for (const x of [-3.7, 0, 3.7]) g.lineBetween(x, 6.5, x, 10.1);
}

/** A drop of sweat runs down the side of the head, and then the next. `t` is in seconds. */
export function drawSweat(g: Phaser.GameObjects.Graphics, t: number) {
  const k = (t * 0.45) % 1, y = -11 + k * 15;
  g.fillStyle(0xdff6ff, Math.min(1, (1 - k) * 4)).fillCircle(-12.6 - k * 1.5, y, 2.3).fillTriangle(-14.7 - k * 1.5, y - 0.9, -10.5 - k * 1.5, y - 0.9, -12.6 - k * 1.5, y - 5.4);
}

/** One spiral eye, turning round 0,0. */
export function drawSwirl(g: Phaser.GameObjects.Graphics) {
  g.fillStyle(0xf4fbe4).fillCircle(0, 0, 5.6);
  const line: Phaser.Math.Vector2[] = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 4;
    const r = 0.4 + (i / 40) * 5;
    line.push(new Phaser.Math.Vector2(Math.cos(a) * r, Math.sin(a) * r));
  }
  // The last turn closes into a rim, so no white is left over on one side
  g.lineStyle(1.3, 0x10240f).strokePoints(line).strokeCircle(0, 0, 5.5);
}

/** One tentacle straight out to the side, and the other bent up on the far side of the head. */
function danceArms(g: Phaser.GameObjects.Graphics, up: number, side: number, dip: number, color: number, skin: number) {
  const out = { x: side * (12 + 29 * up), y: 17 - (6 - dip * 5) * up };
  drawTentacle(g, { x: side * 6, y: 14 }, { x: side * 24, y: 19 }, out, color, 6.5, 3.4, false, skin);
  const bent = { x: -side * (12 + 15 * up), y: 18 - (22 + dip * 5) * up };
  drawTentacle(g, { x: -side * 6, y: 14 }, { x: -side * 31, y: 20 }, bent, color, 6.5, 3.4, false, skin);
}

/** Two tentacles curled over the eyes: it can't look. */
export function coverEyes(g: Phaser.GameObjects.Graphics, up: number, color: number, skin: number = COLORS.GLORP) {
  const dark = skin === COLORS.GLORP ? COLORS.GLORP_DARK : mix(skin, 0x2a1030, 0.42);
  for (const s of [-1, 1]) {
    const tip = { x: s * (11.5 - up * 8.5), y: 11 - up * 11.5 };
    drawTentacle(g, { x: s * 7, y: 14 }, { x: s * 22, y: 13 - up * 12 }, tip, dark, 10.5, 13.5);
    drawTentacle(g, { x: s * 7, y: 14 }, { x: s * 22, y: 13 - up * 12 }, tip, mix(color, skin, 0.5), 7.5, 10.5, false);
  }
}

/** What a baby sucks on. */
export const drawDummy = (g: Phaser.GameObjects.Graphics, x = 0) =>
  g.fillStyle(0xff9ec4).fillEllipse(x, 7.4, 13, 8).fillStyle(0xffffff, 0.55).fillEllipse(x - 2.5, 5.8, 4.5, 1.8).lineStyle(2, 0x7fd4ff).strokeCircle(x, 11.4, 4);

/** What marks a special pup out. */
function drawBadge(g: Phaser.GameObjects.Graphics, kind: PupKind, collar: number | null) {
  if (collar !== null) {
    // A dark edge, so it shows on a pup of nearly the same colour
    g.lineStyle(6, 0x241a45).beginPath().arc(0, -1, 16, Math.PI * 0.18, Math.PI * 0.82).strokePath();
    g.lineStyle(3.5, collar).beginPath().arc(0, -1, 16, Math.PI * 0.2, Math.PI * 0.8).strokePath();
    g.fillStyle(0x241a45).fillCircle(0, 17.5, 4.6).fillStyle(collar).fillCircle(0, 17.5, 3.4);
  }
  if (has(kind, "baby")) {
    // A dummy to suck on
    drawDummy(g);
  }
  if (kind.boost === "sticky") {
    // Goo boots go on over the head, and it runs down its face between and beside the eyes
    g.fillStyle(COLORS.GOO).fillEllipse(0, -13.5, 23, 10);
    for (let y = -16; y < -7; y++) g.fillRect(-headHalf(y + 0.5) * SLIM - 1.2, y, headHalf(y + 0.5) * SLIM * 2 + 2.4, 1.4);
    for (const [x, end, w] of [[-14, 11, 5], [-9, -3.5, 4.6], [0, 3, 4.6], [8.6, -4, 4.6], [13.6, 7, 5]] as const) g.fillRoundedRect(x - w / 2, -11, w, end + 11, w / 2);
    g.fillCircle(-14, 9.5, 3.1).fillCircle(13.6, 5.6, 3);
    // More of it hangs from the chin
    g.fillEllipse(0, 16.5, 20, 6);
    for (const [x, end] of [[-6.5, 24], [0.5, 21], [6, 26]] as const) g.fillRoundedRect(x - 2.2, 15, 4.4, end - 15, 2.2);
    g.fillStyle(0xffffff, 0.6).fillEllipse(-5, -15, 7, 2.6).fillEllipse(-14.4, 6, 1.6, 4).fillEllipse(5.4, 22, 1.4, 3);
  }
}
