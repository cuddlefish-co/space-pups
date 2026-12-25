import Phaser from "phaser";
import { PART_IDS, type PartId } from "../core/parts.ts";
import { WORLD } from "../core/rules.ts";
import type { Vec } from "../core/types.ts";
import { Cutscene } from "./Cutscene.ts";
import { STAND } from "../view/PupView.ts";
import { drawHulk } from "../view/crash.ts";
import { CRASH_WORLD, worlds } from "../view/library.ts";
import { useLook } from "../view/looks.ts";
import { FITTED, drawFitted, drawPart } from "../view/parts.ts";
import { BEFORE_WIPE, CREW, SWEAT, type Worker, coloursAt, darkness, drawBeam, drawCrate, drawDesert, drawLamp, drawPoles, drawRoll, drawShade, drawTarp, drawWorker, handsFull, sunAt } from "../view/repairs.ts";
import { AT_WINDOW, drawWholeSaucer } from "../view/saucer.ts";
import { lookAt } from "../view/screen.ts";
import { sound } from "../view/sound.ts";
import { RES, button, gooTitle, label, setupCamera } from "../view/theme.ts";

const { WIDTH, HEIGHT } = WORLD;
/** How the ship lay after the crash, and where it stands once it is on its legs. */
const LYING = { x: 300, y: 815, turn: 0.16, scale: 1.9 };
const STANDING = { y: 800, turn: 0 };
/** The usual view, with every piece in it, and how big the sun is. */
const WIDE = 1.1;
const SUN = 92;
/** Where the crew walks, and the line further forward where the pieces are put down. */
const PATH = 962;
const ROW = 1040;
const CRATE = 884;
const LAMPS = [60, 540] as const;
const LAMP_GROUND = 940;
/** Who does what once the ship is standing. The last is the smallest, and does the fetching. */
const POSTS: ReadonlyArray<{ x: number; feet: number; job: Worker["job"]; crate?: true }> = [
  { x: 106, feet: CRATE, job: "wrench", crate: true }, { x: 494, feet: CRATE, job: "weld", crate: true }, { x: 352, feet: 770, job: "hammer" }, { x: 262, feet: CRATE, job: "wires", crate: true }, { x: 392, feet: PATH - 18, job: "fan" },
];
/** Where each of them works, on a saucer around 0,0. */
const WORK: ReadonlyArray<Vec | undefined> = [{ x: -84, y: 3 }, { x: 84, y: 3 }, { x: 52, y: -12 }, { x: -34, y: 4 }, undefined];
const LITTLE = POSTS.length - 1;
/** The order in which the pieces lie in the sand, from left to right. */
const LAID: readonly PartId[] = ["engine", "dome", "leg", "wheel", "tank", "fin", "seat", "battery", "light", "antenna"];
const slot = (id: PartId) => 34 + LAID.indexOf(id) * 59;

interface Piece extends Vec { scale: number; turn: number; by: number | null; shown: boolean }

/** How Baja Blastoff ends, without words: every piece comes back, and the crew works by day, by lamplight and in the shade until the ship flies off into the sun. */
export class RepairScene extends Cutscene {
  private lens = { x: WIDTH / 2, y: HEIGHT / 2, zoom: 1 };
  private ship = { x: 0, y: 0, turn: 0, scale: 1, shake: 0, whole: false, shown: true, aboard: 0 };
  /** The hour (see `coloursAt`), how hot it is, how big the sun is, and how much it dazzles. */
  private sky = { hour: 0, heat: 1, sun: SUN, dazzle: 0 };
  /** How deep the ship is in the sand, and how much of the camp has been set up. */
  private camp = { dug: 1, crates: 0, poles: 0, tarp: 0, gone: 0, lamps: 0 };
  private lamps = [{ up: 0, on: 0 }, { up: 0, on: 0 }];
  private roll = false;
  /** Whether what is carried is a lamp. */
  private bringing = false;
  private crew: Worker[] = [];
  private pieces = new Map<PartId, Piece>();
  private fitted = new Set<PartId>();
  private back!: Phaser.GameObjects.Graphics;
  private art!: Phaser.GameObjects.Graphics;
  private veil!: Phaser.GameObjects.Graphics;
  private glow!: Phaser.GameObjects.Graphics;

