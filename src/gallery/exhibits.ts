import { sideOf } from "../core/arms.ts";
import Phaser from "phaser";
import { readLevel } from "../core/levelFile.ts";
import { PART_IDS, PARTS } from "../core/parts.ts";
import { dist, restingPoint } from "../core/Round.ts";
import { BASE, LAUNCH, PUP, WORLD } from "../core/rules.ts";
import { type Animal, LIFE, NAMES } from "../core/dive.ts";
import { ITEMS, OUTFITS } from "../core/shop.ts";
import { Stage } from "../core/Stage.ts";
import type { Goal, PupKind, Special, SurfaceDef, Vec } from "../core/types.ts";
import { KINDS } from "../builder/things.ts";
import { CHIRPS } from "../view/chirp.ts";
import { drawHulk } from "../view/crash.ts";
import { showGoal } from "../view/GoalView.ts";
import { drop, goop } from "../view/goo.ts";
import { drawHelmet } from "../view/helmet.ts";
import { REACTIONS, type ReactionId } from "../view/reactions.ts";
import { BOXES, type BoxId, drawBox } from "../view/boxes.ts";
import { ICONS, drawSpeck } from "../view/icons.ts";
import { drawPosts, standCrew } from "../view/Launcher.ts";
import { drawLink } from "../view/link.ts";
import { LOOKS, drawBackdrop, look } from "../view/looks.ts";
import { drawGlobe, drawHeat } from "../view/reentry.ts";
import { drawBajaMap, drawEarth } from "../view/earth.ts";
import { FACES, FAMILIES, type Family } from "../view/faces.ts";
import { TRACKS, type TrackName, playMusic } from "../view/music.ts";
import { COVERS } from "../view/stranded.ts";
import { drawCat, drawPlanet } from "../view/nyan.ts";
import { drawPart } from "../view/parts.ts";
import { BODIES, type BodyId, drawBody } from "../view/bodies.ts";
import { Catchers } from "../view/Catchers.ts";
import { MOODS, type Mood, PUP_SIZE, PupView, drawHead, standOf } from "../view/PupView.ts";
import { drawWholeSaucer } from "../view/saucer.ts";
import { Scenery } from "../view/scenery.ts";
import { SLINGS } from "../view/slings.ts";
import { mechanics } from "./mechanics.ts";
import { ANIMALS } from "../view/seaLife.ts";
import { sound } from "../view/sound.ts";
import { LOGOS, LOGO_IDS, drawLogo } from "../view/logo.ts";
import { drawBigShip, drawFire, drawMoon, drawRoadster, drawWreck } from "../view/bigShip.ts";
import { COLORS, button, gooTitle, label, starShape } from "../view/theme.ts";

type G = Phaser.GameObjects.Graphics;
type Scene = Phaser.Scene;

/** Where an exhibit goes: the middle of its cell, and the floor of it. */
export interface Cell extends Vec {
  floor: number;
  width: number;
  height: number;
}

/** What an exhibit does once it is there. */
interface Running {
  /** On a tap, and again every `every` ms if that is given. */
  play?(): void;
  every?: number;
  update?(time: number): void;
}

export interface Exhibit {
  name: string;
  /** How to use it in the game or in a level file. */
  use: string;
  show(scene: Scene, cell: Cell): Running | void;
}

export interface Page {
  id: string;
  name: string;
  about: string;
  columns: number;
  exhibits(): Exhibit[];
  /** For things that need the whole screen, such as scenery. */
  whole?(scene: Scene): (time: number) => void;
}

// Pups

const ground = (x: number, floor: number, width = 120): SurfaceDef => ({ type: "platform", x, y: floor + 10, width, height: 20 });

/** A pup on the floor of a cell, big enough to see well unless told otherwise. */
function stand(scene: Scene, x: number, floor: number, { kind = { color: 0 } as PupKind, size = 1, collared = false, wearing = "none" as (typeof OUTFITS)[number]["id"] } = {}) {
  const pup = new PupView(scene, kind, size, collared, wearing);
  pup.stand(ground(x, floor));
  const tall = size * (kind.special === "baby" ? 0.74 : 1);
  pup.moveTo(x, floor - Math.max(PUP.RADIUS + PUP.LIFT, standOf(kind) * tall));
  return pup;
}

/** TypeScript complains here when there is a new kind of pup without a name. */
const SPECIALS: Record<Special, string> = {
  long: "Lanky", heavy: "Heavy", sticky: "Sticky", split: "Splitter", noodle: "Noodle", rocket: "Rocket", baby: "Baby", glide: "Parasail (item)", goo: "Goo (puzzles)", line: "Rope (puzzles)",
};

