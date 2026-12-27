import Phaser from "phaser";
import { PART_IDS, type PartId } from "../core/parts.ts";
import { WORLD } from "../core/rules.ts";
import type { Vec } from "../core/types.ts";
import { Cutscene } from "./Cutscene.ts";
import { AT, TILT, combing, drawClutter, drawHardHat, drawHulk, drawRepairs, drawWires } from "../view/crash.ts";
import { CRASH_WORLD, worlds } from "../view/library.ts";
import { CRACKS, DOME, alongCrack, drawBottle, drawPiece } from "../view/glass.ts";
import { useLook } from "../view/looks.ts";
import { headOf } from "../view/diver.ts";
import { playMusic, stopMusic } from "../view/music.ts";
import { FITTED, drawFitted, drawPart } from "../view/parts.ts";
import { FOOT, type Hold, MOP, type Worker, coloursAt, darkness, drawBeam, drawCrate, drawDesert, drawLamp, drawWorker, hug, inArms, lift, overhead } from "../view/repairs.ts";
import { AT_WINDOW, HATCH, drawRamp, drawWholeSaucer } from "../view/saucer.ts";
import { lookAt, onScreen } from "../view/screen.ts";
import { sound } from "../view/sound.ts";
import { RES, setupCamera } from "../view/theme.ts";
import { NOON, SHORE, SKY, drawBeachLife, drawBeachSky, shades } from "../view/beach.ts";
import { drawVentana } from "../view/ventana.ts";
import { zoneEnd } from "../view/zoneEnd.ts";

const { WIDTH, HEIGHT } = WORLD;
/** How the ship lay after the crash, how high the crew holds it, and where it stands once it is on its legs. */
const LYING = { x: 300, y: 820, turn: TILT, scale: 1.9 };
const HELD = 795;
const STANDING = 800;
const SUN = 92;
/** Where the crew stands in front of the ship, on the hull, and on a crate beside it. */
const SAND = 930;
const HULL = 773;
const CRATE = 884;
/** On the hull, right in front of the dome. */
const ON_TOP = 790;
const LAMPS = [82, 518] as const;
const LAMP_GROUND = 948;
/** The pieces lie in the sand in two rows, the one further back first, with all of them in full view. */
const ROWS: ReadonlyArray<{ ground: number; ids: readonly PartId[] }> = [
  { ground: 992, ids: ["leg", "tank", "seat", "wheel", "engine"] },
  { ground: 1056, ids: ["dome", "fin", "snacks", "light", "battery"] },
];
const slot = (id: PartId): Vec => {
  const row = ROWS.find(({ ids }) => ids.includes(id))!;
  return { x: 130 + row.ids.indexOf(id) * 85, y: row.ground };
};
/** The size of a piece on its way to the ship. */
const LOOSE = 1.1;
/** Pieces this wide are easier to carry overhead. */
const OVER: readonly PartId[] = ["dome", "wheel", "seat", "light"];
/** The last of the crew is the smallest. */
const CREW = 5, LITTLE = CREW - 1;
/** Who squeezes the glue, and who brings the last piece of the dome. */
const GLUER = 2, LAST = 1;
/** The foot of the ramp, and how large they are at the top of it, at the hatch. */
const RAMP_FOOT = { x: 160, y: 948 };
const AT_HATCH = 0.74;
/** Who stands where in the line for the ramp, from the front: the little one last. */
const LINE = [0, 3, 2, 1, CREW - 1] as const;
const inLine = (place: number): Vec => ({ x: RAMP_FOOT.x - 4 - place * 34, y: RAMP_FOOT.y - 2 + (place % 2) * 6 });
/** How long the song takes to fade as they are about to go, in seconds. */
const FADE = 3.2;
/** One bar of the song, in milliseconds. The montage is cut to it, and the song plays on until they are about to leave. */
const BAR = (4 * 60000) / 124;

interface Piece extends Vec { scale: number; shown: boolean; /** Drawn along with whoever has it. */ by: number | null }

/** How Baja Blastoff ends, without words: the crew carries every piece back and rebuilds the ship to a norteño. They are about to fly off in it, and stay for the beach instead. */
export class RepairScene extends Cutscene {
  private lens = { x: WIDTH / 2, y: HEIGHT / 2, zoom: 1 };
  private ship = { x: 0, y: 0, turn: 0, scale: 1, shake: 0, whole: false, shown: true, aboard: 0, tucked: 0, /** How far the hatch is open and the ramp is out. */ hatch: 0, ramp: 0 };
  /** The dome while it is glued: which pieces are in place, how far the glue has got along each crack and out of it, and how far one that is on its way still has to go. */
  private dome = { busy: false, on: [false, false, false, false], glue: [0, 0, 0, 0], ooze: 0, loose: { piece: 0, by: null as number | null, x: 0, y: 0 } };
  /** Where the nozzle of the bottle is, and how hard it is squeezed. */
  private bottle = { shown: false, x: 0, y: 0, squeeze: 0 };
  /** The hour (see `coloursAt`), how hot it is, and how big the sun is. */
  private sky = { hour: 0, heat: 1, sun: SUN };
  /** How deep the ship is in the sand, whether four of the crew work on it as they do behind the levels, how bright the lamps are, what stands around, and whether the loose pieces are out of the picture. */
  private camp = { dug: 1, wreckers: false, lit: 0, crates: [] as number[], combers: false, tidy: false };
  private crew: Worker[] = [];
  /** Where on the ship each of them works, around 0,0. */
  private work: Array<Vec | undefined> = [];
  private pieces = new Map<PartId, Piece>();
  private fitted = new Set<PartId>();
  private hats: Array<Vec & { turn: number }> = [];
  /** How far the stripes have crossed the screen between two shots. */
  private wipe = { at: 0 };
  /** When the song began, or began again. */
  private began = 0;
  /** Once they have stayed: when the picture cut to the beach, and Baja Joe's across the water, which is only drawn once. */
  private beach: { at: number; coast: Phaser.GameObjects.Graphics; sign: Phaser.GameObjects.Text } | null = null;
  private back!: Phaser.GameObjects.Graphics;
  private art!: Phaser.GameObjects.Graphics;
  private veil!: Phaser.GameObjects.Graphics;
  private glow!: Phaser.GameObjects.Graphics;
  private stripes!: Phaser.GameObjects.Graphics;