  constructor() {
    super("RepairScene");
  }

  init() {
    this.begin();
    this.lens = { x: WIDTH / 2, y: HEIGHT / 2, zoom: 1 };
    this.ship = { ...LYING, shake: 0, whole: false, shown: true, aboard: 0 };
    this.sky = { hour: 0, heat: 1, sun: SUN, dazzle: 0 };
    this.camp = { dug: 1, crates: 0, poles: 0, tarp: 0, gone: 0, lamps: 0 };
    this.lamps = [{ up: 0, on: 0 }, { up: 0, on: 0 }];
    this.roll = this.bringing = false;
    this.fitted = new Set();
    this.pieces = new Map(PART_IDS.map((id) => [id, { x: 0, y: 0, scale: 1.15, turn: 0, by: null, shown: false }]));
    this.crew = POSTS.map((_, i) => ({ x: -60, feet: PATH, size: CREW, tone: i, job: "none", sweat: 1 + i * 1.1, walking: false, facing: 0, ...(i === LITTLE && { baby: true }) }));
  }

  create() {
    setupCamera(this);
    lookAt(this, [0, WIDTH]);
    useLook(worlds().find(({ id }) => id === CRASH_WORLD)!.look);
    this.back = this.add.graphics().setDepth(0);
    this.art = this.add.graphics().setDepth(2);
    this.veil = this.add.graphics().setDepth(9);
    this.glow = this.add.graphics().setDepth(10).setBlendMode(Phaser.BlendModes.ADD);
    this.events.once("shutdown", () => (document.body.style.background = ""));
    this.stage();
    void this.play();
  }

  /** A place on the ship, wherever it is. */
  private on({ x, y }: Vec): Vec {
    const { ship } = this, [c, s] = [Math.cos(ship.turn) * ship.scale, Math.sin(ship.turn) * ship.scale];
    return { x: ship.x + x * c - y * s, y: ship.y + x * s + y * c };
  }