const pups = (): Exhibit[] => [
  ...COLORS.PUPS.map((_, color): Exhibit => ({
    name: `Shade ${color + 1}`, use: `new PupView(scene, { color: ${color} })\nIn a level: "colors": [${color}]`,
    show: (scene, c) => void stand(scene, c.x, c.floor, { kind: { color } }),
  })),
  ...(Object.keys(SPECIALS) as Special[]).map((special): Exhibit => ({
    name: SPECIALS[special], use: special === "glide" ? `Comes from an item: boost: "${special}"` : `In a level: "specials": [null, "${special}"]`,
    show: (scene, c) => void stand(scene, c.x, c.floor, { kind: { color: 0, special } }),
  })),
  ...COLORS.MAGNETS.map((_, color): Exhibit => ({
    name: `${color ? "Red" : "Blue"} magnet pup`, use: `In a level with "magnets": "colors": [${color}]`,
    show: (scene, c) => void stand(scene, c.x, c.floor, { kind: { color }, collared: true }),
  })),
  { name: "Helmet", use: "pup.setHelmet(true)", show: (scene, c) => stand(scene, c.x, c.floor).setHelmet(true) },
  ...OUTFITS.filter(({ id }) => id !== "none").map(({ id, name }): Exhibit => ({
    name, use: `new PupView(scene, kind, PUP_SIZE, false, "${id}")`,
    show: (scene, c) => void stand(scene, c.x, c.floor, { wearing: id }),
  })),
  { name: "Lost", use: "pup.setLost(true)\nIn a level of a space world: \"goals\"", show: (scene, c) => {
    const pup = stand(scene, c.x, c.floor);
    pup.setHelmet(true);
    pup.setLost(true);
  } },
  { name: "Asleep", use: "pup.setAsleep(true)\nIn a level: \"sleepers\"", show: (scene, c) => stand(scene, c.x, c.floor).setAsleep(true) },
  { name: "Dizzy", use: "pup.setDizzy(true)", show: (scene, c) => stand(scene, c.x, c.floor).setDizzy(true) },
  { name: "No neighbour yet", use: "pup.setLinked(false)", show: (scene, c) => stand(scene, c.x, c.floor).setLinked(false) },
  { name: "Put there by hand", use: "pup.setPlaced(true)", show: (scene, c) => stand(scene, c.x, c.floor).setPlaced(true) },
];

// Animations

/** TypeScript complains here too when there is a new mood without a name. */
const MOOD_NAMES: Record<Mood, string> = {
  wave: "Wave", hide: "Can't look", cheer: "Short cheer", party: "Cheer", dance: "Dance (peepo)", jump: "Old celebration",
};

/** A pup that does one thing, over and over. */
const acting = (name: string, use: string, every: number, act: (pup: PupView, c: Cell, scene: Scene) => void, before?: (pup: PupView) => void): Exhibit => ({
  name, use,
  show(scene, c) {
    const pup = stand(scene, c.x, c.floor);
    before?.(pup);
    return { play: () => act(pup, c, scene), every };
  },
});

/** Something a pup only does once, so there is a new pup every time. These make sounds, so they wait for a tap. */
const once = (name: string, use: string, act: (pup: PupView, c: Cell) => void): Exhibit => ({
  name, use,
  show(scene, c) {
    let pup = stand(scene, c.x, c.floor, { size: PUP_SIZE });
    return {
      play() {
        if (!pup.gone) pup.destroy();
        // Not standing on anything, as it comes in from the air.
        pup = new PupView(scene, { color: 0 }, PUP_SIZE, false, "none");
        act(pup, c);
      },
    };
  },
});

/** A pup in the air, with `move` saying what it does there. */
const airborne = (name: string, use: string, special: Special | undefined, size: number, move: (pup: PupView, t: number, c: Cell) => void): Exhibit => ({
  name, use,
  show(scene, c) {
    const pup = new PupView(scene, { color: 0, special }, size, false, "none");
    pup.setHelmet(true);
    return { update: (time) => move(pup, time / 1000, c) };
  },
});

/** A goal that gets rescued, and then a new one takes its place. */
const rescued = (name: string, use: string, goal: Partial<Goal>, bubble = false): Exhibit => ({
  name, use,
  show(scene, c) {
    const at = { x: c.x, y: c.floor - PUP.RADIUS - PUP.LIFT, ...goal };
    const fresh = () => showGoal(scene, at, [ground(c.x, c.floor)], 0, { bubble });
    let view = fresh();
    let done = false;
    return {
      every: 2600,
      play() {
        if (done) {
          view.destroy();
          view = fresh();
        } else view.rescue();
        done = !done;
      },
    };
  },
});