  constructor() {
    super("RepairScene");
  }

  init() {
    this.begin();
    this.lens = { x: WIDTH / 2, y: HEIGHT / 2, zoom: 1 };
    this.ship = { ...LYING, shake: 0, whole: false, shown: true, aboard: 0, tucked: 0, hatch: 0, ramp: 0 };
    this.dome = { busy: false, on: [false, false, false, false], glue: [0, 0, 0, 0], ooze: 0, loose: { piece: 0, by: null, x: 0, y: 0 } };
    this.bottle = { shown: false, x: 0, y: 0, squeeze: 0 };
    this.sky = { hour: 0, heat: 1, sun: SUN };
    this.beach = null;
    this.camp = { dug: 1, wreckers: false, lit: 0, crates: [], combers: false, tidy: false };
    this.fitted = new Set();
    this.hats = [];
    this.wipe = { at: 0 };
    this.pieces = new Map(PART_IDS.map((id) => [id, { x: 0, y: 0, scale: LOOSE, by: null, shown: false }]));
    this.crew = [];
    this.work = [];
    for (let i = 0; i < CREW; i++) this.put(i, -200, SAND);
  }

  create() {
    setupCamera(this);
    lookAt(this, [0, WIDTH]);
    useLook(worlds().find(({ id }) => id === CRASH_WORLD)!.look);
    this.back = this.add.graphics().setDepth(0);
    this.art = this.add.graphics().setDepth(2);
    this.veil = this.add.graphics().setDepth(9);
    this.glow = this.add.graphics().setDepth(10).setBlendMode(Phaser.BlendModes.ADD);
    this.stripes = this.add.graphics().setDepth(20);
    this.events.once("shutdown", () => (document.body.style.background = ""));
    this.stage();
    void this.play();
  }

  /** One of the crew is somewhere else from one moment to the next, with nothing in its tentacles. */
  private put(i: number, x: number, feet: number, more: Partial<Worker> = {}, work?: Vec) {
    this.crew[i] = { x, feet, size: 1, tone: i, job: "none", mop: null, walking: false, hard: false, strains: false, facing: 0, holds: () => [], ...(i === LITTLE && { baby: true }), ...more };
    this.work[i] = work;
  }

  /** A place on the dome, from its middle. */
  private onDome = ({ x, y }: Vec): Vec => this.on({ x: DOME.x + x, y: DOME.y + y });

  /** A place on the ship, wherever it is. */
  private on({ x, y }: Vec): Vec {
    const { ship } = this, [c, s] = [Math.cos(ship.turn) * ship.scale, Math.sin(ship.turn) * ship.scale];
    const shake = this.shaking();
    return { x: ship.x + shake.x + x * c - y * s, y: ship.y + shake.y + x * s + y * c };
  }
  private shaking = (): Vec => ({ x: Math.sin(this.clock / 23) * this.ship.shake, y: Math.cos(this.clock / 19) * this.ship.shake });

  /** The underside of the ship, straight above somebody at `x`. */
  private under(x: number): Vec {
    const u = Phaser.Math.Clamp((x - this.ship.x) / this.ship.scale, -88, 88);
    const edge = (r: number, y: number, h: number) => (Math.abs(u) < r ? y + h * Math.sqrt(1 - (u / r) ** 2) : 0);
    return this.on({ x: u, y: Math.max(edge(92, 3, 17.5), edge(59, 9, 19)) - 2 });
  }