  protected draw(time: number, seconds: number) {
    const { lens, ship, sky, camp, back, art, veil, glow, crew } = this;
    // The picture never goes past the edge of the desert
    const [w, h] = [WIDTH / lens.zoom, HEIGHT / lens.zoom];
    this.cameras.main.setZoom(RES * lens.zoom).setScroll(Phaser.Math.Clamp(lens.x - w / 2, 0, WIDTH - w), Phaser.Math.Clamp(lens.y - h / 2, 0, HEIGHT - h));
    const c = coloursAt(sky.hour), night = darkness(sky.hour);
    const css = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
    document.body.style.background = css(c.top);
    this.cameras.main.setBackgroundColor(c.top);

    drawDesert(back.clear(), sky.hour, time, sky.heat, sky.sun);
    art.clear();
    if (camp.dug < 1 || !ship.whole) art.fillStyle(c.dark, 0.55).fillEllipse(LYING.x, 897, 380, 40);
    drawPoles(art, camp.poles);
    if (ship.shown) {
      art.save().translateCanvas(ship.x + Math.sin(time / 23) * ship.shake, ship.y + Math.cos(time / 19) * ship.shake).rotateCanvas(ship.turn).scaleCanvas(ship.scale, ship.scale);
      if (ship.whole) {
        drawFitted(art, () => true);
        drawWholeSaucer(art, time, AT_WINDOW.slice(0, ship.aboard));
      } else drawHulk(art, (id) => this.fitted.has(id));
      art.restore();
    }
    // Sand piled up against the side that hit first, until it is dug out
    if (camp.dug) {
      const down = (1 - camp.dug) * 56;
      art.fillStyle(c.light).fillEllipse(LYING.x + 95, LYING.y + 74 + down, 300, 62 * camp.dug).fillStyle(c.sand).fillEllipse(LYING.x + 20, LYING.y + 88 + down * 0.4, 460, 64);
    }
    LAMPS.forEach((x, i) => i < camp.lamps && drawLamp(art, x, LAMP_GROUND, this.lamps[i]!.up, this.lamps[i]!.on));
    POSTS.forEach(({ x, crate }) => crate && camp.crates && drawCrate(art, x, CRATE + (1 - camp.crates) * 60, night));
    // The ones further back first
    const order = crew.map((_, i) => i).sort((a, b) => crew[a]!.feet - crew[b]!.feet);
    for (const i of order) {
      const p = crew[i]!;
      // It waits with its brow until its tentacles are free
      if (p.sweat !== null && !(handsFull(p) && p.sweat % SWEAT.every > BEFORE_WIPE && p.sweat % SWEAT.every < SWEAT.wipe)) p.sweat += seconds;
      art.fillStyle(c.dark, p.job === "hammer" ? 0 : 0.4).fillEllipse(p.x, p.feet + 1, 36 * CREW, 8);
      const spot = WORK[i];
      const at = p.job === "pull" ? { x: p.x + (p.x < 300 ? -22 : 22), y: p.feet - 40 } : spot && this.on(spot);
      drawWorker(art, p, at, time, i === 2 && p.job === "hammer" ? p.feet + 4 : Math.max(p.feet, CRATE + 34));
      if (this.bringing && p.job === "carry") {
        // Folded up, and flat over its head
        art.save().translateCanvas(p.x - 60, p.feet - 74).rotateCanvas(Math.PI / 2);
        drawLamp(art, 0, 0, 0.45, 0);
        art.restore();
      }
      for (const [id, piece] of this.pieces) if (piece.shown && piece.by === i) this.drawPiece(id, { ...piece, x: p.x, y: p.feet - STAND * CREW * (i === LITTLE ? 0.74 : 1) - 52 + Math.sin(time / 90) * 1.5 });
    }
    if (this.roll) drawRoll(art, { x: crew[0]!.x, y: crew[0]!.feet - 74 }, { x: crew[1]!.x, y: crew[1]!.feet - 74 });
    for (const [id, piece] of this.pieces) if (piece.shown && piece.by === null) {
      if (piece.y > 1000) art.fillStyle(c.dark, 0.5).fillEllipse(piece.x, piece.y + 22, 50, 9);
      this.drawPiece(id, piece);
    }
    drawShade(art, camp.tarp, camp.gone);
    drawTarp(art, camp.tarp, camp.gone, time);

    // Night is laid over everything, thinner where there is light to work by
    const lit = (this.lamps[0]!.on + this.lamps[1]!.on) / 2;
    veil.clear();
    if (night) veil.fillStyle(0x0c0a2a, night * (0.52 - lit * 0.36)).fillRect(0, 0, WIDTH, HEIGHT);
    // By the end the sun is in front of whatever flies into it
    if (sky.dazzle) {
      const sun = sunAt(sky.hour);
      for (const [r, a] of [[1, 0.95], [1.35, 0.4], [2, 0.25], [3.2, 0.18]] as const) veil.fillStyle(0xfffbe6, a * sky.dazzle).fillCircle(sun.x, sun.y, sky.sun * r);
    }
    glow.clear();
    LAMPS.forEach((x, i) => this.lamps[i]!.on && drawBeam(glow, x, LAMP_GROUND, this.lamps[i]!.on, time));
  }

  private drawPiece(id: PartId, { x, y, scale, turn }: { x: number; y: number; scale: number; turn: number }) {
    this.art.save().translateCanvas(x, y).rotateCanvas(turn).scaleCanvas(scale, scale);
    drawPart(this.art, id);
    this.art.restore();
  }

  /** One of the crew walks somewhere. */
  private async walk(i: number, to: Partial<Vec>, speed = 170) {
    const p = this.crew[i]!, x = to.x ?? p.x, feet = to.y ?? p.feet;
    Object.assign(p, { walking: true, facing: Math.sign(x - p.x) * 0.9 });
    await this.move(p, { x, feet }, Math.max(120, (Math.hypot(x - p.x, feet - p.feet) / speed) * 1000), "Linear");
    Object.assign(p, { walking: false, facing: 0 });
  }

  /** Off the ground in an arc. */
  private hop(i: number, x: number, feet: number, high = 60, ms = 480) {
    const p = this.crew[i]!, from = { x: p.x, feet: p.feet };
    sound.boing();
    return new Promise<void>((done) => this.tweens.addCounter({
      from: 0, to: 1, duration: ms,
      onUpdate: (tween) => {
        const t = tween.getValue() ?? 1;
        Object.assign(p, { x: from.x + (x - from.x) * t, feet: from.feet + (feet - from.feet) * t - Math.sin(t * Math.PI) * high });
      },
      onComplete: () => done(),
    }));
  }