const animations = (): Exhibit[] => [
  // How pups take something badly: see reactions.ts for what each one is for
  ...(Object.keys(REACTIONS) as ReactionId[]).map((id) => acting(`Reaction: ${REACTIONS[id].name}`, `REACTIONS.${id}.start(pup, { delay, stay })\n${REACTIONS[id].when}`, 2800, (pup) => REACTIONS[id].start(pup))),
  ...(Object.keys(MOODS) as Mood[]).map((mood) => acting(MOOD_NAMES[mood], `pup.feel("${mood}")`, MOODS[mood].duration + 900, (pup) => pup.feel(mood))),
  {
    name: "Catch", use: "new Catchers(scene, crew)\ncrew.goTo(x, ready)\ncrew.catch(pup, off)\ncrew.disband(done)\nFor whoever has to jump down from high up once a level is won",
    show(scene, c) {
      const crew = new Catchers(scene, [-45, -28, 28, 45].map((dx) => stand(scene, c.x + dx, c.floor, { size: PUP_SIZE })), c.floor);
      const pup = stand(scene, c.x, c.floor - 40, { size: PUP_SIZE, kind: { color: 0, special: "heavy" } });
      let ready = false;
      crew.goTo(c.x, () => (ready = true));
      return { every: 2600, play: () => {
        if (!ready) return;
        pup.moveTo(c.x, c.floor - 85);
        pup.jumpTo(crew.top, { slump: false, up: 6 }, () => crew.catch(pup, () => {}));
      } };
    },
  },
  acting("Old line cheer", "pup.bounce()", 2200, (pup) => pup.bounce()),
  {
    name: "High five", use: "left.highFive(1, gap, 0)\nright.highFive(-1, gap, 0)",
    show(scene, c) {
      const gap = 50;
      const [left, right] = [-1, 1].map((s) => stand(scene, c.x + (s * gap) / 2, c.floor)) as [PupView, PupView];
      return { every: 1700, play: () => { left.highFive(1, gap, 0); right.highFive(-1, gap, 0); } };
    },
  },
  {
    name: "Link", use: "drawLink(g, a, b, { meet: 0.5, age, time, beat })",
    show(scene, c) {
      const g = scene.add.graphics().setDepth(5);
      const [a, b] = [-1, 1].map((s) => stand(scene, c.x + s * 26, c.floor - (s > 0 ? 30 : 0), { size: PUP_SIZE })) as [PupView, PupView];
      scene.add.graphics().fillStyle(COLORS.PLATFORM_TOP).fillRect(c.x + 10, c.floor - 30, 32, 3);
      [a, b].forEach((pup, i) => pup.hold(1, i));
      const end = (v: PupView) => ({ at: { x: v.x, y: v.y }, under: v.under, girth: v.girth, color: v.color, thick: 3.4 });
      let from = scene.time.now;
      return { every: 3400, play: () => (from = scene.time.now), update: (time) => drawLink(g.clear(), end(a), end(b), { meet: 0.5, age: scene.time.now - from, time, beat: 0 }) };
    },
  },
  {
    name: "Both links on one side", use: "pup.hold(2, 0, sideOf(pup, others))",
    show(scene, c) {
      const g = scene.add.graphics().setDepth(5);
      const [pup, low, high] = [stand(scene, c.x - 24, c.floor, { size: PUP_SIZE }), stand(scene, c.x + 24, c.floor, { size: PUP_SIZE }), stand(scene, c.x + 18, c.floor - 46, { size: PUP_SIZE })];
      scene.add.graphics().fillStyle(COLORS.PLATFORM_TOP).fillRect(c.x + 2, c.floor - 46, 32, 3);
      const others = [low, high];
      for (const other of others) other.hold(1, 1);
      const end = (v: PupView) => ({ at: { x: v.x, y: v.y }, under: v.under, girth: v.girth, color: v.color, thick: 3.4 });
      let from = scene.time.now;
      return {
        every: 3400,
        play: () => (from = scene.time.now),
        update(time) {
          const age = scene.time.now - from;
          g.clear();
          others.forEach((other, i) => drawLink(g, end(pup), end(other), { meet: 0.5, age: age - i * 700, time, beat: i * 900 }));
          pup.hold(age > 700 ? 2 : 1, 0, age > 700 ? sideOf(pup, others, pup.side) : 0);
        },
      };
    },
  },
  {
    name: "Cheer while linked", use: "pup.hold(2, 1)\npup.feel(\"party\")",
    show(scene, c) {
      const g = scene.add.graphics().setDepth(5);
      const pups = [-1, 0, 1].map((s) => stand(scene, c.x + s * 42, c.floor, { size: PUP_SIZE }));
      pups.forEach((pup, i) => pup.hold(i === 1 ? 2 : 1, i ? 1 : 0));
      const end = (v: PupView) => ({ at: { x: v.x, y: v.y }, under: v.under, girth: v.girth, color: v.color, thick: 3.4 });
      return {
        every: 3400,
        play: () => pups.forEach((pup, i) => pup.feel("party", i * 90)),
        update: (time) => {
          g.clear();
          for (const i of [0, 1]) drawLink(g, end(pups[i]!), end(pups[i + 1]!), { meet: 0.5, age: 1e5, time, beat: i * 900 });
        },
      };
    },
  },
  acting("Walk", "pup.walkTo(to, surface)", 1400, (pup, c) => void pup.walkTo({ x: pup.x > c.x ? c.x - 38 : c.x + 38, y: pup.y }, ground(c.x, c.floor))),
  {
    name: "Climb", use: "pup.stand(vine)\npup.walkTo(to, vine)",
    show(scene, c) {
      const vine: SurfaceDef = { type: "vine", x: c.x, y: c.floor - 55, width: 10, height: 120 };
      scene.add.graphics().lineStyle(4, 0x4c8a3a).lineBetween(c.x, c.floor - 112, c.x, c.floor + 2);
      const pup = new PupView(scene, { color: 0 }, 1, false, "none");
      pup.stand(vine);
      pup.moveTo(c.x, c.floor - 30);
      return { every: 1100, play: () => void pup.walkTo({ x: c.x, y: pup.y > c.floor - 50 ? c.floor - 76 : c.floor - 30 }, vine) };
    },
  },
  {
    name: "Hop", use: "pup.hopTo(to, done)",
    show(scene, c) {
      const pup = stand(scene, c.x - 28, c.floor, { size: PUP_SIZE });
      return {
        every: 1100,
        play() {
          const to = { x: pup.x > c.x ? c.x - 28 : c.x + 28, y: c.floor - PUP.RADIUS - PUP.LIFT };
          pup.hopTo(to, () => { pup.stand(ground(c.x, c.floor)); pup.moveTo(to.x, to.y); });
        },
      };
    },
  },
  acting("Land", "pup.standOn(surface)", 1300, (pup, c) => pup.standOn(ground(c.x, c.floor))),
  acting("Head in the sand", "pup.plant(at)\npup.unplant()", 100000, () => {}, (pup) => pup.plant({ x: pup.x, y: pup.y + 21 })),
  acting("Stuck in goo", "pup.struggle()", 1300, (pup) => pup.struggle()),
  acting("Wake up", "pup.setAsleep(false)", 1900, (pup) => pup.setAsleep(!pup.waiting), (pup) => pup.setAsleep(true)),
  {
    name: "Feel better", use: "pup.comeTo()",
    show(scene, c) {
      const pup = stand(scene, c.x, c.floor);
      let dizzy = true;
      pup.setDizzy(true);
      return { every: 2000, play: () => { dizzy = !dizzy; if (dizzy) pup.setDizzy(true); else pup.comeTo(); } };
    },
  },
  airborne("Fly", "pup.fly(velocity)", undefined, 1, (pup, t, c) => {
    const v = { x: Math.cos(t * 1.6) * 8, y: Math.sin(t * 1.6) * 8 };
    pup.fly(v);
    pup.moveTo(c.x + Math.sin(t * 1.6) * 24, c.y - 4 - Math.cos(t * 1.6) * 20);
  }),
  airborne("Rocket jets", "pup.burn(true)", "rocket", 1, (pup, t, c) => {
    pup.fly({ x: 2, y: -9 });
    pup.moveTo(c.x + Math.sin(t * 20) * 0.8, c.y - 14);
    pup.burn(t % 2.4 < 1.7);
  }),
  airborne("Parasail", "pup.glide(true, steer)", "glide", 0.8, (pup, t, c) => {
    const steer = Math.sin(t * 1.5);
    pup.fly({ x: steer * 3, y: 2 });
    pup.glide(true, steer);
    pup.moveTo(c.x + steer * 24, c.y + 18);
  }),
  rescued("Rescue", "goal.rescue()", {}),
  rescued("Part found", 'In a level: "goals": [{ "x": 300, "y": 600, "part": "engine" }]', { part: "engine" }),
  rescued("Bubble pops", 'In a level: "bubble": 1800', {}, true),
  once("Black hole", "pup.whirl(hole, home)", (pup, c) => pup.whirl({ x: c.x, y: c.y - 14 }, { x: c.x, y: c.floor - PUP.RADIUS - PUP.LIFT })),
  {
    name: "Dizzy walk", use: "pup.setDizzy(true)\npup.tumble(to) does all of it",
    show(scene, c) {
      const pup = stand(scene, c.x, c.floor);
      pup.setDizzy(true);
      let side = 1;
      return { every: 3200, play: () => { pup.stagger(c.x + side * 30); side = -side; } };
    },
  },
  // These fall to the ground of the game, so they stay in the bottom row.
  once("Fall and land on its feet", "pup.touchDown(done)\nlineup.comeBack(pup, done) also walks it back", (pup, c) => {
    pup.moveTo(c.x, c.y - 40);
    pup.touchDown(() => pup.chirp());
  }),
  once("Fall and get dizzy", "pup.tumble(to)", (pup, c) => {
    pup.moveTo(c.x - 45, c.y - 40);
    pup.tumble({ x: c.x + 35, y: WORLD.GROUND_Y - PUP.RADIUS - PUP.LIFT });
  }),
];