  protected draw(time: number, seconds: number) {
    const { lens, ship, sky, camp, back, art, veil, glow, stripes, crew } = this;
    // The picture never goes past the edge of the desert
    const [w, h] = [WIDTH / lens.zoom, HEIGHT / lens.zoom];
    const [left, top] = [Phaser.Math.Clamp(lens.x - w / 2, 0, WIDTH - w), Phaser.Math.Clamp(lens.y - h / 2, 0, HEIGHT - h)];
    this.cameras.main.setZoom(RES * lens.zoom).setScroll(left, top);
    if (this.beach) return this.drawBeach(time);
    const c = coloursAt(sky.hour), night = darkness(sky.hour);
    document.body.style.background = `#${c.top.toString(16).padStart(6, "0")}`;
    this.cameras.main.setBackgroundColor(c.top);

    drawDesert(back.clear(), sky.hour, time, sky.heat, sky.sun);
    art.clear();
    /** In the scale of the crash behind the levels, with the ship where it is here. */
    const asBehind = (draw: () => void) => {
      art.save().translateCanvas(LYING.x, LYING.y).scaleCanvas(LYING.scale, LYING.scale).translateCanvas(-AT.x, -AT.y);
      draw();
      art.restore();
    };
    if (camp.combers) {
      art.save().translateCanvas(-52, 22);
      combing(art, time / 1000);
      art.restore();
    }
    if (camp.dug || !ship.whole || ship.y === STANDING) art.fillStyle(c.dark, 0.55).fillEllipse(LYING.x, 897, 380, 40);
    if (ship.shown) {
      const shake = this.shaking();
      art.save().translateCanvas(ship.x + shake.x, ship.y + shake.y).rotateCanvas(ship.turn).scaleCanvas(ship.scale, ship.scale);
      if (ship.whole) {
        drawFitted(art, () => true, ship.tucked);
        drawWholeSaucer(art, time, AT_WINDOW.slice(0, ship.aboard), { hatch: ship.hatch, glued: true });
      } else drawHulk(art, (id) => this.fitted.has(id) || (id === "dome" && this.dome.busy), this.dome.busy ? this.dome : {});
      art.restore();
      if (ship.ramp) drawRamp(art, this.on(HATCH), RAMP_FOOT, ship.scale, ship.ramp);
    }
    if (camp.wreckers) asBehind(() => drawWires(art));
    // Sand piled up against the side that hit first, until it is dug out
    if (camp.dug) {
      const down = (1 - camp.dug) * 56;
      art.fillStyle(c.light).fillEllipse(LYING.x + 95, LYING.y + 74 + down, 300, 62 * camp.dug).fillStyle(c.sand).fillEllipse(LYING.x + 20, LYING.y + 88 + down * 0.4, 460, 64);
    }
    if (camp.wreckers) asBehind(() => {
      drawClutter(art, c.sand);
      drawRepairs(art, time);
    });
    if (camp.lit) for (const x of LAMPS) drawLamp(art, x, LAMP_GROUND, 1, camp.lit);
    for (const x of camp.crates) drawCrate(art, x, CRATE, night);

    // The ones further back first, people and pieces alike
    const things: Array<{ depth: number; draw: () => void }> = [];
    crew.forEach((p, i) => {
      if (p.mop !== null && (p.mop += seconds) > MOP.all) p.mop = null;
      things.push({ depth: p.feet, draw: () => {
        art.fillStyle(c.dark, p.feet < 850 || camp.crates.some((x) => p.feet <= CRATE && Math.abs(p.x - x) < 5) ? 0 : 0.4).fillEllipse(p.x, p.feet + 1, 36, 8);
        const spot = this.work[i];
        const tentacles = drawWorker(art, p, spot && this.on(spot), time);
        if (this.dome.loose.by === i) this.drawLoose();
        if (i === GLUER && this.bottle.shown) this.drawGlueBottle();
        for (const [id, piece] of this.pieces) if (piece.shown && piece.by === i) this.drawPiece(id, piece);
        tentacles();
      } });
    });
    for (const [id, piece] of this.pieces) if (piece.shown && piece.by === null && !camp.tidy) things.push({ depth: piece.y + FOOT * piece.scale, draw: () => {
      art.fillStyle(c.dark, 0.5).fillEllipse(piece.x, piece.y + FOOT * piece.scale, 50, 9);
      this.drawPiece(id, piece);
    } });
    for (const { draw } of things.sort((a, b) => a.depth - b.depth)) draw();
    for (const hat of this.hats) {
      art.save().translateCanvas(hat.x, hat.y).rotateCanvas(hat.turn).scaleCanvas(0.78, 0.78).translateCanvas(0, 14);
      drawHardHat(art);
      art.restore();
    }

    // Night is laid over everything, thinner where there is light to work by
    veil.clear();
    if (night) veil.fillStyle(0x0c0a2a, night * (0.52 - camp.lit * 0.36)).fillRect(0, 0, WIDTH, HEIGHT);
    glow.clear();
    if (camp.lit) for (const x of LAMPS) drawBeam(glow, x, LAMP_GROUND, camp.lit, time);

    // Stripes like those on a barrier sweep from one shot to the next, and cover all of it halfway
    stripes.clear();
    if (this.wipe.at > 0 && this.wipe.at < 1) {
      const lean = w * 0.35, long = w + lean * 2;
      const from = left - lean + (this.wipe.at * 2 - 1) * (long + lean);
      const slant = (x: number, wide: number) => [[x + lean, top], [x + lean + wide, top], [x + wide, top + h], [x, top + h]].map(([px, py]) => new Phaser.Math.Vector2(px, py));
      stripes.fillStyle(0xffc531).fillPoints(slant(from - lean, long + lean), true).fillStyle(0x2a2140);
      for (let i = 0; i < 8; i++) stripes.fillPoints(slant(from - lean + ((i + 0.25) * (long + lean)) / 8, (long + lean) / 16), true);
    }
  }