  /** Brings a piece in overhead and puts it down in its place in the row. */
  private async deliver(i: number, id: PartId, from: number) {
    const p = this.crew[i]!, piece = this.pieces.get(id)!;
    Object.assign(p, { x: from, feet: PATH, job: "carry" });
    Object.assign(piece, { shown: true, by: i });
    await this.walk(i, { x: slot(id) }, 185);
    Object.assign(piece, { by: null, x: p.x, y: p.feet - 85 });
    p.job = "none";
    await this.move(piece, { y: ROW }, 260, "Quad.in");
    if (id === "engine" || id === "battery" || id === "tank") sound.thump();
    else sound.clink();
    for (let n = 0; n < 4; n++) this.puff({ x: piece.x, y: ROW + 22 }, coloursAt(this.sky.hour).light, 12, 600, 50);
  }

  /** The smallest one throws a piece up, and it goes on. */
  private async fit(id: PartId) {
    const piece = this.pieces.get(id)!, p = this.crew[LITTLE]!;
    p.job = "none";
    await this.walk(LITTLE, { x: slot(id), y: ROW - 26 }, 330);
    p.job = "toss";
    sound.sling(0.5);
    const spot = FITTED[id];
    const to = this.on(id === "dome" ? { x: -6, y: -24 } : id === "seat" ? { x: -7, y: -19 } : (spot ?? { x: -40, y: 3 }));
    const from = { x: piece.x, y: piece.y, scale: piece.scale }, scale = (spot?.scale ?? (id === "dome" ? 1.6 : 0.45)) * this.ship.scale;
    await new Promise<void>((done) => this.tweens.addCounter({
      from: 0, to: 1, duration: 620,
      onUpdate: (tween) => {
        const t = tween.getValue() ?? 1;
        Object.assign(piece, { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * 110, scale: from.scale + (scale - from.scale) * t, turn: (id === "dome" ? 1 : 2) * Math.PI * t * Math.sign(to.x - from.x || 1) });
      },
      onComplete: () => done(),
    }));
    piece.shown = false;
    this.fitted.add(id);
    p.job = "none";
    sound.clang(1.5);
    for (let n = 0; n < 6; n++) this.puff(to, 0xffe27a, 7, 420, 120);
  }

  /** Everyone at their own post, on the ship and around it. */
  private async toWork() {
    await Promise.all(POSTS.map(async ({ x, feet, job, crate }, i) => {
      const p = this.crew[i]!;
      if (job === "fan") await this.walk(i, { x, y: feet }, 260);
      else {
        await this.walk(i, { x, y: PATH - 26 }, 260);
        await this.hop(i, x, feet, crate ? 40 : 90, crate ? 380 : 620);
      }
      p.job = job;
    }));
  }

  /** Back down on to the sand. */
  private async stop() {
    await Promise.all(POSTS.map(async ({ feet, job }, i) => {
      this.crew[i]!.job = "none";
      if (job !== "fan") await this.hop(i, this.crew[i]!.x + (job === "hammer" ? -24 : 0), PATH - 26, feet < 800 ? 40 : 24, 420);
    }));
  }

  /** The sounds of work, for as long as it goes on. */
  private racket(ms: number) {
    for (let at = 300; at < ms; at += 950) this.time.delayedCall(at, () => sound.tink());
    for (let at = 700; at < ms; at += 1700) this.time.delayedCall(at, () => sound.clang(1.8));
  }

  private look(x: number, y: number, zoom: number, ms: number) {
    return this.move(this.lens, { x, y, zoom }, ms, "Cubic.inOut");
  }