// What levels are made of

/** What the pieces on show ask for, by the list in a level it goes in. A scene draws all of it together, as levels do. */
let placed: Record<string, unknown[]> = {};
let bump: (at: Vec) => void = () => {};

/** The same thing the builder would add, made to fit its cell. */
function fitted(item: unknown, c: Cell): unknown {
  const half = c.width / 2 - 26;
  if (Array.isArray(item)) return [{ x: c.x - half * 0.6, y: c.y }, { x: c.x + half * 0.6, y: c.y - 8 }];
  const s = { ...(item as SurfaceDef & { from?: Vec; to?: Vec; pull?: number }) };
  if (s.from) return { ...s, from: { x: c.x - half, y: c.y + 14 }, to: { x: c.x + half, y: c.y - 20 } };
  const tall = s.type === "vine" || s.type === "rope" || (s.type === "wall" && (s.height ?? 0) > (s.width ?? 0));
  return {
    ...s, x: c.x, y: c.y - 6,
    ...(s.width && { width: Math.min(s.width, half * 2) }),
    ...(tall && { height: 84 }),
    ...(s.radius && { radius: Math.min(s.radius, 30) }),
    ...(s.move && { move: { ...s.move, x: 24 } }),
  };
}

const pieces = (): Exhibit[] => KINDS.map((kind): Exhibit => {
  const plain = kind.make({ x: 300, y: 600 });
  return {
    name: kind.name, use: `In a level: "${kind.list}": [\n  ${JSON.stringify(plain)}\n]`,
    show(scene, c) {
      const item = fitted(plain, c);
      if (kind.list === "goals") return void showGoal(scene, item as Goal, [ground(c.x, c.y + 19)], 0);
      if (kind.list === "sleepers") {
        const pup = new PupView(scene, { color: 0 }, PUP_SIZE, false, "none");
        pup.stand(ground(c.x, c.y + 19));
        pup.moveTo(c.x, c.y - 6);
        return pup.setAsleep(true);
      }
      (placed[kind.list] ??= []).push(item);
      return { play: () => bump(c) };
    },
  };
});