  private drawPiece(id: PartId, { x, y, scale }: Vec & { scale: number }) {
    this.art.save().translateCanvas(x, y).scaleCanvas(scale, scale);
    drawPart(this.art, id);
    this.art.restore();
  }

  /** The piece of the dome that is on its way, in the scale of the ship. */
  private drawLoose() {
    const { piece, x, y } = this.dome.loose, at = this.onDome({ x: 0, y: 0 }), { scale } = this.ship;
    this.art.save().translateCanvas(at.x + x, at.y + y).scaleCanvas(scale, scale);
    drawPiece(this.art, piece);
    this.art.restore();
  }

  /** Which way the bottle points: from whoever holds it to the end of the nozzle. */
  private aim(): Vec {
    const h = headOf(this.crew[GLUER]!), [dx, dy] = [this.bottle.x - h.x, this.bottle.y - h.y + 26], long = Math.hypot(dx, dy) || 1;
    return { x: dx / long, y: dy / long };
  }
  private drawGlueBottle() {
    const { x, y, squeeze } = this.bottle, d = this.aim();
    this.art.save().translateCanvas(x, y).rotateCanvas(Math.atan2(d.y, d.x) - Math.PI / 2).scaleCanvas(1 - 0.16 * squeeze, 1);
    drawBottle(this.art);
    this.art.restore();
  }

  /** The bottle goes along a crack and leaves glue in it, and its bearer keeps up on `side` of it. */
  private async squeezeAlong(crack: number, ms: number, side: number) {
    const { bottle, dome } = this, p = this.crew[GLUER]!, start = this.onDome(alongCrack(crack, 0));
    p.walking = true;
    void this.move(p, { x: start.x + side * 36 }, 240);
    await this.move(bottle, start, 240);
    p.walking = false;
    sound.squelch();
    await this.follow(ms, (t) => {
      const at = this.onDome(alongCrack(crack, t));
      dome.glue[crack] = Math.max(0.01, t);
      Object.assign(bottle, { x: at.x, y: at.y, squeeze: 0.6 + 0.4 * Math.sin(t * 16) });
      p.x = at.x + side * 36;
    });
    bottle.squeeze = 0;
  }

  /** Holds a piece of the dome over its head by its lower edge, and it goes along with its bearer until it is in place. */
  private bringGlass(i: number, piece: number, grips: readonly [Vec, Vec]) {
    const { loose } = this.dome;
    Object.assign(loose, { piece, by: i });
    this.crew[i]!.holds = () => grips.map((grip, n) => {
      const at = this.onDome(grip), side = n ? 1 : -1, to = { x: at.x + loose.x, y: at.y + loose.y }, h = headOf(this.crew[i]!);
      return { side, to, bend: { x: h.x + side * 30, y: (h.y + to.y) / 2 + 8 } };
    });
  }

  /** Pressed into the glue, which comes out on all sides. */
  private async stick(i: number) {
    const { dome } = this, p = this.crew[i]!;
    await this.move(dome.loose, { x: 0, y: 0 }, 420, "Quad.in");
    dome.on[dome.loose.piece] = true;
    dome.loose.by = null;
    p.strains = true;
    sound.squelch();
    sound.tink();
    this.ship.shake = 0.8;
    await this.move(dome, { ooze: dome.on.every(Boolean) ? 1 : 0.6 }, 420, "Back.out");
    this.ship.shake = 0;
    p.strains = false;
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
    return this.follow(ms, (t) => Object.assign(p, { x: from.x + (x - from.x) * t, feet: from.feet + (feet - from.feet) * t - Math.sin(t * Math.PI) * high }));
  }

  /** Runs from 0 to 1. */
  private follow(duration: number, each: (t: number) => void, ease = "Linear") {
    return new Promise<void>((done) => this.tweens.addCounter({ from: 0, to: 1, duration, ease, onUpdate: (tween) => each(tween.getValue() ?? 1), onComplete: () => done() }));
  }

  /** One of the crew has a piece in its tentacles from now on, in front of it on one side or over its head, and it goes wherever its bearer goes. */
  private take(i: number, id: PartId, side: number, over = false, scale = LOOSE) {
    const p = this.crew[i]!, piece = this.pieces.get(id)!;
    Object.assign(piece, { shown: true, by: i, scale });
    p.holds = () => {
      Object.assign(piece, over ? overhead(p, piece.scale) : inArms(p, side, id, piece.scale));
      return over ? lift(id, piece, piece.scale) : hug(side, id, piece, piece.scale);
    };
  }

  /** It still holds the piece while it moves it to a place of its own: down on to the sand, or up against the ship. */
  private async place(i: number, id: PartId, to: Vec & { scale?: number }, side: number, over: boolean, ms: number) {
    const p = this.crew[i]!, piece = this.pieces.get(id)!, from = { ...piece };
    p.holds = () => (over ? lift(id, piece, piece.scale) : hug(side, id, piece, piece.scale));
    await this.follow(ms, (t) => Object.assign(piece, { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, scale: from.scale + ((to.scale ?? from.scale) - from.scale) * t }), "Sine.inOut");
    p.holds = () => [];
  }