  private async play() {
    const { ship, sky, camp, crew, lamps } = this;
    // A line of pups over the hot sand, each with a piece of the ship over its head
    this.lens = { x: 190, y: 900, zoom: 1.55 };
    void this.look(300, 870, 1.25, 3600);
    const halves = [LAID.slice(5), LAID.slice(0, 5)];
    await Promise.all(halves[0]!.map(async (id, k) => {
      // The one in front goes the furthest
      const i = 4 - k;
      await this.wait(k === 0 ? 1500 : (4 - k) * 380);
      await this.deliver(i, id, -50);
      await this.wait(200);
      await this.walk(i, { x: 680 }, 260);
    }));
    void this.look(300, HEIGHT, WIDE, 2600);
    await Promise.all(halves[1]!.map(async (id, k) => {
      await this.wait(k * 380);
      await this.deliver(k, id, 660);
    }));
    this.chorus(1.1);
    await this.wait(500);

    // First it has to come up out of the sand
    const places = [96, 172, 430, 506, 300];
    await Promise.all(places.map((x, i) => this.walk(i, { x, y: PATH - 34 }, 260)));
    for (const p of crew) p.job = "heave";
    sound.stretch(0.8);
    ship.shake = 2.4;
    sound.creak(0.7);
    this.time.delayedCall(500, () => this.chorus(0.85));
    for (let i = 0; i < 26; i++) this.time.delayedCall(i * 45, () => this.puff({ x: 140 + Math.random() * 340, y: 890 }, coloursAt(0).light, 26, 1000, 110));
    this.tweens.add({ targets: camp, dug: 0, duration: 1300 });
    await this.move(ship, STANDING, 1300, "Back.out");
    ship.shake = 0;
    for (const p of crew) p.job = "none";
    await this.fit("leg");
    await this.fit("engine");

    // Work, with the sun beating down on it
    await this.move(camp, { crates: 1 }, 260, "Back.out");
    sound.thump();
    crew.forEach((p, i) => (p.sweat = i * 1.05));
    await this.toWork();
    this.racket(7600);
    await this.look(300, 815, 1.5, 1300);
    await this.wait(900);
    // One of them close up, as it wipes its brow
    crew[3]!.sweat = 1.1;
    await this.look(262, 858, 5, 1100);
    await this.wait(1250);
    sound.squelch();
    await this.wait(1100);
    void this.look(300, HEIGHT, WIDE, 1900);
    await this.wait(700);
    await this.fit("tank");
    crew[LITTLE]!.sweat = 2.9;
    await this.wait(1500);

    // The sun goes down on it
    for (const p of crew) p.sweat = null;
    this.tweens.add({ targets: sky, heat: 0, duration: 1500 });
    await this.move(sky, { hour: 2 }, 3400, "Sine.inOut");
    await this.stop();

    // Too dark to see, so two of them fetch the lamps
    await Promise.all([this.walk(0, { x: -50, y: PATH }, 300), this.walk(1, { x: 650, y: PATH }, 300)]);
    this.bringing = true;
    await Promise.all([0, 1].map(async (i) => {
      await this.wait(i * 350);
      crew[i]!.job = "carry";
      await this.walk(i, { x: LAMPS[i]!, y: LAMP_GROUND + 12 }, 170);
      crew[i]!.job = "none";
      camp.lamps = Math.max(camp.lamps, i + 1);
      sound.thump();
      await this.move(this.lamps[i]!, { up: 1 }, 700, "Back.out");
    }));
    this.bringing = false;
    await this.wait(300);
    for (const lamp of lamps) {
      sound.pop();
      // A flicker, and then it stays on
      lamp.on = 0.7;
      await this.wait(80);
      lamp.on = 0.1;
      await this.wait(110);
      await this.move(lamp, { on: 1 }, 160);
      await this.wait(260);
    }
    this.chorus(1.2);
    await this.toWork();
    this.racket(6200);
    void this.look(300, 810, 1.35, 1600);
    for (const id of ["battery", "wheel", "seat"] as const) await this.fit(id);
    await this.walk(LITTLE, { x: 392, y: PATH - 18 }, 300);
    await this.wait(1500);

    // The next day is as hot as the one before
    void this.look(300, HEIGHT, WIDE, 2600);
    for (const lamp of lamps) this.tweens.add({ targets: lamp, on: 0, duration: 600, delay: 1500 });
    await this.move(sky, { hour: 3.35 }, 2700, "Sine.inOut");
    this.tweens.add({ targets: sky, heat: 1, duration: 1500 });
    await this.move(sky, { hour: 4 }, 1700, "Sine.out");
    crew.forEach((p, i) => (p.sweat = 2.6 + (i % 3) * 0.35));
    await this.wait(2300);
    await this.stop();
    void this.look(300, HEIGHT, 1.05, 1200);

    // So they put up the tarp
    await Promise.all([this.walk(0, { x: -190, y: PATH }, 420), this.walk(1, { x: -60, y: PATH }, 520)]);
    this.roll = true;
    crew[0]!.job = crew[1]!.job = "carry";
    void this.walk(2, { x: 500, y: PATH }, 200);
    await Promise.all([this.walk(0, { x: 60 }, 170), this.walk(1, { x: 190 }, 170)]);
    sound.creak(1.2);
    await this.move(camp, { poles: 1 }, 700, "Back.out");
    camp.poles = 1;
    sound.thump();
    this.roll = false;
    camp.tarp = 0.02;
    for (const i of [0, 1]) crew[i]!.job = "none";
    crew[2]!.job = "pull";
    this.tweens.add({ targets: crew[2], x: 545, duration: 1500 });
    sound.roar(1.4);
    await this.move(camp, { tarp: 1 }, 1700, "Cubic.inOut");
    sound.flop();
    crew[2]!.job = "none";
    for (const p of crew) p.sweat = null;
    await this.wait(300);
    this.chorus(1.3);
    await this.wait(700);

    // The rest goes on in the shade
    await this.toWork();
    this.racket(5600);
    void this.look(300, 800, 1.2, 1500);
    for (const id of ["fin", "light", "dome", "antenna"] as const) await this.fit(id);
    await this.wait(900);
    await this.stop();
    ship.whole = true;
    sound.revive();
    for (let i = 0; i < 24; i++) this.puff(this.on({ x: Math.random() * 170 - 85, y: Math.random() * 40 - 30 }), 0xfff6c8, 7, 800, 60);
    void this.look(300, HEIGHT / 2, 1, 1500);
    await this.wait(900);

    // The wind can have the tarp
    crew[0]!.job = "pull";
    await this.wait(350);
    sound.roar(1.6);
    this.tweens.add({ targets: camp, crates: 0, duration: 400 });
    await this.move(camp, { gone: 1 }, 1500, "Quad.in");
    crew[0]!.job = "none";

    // All aboard, and straight up
    await Promise.all(crew.map(async (p, i) => {
      await this.wait(i * 190);
      await this.hop(i, ship.x - 10, ship.y - 30, 130, 560);
      Object.assign(p, { x: -500 });
      ship.aboard++;
      sound.pop();
    }));
    await this.wait(350);
    ship.shake = 2.5;
    sound.hum(70, 260, 2);
    for (let i = 0; i < 46; i++) this.puff({ x: ship.x + (Math.random() - 0.5) * 320, y: 890 }, coloursAt(4).light, 34, 1700, 90 + Math.random() * 240);
    await this.move(ship, { y: 560 }, 1900);
    ship.shake = 0;
    this.chorus(1.25);
    await this.wait(1000);
    // Into the sun, smaller and smaller, until there is only light
    const sun = sunAt(sky.hour);
    sound.hum(240, 1100, 2.6);
    this.tweens.add({ targets: sky, sun: 125, duration: 2600 });
    this.tweens.add({ targets: sky, dazzle: 1, duration: 900, delay: 1750, ease: "Quad.in" });
    this.tweens.add({ targets: ship, turn: -0.22, duration: 1300 });
    this.tweens.add({ targets: ship, scale: 0.05, duration: 2700, ease: "Cubic.out" });
    await this.move(ship, { x: sun.x, y: sun.y }, 2700, "Sine.inOut");
    ship.shown = false;
    sound.ping();
    await this.move(sky, { dazzle: 0, sun: SUN }, 1300);
    await this.wait(1000);
    this.endControls();
    sound.win();
    gooTitle(this, WIDTH / 2, 500, "Baja blasts off!", 72).setDepth(35);
    label(this, WIDTH / 2, 580, "The whole crew is back in the sky.", 24, "#ffe6cc").setStroke("#54272a", 6).setDepth(35);
    button(this, WIDTH / 2, 670, 210, 58, "Levels", () => this.leave(), true).setDepth(36);
  }
}