/** Draws and runs what the pieces above asked for. */
export function runPieces(scene: Scene): ((time: number) => void) | null {
  const items = placed;
  placed = {};
  if (!Object.keys(items).length) return null;
  const level = readLevel({ name: "gallery", helmets: 1, par: 1, goals: [], surfaces: [], ...items });
  const stage = new Stage(level);
  const scenery = new Scenery(scene, stage);
  bump = (at) => {
    const i = stage.surfaces.findIndex((s) => s.type !== "home" && dist(s, at) < 40);
    if (i < 0) return;
    scenery.bump(i, restingPoint(stage.surfaces[i]!, at.x, at.y - 30));
  };
  return (time) => {
    stage.tick();
    scenery.update(time);
  };
}

// Pictures

const picture = (name: string, use: string, draw: (g: G, time: number) => void, { x = 0, y = 0, scale = 1, moving = false } = {}): Exhibit => ({
  name, use,
  show(scene, c) {
    const g = scene.add.graphics({ x: c.x + x * scale, y: c.y - 8 + y * scale }).setScale(scale).setDepth(5);
    draw(g, 0);
    if (moving) return { update: (time) => draw(g.clear(), time) };
  },
});

const ship = (): Exhibit[] => [
  picture("Flying saucer", "drawWholeSaucer(g, time)", (g, time) => drawWholeSaucer(g, time), { scale: 0.8, moving: true }),
  picture("Interstellar ship", "drawBigShip(g, time, { faces, shock, cover, alarm, bent, hatch, escape, legs })", (g, time) => drawBigShip(g, time), { scale: 0.17, moving: true }),
  picture("Interstellar ship, hit", "drawBigShip(g, time, { alarm: true, bent: true, shock: true, hatch: 1, legs: 1 })", (g, time) => drawBigShip(g, time, { alarm: true, bent: true, shock: true, hatch: 1, legs: 1 }), { scale: 0.17, moving: true }),
  picture("Earth", "drawEarth(g)", drawEarth, { scale: 1.8 }),
  picture("Earth over Baja", "drawGlobe(g, x, y, r)", (g) => drawGlobe(g, 0, 0, 38)),
  picture("Burning up", "drawHeat(g, time, way, heat)", (g, time) => drawHeat(g, time, Math.PI / 2, 1), { y: 60, scale: 0.24, moving: true }),
  picture("Map of Baja", "drawBajaMap(g, corners, since)", (g, time) => drawBajaMap(g, [{ x: -31, y: -45 }, { x: 31, y: -45 }, { x: 31, y: 45 }, { x: -31, y: 45 }], time), { moving: true }),
  picture("Roadster", "drawRoadster(g)", drawRoadster, { scale: 0.9 }),
  picture("Wrecked roadster", "drawWreck(g)", drawWreck, { scale: 0.9 }),
  picture("Fire", "drawFire(g, time, width, seed)", (g, time) => drawFire(g, time, 90), { y: 40, moving: true }),
  picture("Moon", "drawMoon(g)", drawMoon, { scale: 0.055 }),
  picture("Crashed saucer", "drawHulk(g, () => false)", (g) => drawHulk(g, () => false), { scale: 0.8 }),
  picture("Mended saucer", "drawHulk(g, () => true)", (g) => drawHulk(g, () => true), { scale: 0.7 }),
  // These two are drawn at their own place in the sky.
  ...Object.entries(COVERS).map(([id, draw]) => picture(`Cover: ${id}`, `COVERS.${id}(g)`, draw, { x: -146, y: -75, scale: 0.5 })),
  picture("Ringed planet", "drawPlanet(g)", drawPlanet, { x: -150, y: -905, scale: 0.55 }),
  picture("Toast cat", "drawCat(g, time, right)", (g, time) => drawCat(g, time, 120), { x: -60, y: -710, scale: 0.65, moving: true }),
  ...PART_IDS.map((id) => picture(PARTS[id].name, `drawPart(g, "${id}")\nIn a level: "goals": [{ "x": 300, "y": 600, "part": "${id}" }]`, (g) => drawPart(g, id), { scale: 1.4 })),
];