  /** The piece is part of the ship from now on. */
  private fit(id: PartId) {
    const piece = this.pieces.get(id)!;
    Object.assign(piece, { shown: false, by: null });
    this.fitted.add(id);
    sound.clang(1.5);
    for (let n = 0; n < 6; n++) this.puff(piece, 0xffe27a, 7, 420, 120);
  }

  /** Where a piece that shows goes on the ship, and how big it is there. */
  private spot(id: PartId): Vec & { scale: number } {
    const { x, y, scale } = FITTED[id]!;
    return { ...this.on({ x, y }), scale: scale * this.ship.scale };
  }

  /** Carries a piece to its place in the sand and puts it down there. */
  private async deliver(i: number, id: PartId, from: number) {
    const to = slot(id), side = from < to.x ? 1 : -1, over = OVER.includes(id);
    this.put(i, from, to.y - 3);
    this.take(i, id, side, over);
    // Those that have it in front of them stop short of the place
    await this.walk(i, { x: over ? to.x : 2 * to.x - inArms({ ...this.crew[i]!, x: to.x }, side, id, LOOSE).x }, 165);
    const piece = this.pieces.get(id)!;
    if (over) {
      // Off to one side, and down
      const p = this.crew[i]!;
      void this.move(p, { x: to.x - side * 40, feet: to.y - 10 }, 420);
      p.facing = side * 0.9;
    }
    await this.place(i, id, { x: to.x, y: to.y - FOOT * LOOSE }, side, over, over ? 420 : 300);
    piece.by = null;
    if (id === "engine" || id === "battery" || id === "tank") sound.thump();
    else if (id === "snacks") sound.boing();
    else sound.clink();
    for (let n = 0; n < 4; n++) this.puff({ x: piece.x, y: to.y }, coloursAt(this.sky.hour).light, 12, 600, 50);
  }

  /** The sounds of work, for as long as it goes on. */
  private racket(ms: number) {
    for (let at = 300; at < ms; at += BAR / 2) this.time.delayedCall(at, () => sound.tink());
  }

  private look(x: number, y: number, zoom: number, ms: number, ease = "Cubic.inOut") {
    return this.move(this.lens, { x, y, zoom }, ms, ease);
  }

  /** Waits for a bar of the song, counting from 0. */
  private bar(n: number) {
    return this.wait(Math.max(0, this.began + n * BAR - this.clock));
  }

  /** The next shot begins on a bar, with everybody and everything in a new place. The view keeps moving in slowly all through it. */
  private async shot(n: number, bars: number, [x, y, zoom, closer]: readonly [number, number, number, number], set: () => void) {
    await this.wait(Math.max(0, this.began + n * BAR - 190 - this.clock));
    await this.move(this.wipe, { at: 0.5 }, 190, "Linear");
    for (let i = 0; i < CREW; i++) this.put(i, -200, SAND);
    this.camp.crates = [];
    this.camp.wreckers = this.camp.tidy = false;
    this.clearAir();
    set();
    this.tweens.killTweensOf(this.lens);
    this.lens = { x, y, zoom };
    void this.look(x, y, zoom * closer, bars * BAR, "Linear");
    await this.move(this.wipe, { at: 1 }, 190, "Linear");
    this.wipe.at = 0;
  }

  private async play() {
    await this.bringBack();
    this.began = this.clock + 50;
    playMusic("desertNorteno");
    await this.montage();
    await this.almostLeave();
    await this.stay();
    this.endControls();
    onScreen(this, () => zoneEnd(this, CRASH_WORLD));
    sound.win();
  }

  /** A line of pups over the hot sand, each with a piece of the ship in its tentacles, and then once more from the other side. */
  private async bringBack() {
    this.lens = { x: 210, y: 900, zoom: 1.5 };
    void this.look(300, HEIGHT, 1.14, 4600);
    const [far, near] = ROWS;
    await Promise.all(this.crew.map(async (_, i) => {
      // The one in front goes the furthest
      await this.wait(i * 680);
      await this.deliver(i, far!.ids[4 - i]!, -60);
      await this.wait(150);
      await this.walk(i, { x: 670, y: 955 }, 330);
      await this.deliver(i, near!.ids[i]!, 660);
      await this.walk(i, { x: 100 + i * 100, y: 940 }, 260);
      this.crew[i]!.arms = "up";
    }));
    this.chorus(1.1);
    await this.wait(900);
  }

  private async montage() {
    const { ship, sky, camp, crew } = this;
    const hard = { hard: true };
    /** Somebody at work on a place of the ship. */
    const busy = (i: number, x: number, feet: number, job: Worker["job"], at?: Vec) => {
      if (feet === CRATE) camp.crates.push(x);
      this.put(i, x, feet, { ...hard, job }, at);
    };
    const wrench = { x: -84, y: 3 }, weld = { x: 86, y: 3 }, dent = { x: 52, y: -12 };

    // Hard hats on and the plans out, just as they are behind the levels
    await this.shot(0, 2, [300, 850, 1.16, 1.12], () => {
      Object.assign(camp, { wreckers: true, combers: true });
      this.put(LITTLE, 318, 948, { ...hard, facing: -0.8 });
    });
    this.racket(BAR * 1.6);

    // It weighs a lot, and it only comes up because they lift it
    const lifters = [156, 214, 386, 444];
    const grab = (x: number): Hold[] => [-1, 1].map((side) => {
      const to = this.under(x + side * 13);
      return { side, to, bend: { x: x + side * 24, y: Math.min(to.y + 32, 868) } };
    });
    await this.shot(2, 4, [300, 860, 1.34, 1.1], () => lifters.forEach((x, i) => this.put(i, x, 886, { ...hard, holds: () => grab(x) })));
    const effort = (on: boolean) => lifters.forEach((_, i) => (crew[i]!.strains = on));
    const sand = (n: number) => { for (let i = 0; i < n; i++) this.time.delayedCall(i * 40, () => this.puff({ x: 140 + Math.random() * 340, y: 893 }, coloursAt(0).light, 24, 900, 100)); };
    // Not at the first try
    await this.bar(2.5);
    effort(true);
    sound.stretch(0.8);
    sound.creak(0.7);
    sand(8);
    ship.shake = 1.4;
    await this.move(ship, { y: LYING.y - 9, turn: TILT - 0.05 }, 520, "Sine.out");
    await this.wait(140);
    await this.move(ship, { y: LYING.y, turn: TILT }, 230, "Quad.in");
    effort(false);
    ship.shake = 0;
    sound.thump();
    await this.bar(3.5);
    effort(true);
    sound.stretch(1);
    sound.creak(0.8);
    this.chorus(0.85);
    sand(24);
    ship.shake = 1.4;
    this.tweens.add({ targets: camp, dug: 0, duration: 1000 });
    await this.move(ship, { y: HELD, turn: 0 }, 1150, "Sine.inOut");
    ship.shake = 0.6;
    // They can't let go until it has something to stand on
    this.put(LITTLE, 640, 938, hard);
    this.take(LITTLE, "leg", -1);
    await this.walk(LITTLE, { x: 392 }, 330);
    await this.place(LITTLE, "leg", this.spot("leg"), -1, false, 300);
    this.fit("leg");
    void this.walk(LITTLE, { x: 300, y: 945 }, 260);
    await this.bar(5.35);
    await this.move(ship, { y: STANDING }, 260, "Quad.in");
    ship.shake = 0;
    sound.thump();
    sand(10);
    effort(false);
    lifters.forEach((_, i) => Object.assign(crew[i]!, { holds: () => [], ...(i % 2 ? { mop: 0 } : { arms: "up" }) }));

    // Two of them get the engine up under it, while another one fills up the tank
    const engine = this.pieces.get("engine")!;
    await this.shot(6, 2, [300, 850, 1.36, 1.08], () => {
      busy(3, 176, CRATE, "none");
      this.take(3, "tank", 1);
      busy(2, 352, HULL, "hammer", dent);
      busy(LITTLE, 482, CRATE, "wrench", weld);
      const { x, y, scale } = this.spot("engine");
      Object.assign(engine, { x: x + 190, y: y + 26, scale, shown: true, by: 1 });
      [-1, 1].forEach((side, i) => this.put(i, x + 190 + side * 47, SAND + 4, { ...hard, holds: () => [-1, 1].map((k) => ({
        side: -side, to: { x: engine.x + side * (17 * scale - 9), y: engine.y + k * 9 - 6 }, bend: { x: engine.x + side * 40, y: engine.y + k * 15 - 2 },
      })) }));
    });
    this.racket(BAR * 1.6);
    const under = this.spot("engine");
    for (const i of [0, 1]) Object.assign(crew[i]!, { walking: true, facing: -0.9 });
    this.tweens.add({ targets: [crew[0], crew[1], engine], x: "-=190", duration: 1250 });
    await this.place(3, "tank", { ...this.on({ x: -40, y: 2 }), scale: 0.62 }, 1, false, 900);
    this.fit("tank");
    crew[3]!.mop = 0;
    await this.bar(6.95);
    for (const i of [0, 1]) Object.assign(crew[i]!, { walking: false, facing: 0, strains: true });
    sound.stretch(0.9);
    await this.move(engine, { y: under.y }, 620, "Sine.inOut");
    for (const i of [0, 1]) Object.assign(crew[i]!, { strains: false, holds: () => [], arms: "up" });
    this.fit("engine");

    // It is hot work
    await this.shot(8, 1, [300, 862, 4.2, 1.07], () => {
      camp.tidy = true;
      this.put(3, 266, SAND - 22, { ...hard, job: "plan" });
      this.put(1, 336, SAND - 16, hard);
    });
    crew[3]!.mop = crew[1]!.mop = null;
    crew[1]!.mop = 0;
    this.time.delayedCall(240, () => sound.squelch());
    this.time.delayedCall(420, () => (crew[3]!.mop = 0));

    // The sun goes down on it, with a chair and a wheel on their way in through the top
    await this.shot(9, 2, [300, 830, 1.2, 1.08], () => {
      busy(0, 118, CRATE, "wrench", wrench);
      busy(1, 488, CRATE, "weld", weld);
      busy(2, 300, SAND + 12, "plan");
      busy(3, 222, HULL + 2, "none");
      this.take(3, "seat", 1);
      busy(LITTLE, 378, HULL + 2, "none");
      this.take(LITTLE, "wheel", -1, false, 0.9);
    });
    this.racket(BAR * 1.6);
    this.tweens.add({ targets: sky, hour: 1.75, heat: 0, duration: BAR * 1.8, ease: "Sine.in" });
    await this.wait(350);
    await this.walk(3, { x: 236 }, 60);
    await this.place(3, "seat", { ...this.on({ x: -7, y: -17 }), scale: 0.8 }, 1, false, 480);
    this.fit("seat");
    await this.walk(LITTLE, { x: 344 }, 90);
    await this.place(LITTLE, "wheel", { ...this.on({ x: 8, y: -14 }), scale: 0.45 }, -1, false, 480);
    this.fit("wheel");

    // On into the night, by lamplight
    await this.shot(11, 2, [300, 840, 1.08, 1.06], () => {
      sky.hour = 2;
      camp.lit = 1;
      busy(1, 488, CRATE, "weld", weld);
      busy(0, 262, CRATE, "none");
      this.take(0, "snacks", -1);
      busy(2, 200, HULL - 1, "none");
      this.take(2, "fin", -1);
      busy(3, 140, CRATE, "none");
      this.take(3, "battery", 1);
      busy(LITTLE, 352, HULL, "hammer", dent);
    });
    this.racket(BAR * 1.6);
    const hatch = { ...this.on({ x: -40, y: 2 }), scale: 0.6 };
    await this.wait(250);
    await this.place(3, "battery", hatch, 1, false, 600);
    this.fit("battery");
    await this.place(2, "fin", this.spot("fin"), -1, false, 600);
    this.fit("fin");
    await this.place(0, "snacks", { ...hatch, scale: 0.55 }, -1, false, 700);
    this.fit("snacks");
    this.chorus(1.2);

    // Morning, and the dome is glued back together. All but one piece of it is in place already
    const { dome, bottle } = this;
    await this.shot(13, 3, [292, 762, 2.05, 1.1], () => {
      camp.lit = 0;
      sky.hour = 3.1;
      this.pieces.get("dome")!.shown = false;
      Object.assign(dome, { busy: true, on: [true, false, true, true], glue: [0, 0, 1, 1], ooze: 0.6 });
      busy(3, 122, CRATE, "wrench", wrench);
      busy(LITTLE, 470, CRATE, "none");
      crew[LITTLE]!.facing = -0.8;
      this.put(GLUER, 350, ON_TOP, hard);
      const { x, y } = this.onDome(CRACKS[0]![0]!);
      Object.assign(bottle, { shown: true, x: x + 18, y: y - 22 });
      crew[GLUER]!.holds = () => {
        const d = this.aim(), h = headOf(crew[GLUER]!);
        // Round the bottle on both sides
        return [-1, 1].map((side) => ({ side, to: { x: bottle.x - d.x * 25 + side * 5, y: bottle.y - d.y * 25 + 2 }, bend: { x: h.x + side * 24, y: h.y - 4 } }));
      };
      this.put(LAST, 186, HULL + 4, hard);
      Object.assign(dome.loose, { x: -88, y: -16 });
      this.bringGlass(LAST, 1, [{ x: -22, y: -25 }, { x: 2, y: -25 }]);
    });
    this.tweens.add({ targets: sky, hour: 4, heat: 1, duration: BAR * 3, ease: "Sine.out" });
    // Glue along both edges of the gap
    await this.squeezeAlong(0, 1250, 1);
    await this.squeezeAlong(1, 620, 1);
    // Out of the way, and the last one in
    const aside = this.onDome({ x: 34, y: -34 });
    Object.assign(crew[GLUER]!, { walking: true });
    void this.move(bottle, aside, 520);
    void this.move(crew[GLUER]!, { x: 384 }, 520).then(() => (crew[GLUER]!.walking = false));
    crew[LAST]!.walking = true;
    this.tweens.add({ targets: dome.loose, x: 0, y: -14, duration: 620, ease: "Sine.inOut" });
    await this.move(crew[LAST]!, { x: 268, feet: ON_TOP + 4 }, 620);
    crew[LAST]!.walking = false;
    await this.stick(LAST);
    crew[LAST]!.holds = () => [];
    crew[LAST]!.arms = crew[GLUER]!.arms = "up";
    this.chorus(1.2);

    // One last light, one last knock
    await this.shot(16, 1.5, [300, 850, 1.16, 1.05], () => {
      dome.busy = false;
      this.fitted.add("dome");
      busy(1, 508, CRATE, "none");
      this.take(1, "light", -1);
      busy(2, 352, HULL, "hammer", dent);
      this.put(0, 150, SAND, { ...hard, facing: 0.8 });
      this.put(3, 230, SAND + 8, { ...hard, facing: 0.8 });
      this.put(LITTLE, 310, SAND + 4, { ...hard, facing: 0.8 });
    });
    await this.wait(150);
    await this.place(1, "light", this.spot("light"), -1, false, 650);
    this.fit("light");
    await this.bar(17.1);
    ship.whole = true;
    camp.combers = false;
    sound.revive();
    for (let i = 0; i < 24; i++) this.puff(this.on({ x: Math.random() * 170 - 85, y: Math.random() * 40 - 30 }), 0xfff6c8, 7, 800, 60);
    this.throwHats();
    this.chorus(1.3);
    await this.bar(17.9);
  }