const extras = (): Exhibit[] => [
  ...(Object.keys(BOXES) as BoxId[]).map((id) => picture(BOXES[id].name, `drawBox(g, "${id}")\nFor a zone: box: "${id}" in its look (src/view/looks.ts)`, (g) => drawBox(g, id), { scale: 1.5 })),
  ...ITEMS.map(({ id, name }) => picture(name, `ICONS.${id}(g)`, (g) => ICONS[id](g), { scale: 1.6 })),
  picture("Star", "starShape(g, x, y, r)", (g) => starShape(g.fillStyle(COLORS.STAR), 0, 0, 30)),
  picture("Stardust", "drawSpeck(g, x, y, r)", (g) => drawSpeck(g, 0, 0, 26)),
  picture("Empty helmet", "drawHelmet(g, x, y, r, true)", (g) => drawHelmet(g, 0, 0, 32, true)),
  picture("Goo edge", "goop(g, { x, y, length, color, longest, seed })", (g, time) => goop(g, { x: -70, y: -20, length: 140, color: COLORS.SLIME, longest: 40, seed: 5, time }), { moving: true }),
  picture("Slime drop", "drop(g, x, y, r, color)", (g) => drop(g, 0, 0, 12, COLORS.SLIME)),
  { name: "Button", use: "button(scene, x, y, w, h, text, onClick)", show: (scene, c) => void button(scene, c.x, c.y - 8, 130, 48, "Button", () => {}).setDepth(5) },
  { name: "Main button", use: "button(scene, x, y, w, h, text, onClick, true)", show: (scene, c) => void button(scene, c.x, c.y - 8, 130, 48, "Button", () => {}, true).setDepth(5) },
  ...LOGO_IDS.map((id): Exhibit => ({
    name: LOGOS[id].name, use: `drawLogo(scene, x, y, width, { id: "${id}" })`, show: (scene, c) => void drawLogo(scene, c.x, c.y - 8, 130, { id }).setDepth(5),
  })),
  { name: "Goo lettering", use: "gooTitle(scene, x, y, text, size)", show: (scene, c) => void gooTitle(scene, c.x, c.y - 8, "GOO", 54).setDepth(5) },
  { name: "Lettering", use: "label(scene, x, y, text, size)", show: (scene, c) => void label(scene, c.x, c.y - 8, "Spooky", 34).setDepth(5) },
];

// Sound

/** A round play button that swells when it is tapped. */
const heard = (name: string, use: string, play: () => void, lit?: () => boolean): Exhibit => ({
  name, use,
  show(scene, c) {
    const g = scene.add.graphics({ x: c.x, y: c.y - 10 }).setDepth(5);
    const paint = (on: boolean) => g.clear().fillStyle(on ? COLORS.SLIME : COLORS.ACCENT).fillCircle(0, 0, 21).fillStyle(0x24140c).fillTriangle(-6, -10, -6, 10, 12, 0);
    paint(false);
    return {
      play() {
        play();
        scene.tweens.killTweensOf(g);
        scene.tweens.add({ targets: g, scale: { from: 1.3, to: 1 }, duration: 300 });
      },
      ...(lit && { update: () => paint(lit()) }),
    };
  },
});