  /** Every hat goes up in the air, and comes down somewhere in the sand. */
  private throwHats() {
    this.crew.forEach((p, i) => {
      Object.assign(p, { hard: false, arms: "up", job: "none", facing: 0 });
      const from = { x: p.x, y: p.feet - 46 }, to = { x: Phaser.Math.Clamp(p.x + [-60, 40, 70, -30, 50][i]!, 40, 560), y: 975 + (i % 3) * 26 };
      const hat = { ...from, turn: 0 };
      this.hats.push(hat);
      const way = to.x < from.x ? -1 : 1;
      void this.follow(1250 + i * 60, (t) => Object.assign(hat, { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * 190, turn: way * t * Math.PI * 2 })).then(() => sound.clink());
    });
  }

  /** The hatch opens and the ramp comes down. The song fades as the first of them sets foot on it, and they look at each other. */
  private async almostLeave() {
    const { ship, crew } = this;
    void this.look(180, 890, 1.5, 1300);
    await this.wait(700);
    sound.door();
    await this.move(ship, { hatch: 1 }, 380);
    await this.move(ship, { ramp: 1 }, 480, "Quad.in");
    sound.land();
    await Promise.all(crew.map(async (p, i) => {
      const place = LINE.indexOf(i);
      p.arms = undefined;
      if (p.feet < SAND - 8) await this.hop(i, p.x - 40, SAND + 6);
      await this.wait(place * 160);
      await this.walk(i, inLine(place), 230);
      p.facing = 0.8;
    }));
    await this.wait(300);
    // One step up, and the song goes
    const first = crew[LINE[0]]!, top = this.on(HATCH);
    await this.walk(LINE[0], RAMP_FOOT, 120);
    stopMusic(FADE);
    const from = { x: first.x, feet: first.feet }, up = 0.2;
    Object.assign(first, { walking: true, facing: 0.7 });
    await this.follow(900, (t) => Object.assign(first, { x: from.x + (top.x - from.x) * t * up, feet: from.feet + (top.y - from.feet) * t * up, size: 1 + (AT_HATCH - 1) * t * up }));
    first.walking = false;
    void this.look(104, 900, 2.3, 1800, "Sine.inOut");
    await this.wait(FADE * 1000 - 900);
    // It looks back down the line, and they all look at each other
    first.facing = -0.9;
    sound.chirp("gurgle", 4, { pitch: 1.35, volume: 0.3 });
    await this.wait(650);
    const [, a, b, c, little] = LINE.map((i) => crew[i]!) as [Worker, Worker, Worker, Worker, Worker];
    Object.assign(a, { facing: -0.9 });
    Object.assign(b, { facing: 0.9 });
    await this.wait(450);
    Object.assign(c, { facing: -0.9 });
    Object.assign(little, { facing: 0.9 });
    await this.wait(450);
    a.facing = 0.9;
    b.facing = -0.9;
    sound.chirp("gurgle", 7, { pitch: 1.2, volume: 0.25 });
    await this.wait(800);
    // The little one has an idea, and dark glasses
    little.hat = shades(() => little.facing ?? 0);
    little.facing = 0;
    sound.pop();
    for (const p of [first, a, b, c]) p.facing = -0.9;
    await this.wait(700);
    for (const p of crew) p.tip = 0;
    this.tweens.add({ targets: crew, tip: 0.2, duration: 150, yoyo: true, repeat: 1, ease: "Sine.inOut" });
    sound.chirp("gurgle", 2, { pitch: 1.1, volume: 0.3 });
    await this.wait(700);
  }

  /** The song comes back all at once, and the picture cuts to the beach at La Ventana, where they stay. */
  private async stay() {
    playMusic("desertNorteno", { abrupt: true });
    this.began = this.clock;
    this.tweens.killTweensOf(this.lens);
    this.clearAir();
    const coast = this.add.graphics().setDepth(1);
    const sign = drawVentana(this, coast, SHORE, NOON, false).setDepth(1.5);
    sign.setY(sign.getData("y") as number);
    this.beach = { at: this.clock, coast, sign };
    // Close on the ones in the sun, across to the ones who fish, and back for all of it
    this.lens = { x: 172, y: 990, zoom: 2.4 };
    sound.clink();
    this.chorus(1.3);
    void this.look(178, 985, 2.6, BAR * 1.5, "Linear");
    await this.bar(1.5);
    await this.look(470, 880, 2.1, BAR * 1.2);
    await this.bar(4);
    await this.look(300, 760, 1, BAR * 2);
    await this.bar(7);
  }

  /** The beach, once they have stayed. */
  private drawBeach(time: number) {
    const { back, art, veil, glow, stripes } = this;
    document.body.style.background = `#${SKY.toString(16).padStart(6, "0")}`;
    this.cameras.main.setBackgroundColor(SKY);
    drawBeachSky(back.clear(), time);
    drawBeachLife(art.clear(), time / 1000, (this.clock - this.beach!.at) / 1000);
    veil.clear();
    glow.clear();
    stripes.clear();
  }
}