/** "highFive" is shown as "High five". */
const spaced = (key: string) => key.replace(/([A-Z])/g, " $1").toLowerCase().replace(/^./, (c) => c.toUpperCase());

/** What to call sounds with that need to know more. The rest are played as they are. */
const WITH: Record<string, number[]> = { sling: [0.7], stretch: [0.5], link: [3], hum: [110, 330, 1.2], dust: [2] };

const sounds = (): Exhibit[] => [
  ...CHIRPS.flatMap((name) => [
    heard(spaced(name), `sound.chirp("${name}", voice)\nEach pup has a voice of its own, so every tap differs.`, () => sound.chirp(name, Math.floor(Math.random() * 1000))),
  ]),
  ...Object.entries(Object.getOwnPropertyDescriptors(sound))
    .filter(([key, { value }]) => typeof value === "function" && key !== "chirp" && key !== "toggle")
    .map(([key, { value }]) => {
      const args = WITH[key] ?? [];
      return heard(spaced(key), `sound.${key}(${args.join(", ")})`, () => void (value as (...n: number[]) => void)(...args));
    }),
];

let track: TrackName | null = null;
export const forgetTrack = () => (track = null);

const music = (): Exhibit[] => (Object.keys(TRACKS) as TrackName[]).map((name) => {
  const where = Object.values(LOOKS).flatMap((l) => [...(l.theme === name ? [`${l.name}, world page`] : []), ...(l.music === name ? [`${l.name}, levels`] : [])]);
  return heard(spaced(name), `playMusic("${name}")\nIn a level: "music": "${name}"\n${where.length ? `Used in: ${where.join("; ")}` : "Not the usual music of any world"}`, () => {
    track = name;
    playMusic(name);
  }, () => track === name && !sound.muted);
});

// Whole screens

/** The launcher being pulled, aimed and let go, over and over, with the crew at work. */
function launcher(scene: Scene) {
  drawBackdrop(scene, { level: true });
  const stage = new Stage(readLevel({ name: "gallery", helmets: 1, par: 1, goals: [], surfaces: [], gust: { x: 0.3, calm: 240, blow: 240 } }));
  const scenery = new Scenery(scene, stage);
  const rest = BASE.LAUNCHER;
  drawPosts(scene, rest);
  const [back, front] = [scene.add.graphics().setDepth(5.9), scene.add.graphics().setDepth(6.1)];
  const crew = standCrew(scene);
  const pup = new PupView(scene, { color: 0 }, PUP_SIZE, false, "none");
  pup.setHelmet(true);
  const FAR = 27;
  return (time: number) => {
    stage.tick();
    scenery.update(time);
    // Two seconds of pulling, then the pup is away and the sling swings empty.
    const turn = Math.floor(time / 4000);
    const t = (time % 4000) / 1000;
    const angle = LAUNCH.DEFAULT_ANGLE + [0, 0.5, -0.5][turn % 3]!;
    const loaded = t < 2.2;
    const since = loaded ? 9 : t - 2.2;
    const effort = loaded ? Math.min(1, t / 1.8) : Math.max(0, 1 - since * 2.2) ** 2;
    const out = loaded ? effort : Math.exp(-since * 6) * Math.cos(since * 38);
    const slack = loaded ? 0 : 10;
    const at = { x: rest.x - Math.cos(angle) * FAR * out, y: rest.y + slack - Math.sin(angle) * FAR * out };
    if (loaded) {
      pup.settle();
      pup.look(angle);
      pup.moveTo(at.x, at.y);
    } else {
      pup.fly({ x: Math.cos(angle) * 9, y: Math.sin(angle) * 9 });
      pup.moveTo(rest.x + Math.cos(angle) * since * 1100, rest.y + Math.sin(angle) * since * 1100);
    }
    SLINGS[look().sling].draw(back.clear(), front.clear(), { at, rest, angle, effort, hauled: effort * FAR, since, loaded, time, crew });
  };
}

/** How large each animal shows here. TypeScript complains here when there is a new one. */
const SEA: Record<Animal, [scale: number, x?: number, y?: number]> = {
  sardine: [0.26], turtle: [0.9], seal: [0.65, 45], manta: [0.75], swordfish: [0.65], squid: [0.7], lanternfish: [0.75, 0, -25],
  whale: [0.12, 239], siphonophore: [0.35, 180], gulper: [0.45, 110], atolla: [0.7, 0, -50], dumbo: [1], tripod: [0.7, 0, 36], seaPig: [1.3, 0, 20], shrimp: [1.6, -15],
  comb: [0.65, 0, -40], crossota: [1, 0, -15], jelly: [0.9, 0, -20], snailfish: [0.95, 18], amphipod: [2.6],
};
const seaLife = (): Exhibit[] => (Object.keys(SEA) as Animal[]).map((id) => {
  const [scale, x = 0, y = 0] = SEA[id];
  const [from, to] = LIFE[id];
  return picture(`${NAMES[id]}, ${from} to ${to} m`, `ANIMALS.${id}(g, seconds)\nLives ${from} to ${to} m down (src/core/dive.ts)`, (g, time) => ANIMALS[id](g, time / 1000), { x, y, scale, moving: true });
});

/** Every face, a family at a time. */
const faces = (): Exhibit[] => (Object.keys(FAMILIES) as Family[]).flatMap((family) => FACES.filter((f) => f.family === family).map(({ name, means, seen, use, draw }) =>
  picture(name, `${FAMILIES[family]}: ${means}\n${seen}\n${use}`, (g, time) => draw(g, time / 1000), { scale: 1.6, moving: true })));

/** Every shape, standing and with nothing under it. */
const IN_GAME: Partial<Record<BodyId, string>> = { wader: "Regular, magnet, baby and item pups", twin: "Splitter", skirt: "Lanky", slouch: "Heavy", meltdown: "Sticky", noodle: "Noodle" };
const bodies = (): Exhibit[] => (Object.keys(BODIES) as BodyId[]).map((id) => {
  const { name, stand, wide = 1 } = BODIES[id];
  return picture(name, `${IN_GAME[id] ?? "Not in the game yet"}\nbodyOf(kind) in src/view/bodies.ts picks "${id}"`, (g) => {
    g.fillStyle(0x9a9acb).fillRoundedRect(-52, 36, 104, 4, 2);
    const middle = { x: 0, y: 36 - stand };
    drawBody(g, id, { busy: { held: 0, left: 0, face: 0, up: 0, sway: 0, side: 0, front: false, out: 0 }, middle, size: 1, dx: 0, dy: 1, ground: stand, skin: COLORS.GLORP, tips: COLORS.PUPS[0]!, rim: COLORS.GLORP_DARK, light: COLORS.GLORP_LIGHT });
    g.save().translateCanvas(middle.x, middle.y);
    for (const x of id === "twin" ? [-7.6, 7.6] : [0]) {
      g.save().translateCanvas(x, id === "twin" ? 1.6 : 0).scaleCanvas(id === "twin" ? 0.55 : 0.78 * wide, id === "twin" ? 0.55 : 0.78);
      drawHead(g, null, false, "open", 0, COLORS.GLORP, { deep: id === "noodle" });
      g.restore();
    }
    g.restore();
  }, { scale: 1.5 });
});

const none = () => [];

export const PAGES: Page[] = [
  { id: "pups", name: "Pups", about: "Every kind of pup, and what they can wear.", columns: 4, exhibits: pups },
  { id: "bodies", name: "Bodies", about: "Every shape a pup can have. The last four are not in the game yet.", columns: 3, exhibits: bodies },
  { id: "faces", name: "Faces", about: "Every face a pup can make, with what it means and where it is seen.", columns: 4, exhibits: faces },
  { id: "animations", name: "Animations", about: "These repeat by themselves. The last two make sounds, so tap them.", columns: 4, exhibits: animations },
  { id: "pieces", name: "Level pieces", about: "Everything the level builder can add. Tap springy ones and vines to shake them. The big circles are how far heavy rocks, black holes and magnets pull.", columns: 3, exhibits: pieces },
  { id: "puzzles", name: "Puzzles", about: "Everything the puzzles are made of, played by the real rules. These repeat by themselves; tap one to start it over.", columns: 3, exhibits: mechanics },
  { id: "scenery", name: "Scenery", about: "The world's page in the game. Pick another look to see the rest.", columns: 1, exhibits: none, whole: (scene) => { drawBackdrop(scene); return () => {}; } },
  { id: "launchers", name: "Launchers", about: "Each look has its own. This is also the sky behind its levels, with gusts of wind.", columns: 1, exhibits: none, whole: launcher },
  { id: "ship", name: "Ship and sky", about: "The saucer, its parts, and what drifts about in space.", columns: 3, exhibits: ship },
  { id: "sea", name: "Sea life", about: "What lives in the sea, from the surface down to the trenches, and how deep.", columns: 4, exhibits: seaLife },
  { id: "extras", name: "Items and signs", about: "Pictures of the items, and what the pages are made of.", columns: 3, exhibits: extras },
  { id: "sounds", name: "Sounds", about: "Tap one to hear it.", columns: 4, exhibits: sounds },
  { id: "music", name: "Music", about: "Tap one to play it.", columns: 3, exhibits: music },
];
