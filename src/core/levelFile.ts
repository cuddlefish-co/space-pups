import type { LevelData, SurfaceDef, Vec } from "./types.ts";
import { PART_IDS } from "./parts.ts";
import { ITEMS } from "./shop.ts";
import { BASE, PUP, WORLD, hangs } from "./rules.ts";
import { dist, restingPoint } from "./Round.ts";

/**
 * A level as it is written down: one JSON object with its properties and where
 * everything in it is. Positions are in a space 600 wide and 1100 tall with 0,0
 * at the top left. The sling, the lineup and the net below are the same in every
 * level, so they are left out. Only `name`, `helmets`, `par`, `goals` and
 * `surfaces` are needed.
 */
export interface LevelFile extends Omit<LevelData, "launcher" | "origin" | "gravity" | "sleepers" | "space"> {
  /** `y` pulls down (0.6 if missing) and `x` is a steady wind. */
  gravity?: Vec;
  /** Helpers on the way, asleep (or lost, in space) until a pup links to them. They stay with the nearest surface. */
  sleepers?: Vec[];
}

/** A group of levels with a look of its own. */
export interface WorldFile {
  id: string;
  name: string;
  /** One of the looks in `src/view/looks.ts`. */
  look: string;
  /** Level ids in the order they are played. Each is a file in the folder named after the world. */
  levels: string[];
}

export const GRAVITY: Vec = { x: 0, y: 0.6 };
/** Catches pups that drop straight back into the sling. */
const NET: SurfaceDef = { type: "home", x: BASE.LAUNCHER.x, y: WORLD.GROUND_Y + 10, width: 2 * BASE.GAP, height: 20 };

/** Whether a world with this look is out in space, where nobody sleeps and nobody goes without a helmet. */
export const inSpace = (look: string) => look === "space";

/** The level with everything the rules need filled in. */
export function readLevel({ gravity, sleepers, ...file }: LevelFile, space = false): LevelData {
  // Vines and ropes are only as wide as they look.
  const surfaces = [NET, ...file.surfaces.map((s) => (hangs(s) ? { ...s, width: 10 } : s))];
  const nearest = (at: Vec) => {
    const away = (s: SurfaceDef) => (s.type === "home" || s.type === "wall" ? Infinity : dist(restingPoint(s, at.x, at.y), at));
    return surfaces.reduce((best, s, i) => (away(s) < away(surfaces[best]!) ? i : best), 0);
  };
  return {
    ...file,
    ...(space && { space }),
    gravity: gravity ?? GRAVITY,
    launcher: BASE.LAUNCHER,
    origin: BASE.ORIGIN,
    surfaces,
    ...(sleepers && { sleepers: sleepers.map((at) => ({ ...at, surface: nearest(at) })) }),
  };
}

/**
 * Until December 22, 2026 the sling stood on a tall deck and pups were bigger, so
 * everything was higher up. Brings a level saved back then in line with the rest,
 * and leaves any other as it is. How far its pups sit above things tells which it is.
 */
export function modernise(file: LevelFile): LevelFile {
  const [before, now] = [33, PUP.RADIUS + PUP.LIFT];
  /** The nearest thing a pup sits on, standing this far off it, and which way is up from there. */
  const seat = (p: Vec, off: number) => {
    for (const s of file.surfaces) {
      const rest = s.type === "wall" || hangs(s) ? null : restingPoint(s, p.x, p.y - 1);
      if (!rest) continue;
      const up = s.type === "asteroid" ? { x: (rest.x - s.x) / dist(rest, s), y: (rest.y - s.y) / dist(rest, s) } : { x: 0, y: -1 };
      if (dist({ x: rest.x + up.x * (off - now), y: rest.y + up.y * (off - now) }, p) < 3) return up;
    }
    return null;
  };
  if (!file.goals.some((p) => seat(p, before)) || file.goals.some((p) => seat(p, now))) return file;
  const down = 145;
  const drop = <T extends Vec>(p: T): T => ({ ...p, y: p.y + down });
  const pup = (p: Vec): Vec => {
    const up = seat(p, before);
    const round = (n: number) => Math.round(n * 10) / 10;
    return up ? { x: round(p.x - up.x * (before - now)), y: round(p.y - up.y * (before - now) + down) } : drop(p);
  };
  const path = <T extends { from: Vec; to: Vec }>(p: T): T => ({ ...p, from: drop(p.from), to: drop(p.to) });
  return {
    ...file,
    goals: file.goals.map((g) => ({ ...g, ...pup(g) })),
    surfaces: file.surfaces.map(drop),
    ...(file.sleepers && { sleepers: file.sleepers.map(pup) }),
    ...(file.holes && { holes: file.holes.map(drop) }),
    ...(file.magnets && { magnets: file.magnets.map(drop) }),
    ...(file.wormholes && { wormholes: file.wormholes.map(([a, b]) => [drop(a), drop(b)] as [Vec, Vec]) }),
    ...(file.beams && { beams: file.beams.map(path) }),
    ...(file.comets && { comets: file.comets.map(path) }),
  };
}

/** The part of a file name or address made from a title. */
export const slug = (name: string) => name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50);

/** Written out with one thing per line, so it is easy to read and to compare. */
export function writeLevel(file: LevelFile): string {
  const lines = Object.entries(file)
    // An empty list says nothing, but for magnets: with those, even none, pups wear collars
    .filter(([key, v]) => v !== undefined && !(Array.isArray(v) && !v.length && key !== "magnets"))
    .map(([key, value]) => {
      const list = Array.isArray(value) && value.some((v) => v !== null && typeof v === "object");
      const text = list ? `[\n${(value as unknown[]).map((v) => `    ${inline(v)}`).join(",\n")}\n  ]` : inline(value);
      return `  "${key}": ${text}`;
    });
  return `{\n${lines.join(",\n")}\n}\n`;
}

function inline(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(inline).join(", ")}]`;
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  const inside = Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`);
  return `{ ${inside.join(", ")} }`;
}

type Check = (v: unknown) => string | null;
type Shape = Record<string, Check | [Check]>;

const number = (min = -Infinity, max = Infinity): Check => (v) =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? null
    : min === -Infinity ? "should be a number" : max === Infinity ? `should be a number from ${min} up` : `should be a number from ${min} to ${max}`;
const whole = (min: number, max: number): Check => (v) => (Number.isInteger(v) ? number(min, max)(v) : `should be a whole number from ${min} to ${max}`);
const flag: Check = (v) => (typeof v === "boolean" ? null : "should be true or false");
const text = (max: number, needed = false): Check => (v) =>
  typeof v !== "string" ? "should be text" : needed && !v.trim() ? "is empty" : v.length > max ? `should be at most ${max} letters` : null;
const oneOf = (...all: unknown[]): Check => (v) => (all.includes(v) ? null : `should be one of ${all.join(", ")}`);
const list = (item: Check, min = 0, max = 60): Check => (v) => {
  if (!Array.isArray(v)) return "should be a list";
  if (v.length < min) return min === 1 ? "needs at least one" : `needs ${min}`;
  if (v.length > max) return `has more than ${max}`;
  const i = v.findIndex((x) => item(x));
  return i < 0 ? null : `number ${i + 1} ${item(v[i])}`;
};
/** Fields wrapped in a list may be left out. */
const shape = (fields: Shape): Check => (v) => {
  if (v === null || typeof v !== "object" || Array.isArray(v)) return "should be an object in { }";
  const o = v as Record<string, unknown>;
  for (const key of Object.keys(o)) if (!Object.hasOwn(fields, key)) return `has something called "${key}", which isn't known`;
  for (const [key, field] of Object.entries(fields)) {
    const optional = Array.isArray(field);
    if (o[key] === undefined) {
      if (optional) continue;
      return `has no "${key}"`;
    }
    const wrong = (optional ? field[0] : field)(o[key]);
    if (wrong) return `has a "${key}" that ${wrong}`;
  }
  return null;
};

const across = number(-400, 1000);
const down = number(-600, 1300);
const place = { x: across, y: down };
const point = shape(place);
const ticks = number(1, 36000);

const LEVEL = shape({
  name: text(40, true),
  hint: [text(200)],
  puzzle: [flag],
  sides: [list(number(0, WORLD.WIDTH), 2, 2)],
  find: [oneOf(...ITEMS.map(({ id }) => id))],
  gravity: [shape({ x: number(-2, 2), y: number(0.05, 2) })],
  helmets: whole(1, 40),
  par: whole(1, 40),
  goals: list(shape({ ...place, part: [oneOf(...PART_IDS)], crew: [oneOf("long", "heavy", "sticky", "split", "noodle", "rocket", "baby", "blue", "red")] }), 1, 6),
  surfaces: list(shape({
    type: oneOf("platform", "asteroid", "wall", "vine", "rope"),
    ...place,
    width: [number(4, 1200)],
    height: [number(4, 1200)],
    radius: [number(10, 200)],
    sticky: [flag],
    ice: [flag],
    pull: [number(-2, 2)],
    move: [shape({ x: number(-600, 600), y: number(-1000, 1000), period: number(30, 36000), phase: [number(-1, 1)], orbit: [flag] })],
    crumble: [flag],
    bouncy: [flag],
    button: [whole(1, 9)],
    door: [whole(1, 9)],
    pad: [shape({ id: whole(1, 9), by: oneOf("blue", "red", "heavy", "sticky", "long", "split", "noodle", "baby", "weight"), need: [whole(1, 5)] })],
    slides: [list(shape({ pad: whole(1, 9), x: number(-600, 600), y: number(-1000, 1000) }), 1)],
    taken: [flag],
    rail: [shape({ color: whole(0, 1), x: number(-600, 600), y: number(-1000, 1000) })],
  })),
  holes: [list(shape({ ...place, radius: number(8, 100), pull: number(0, 2) }))],
  wormholes: [list(list(point, 2, 2))],
  beams: [list(shape({ from: point, to: point, blink: [list(ticks, 2, 2)] }))],
  comets: [list(shape({ from: point, to: point, period: ticks, travel: ticks, phase: [number(-1, 1)] }))],
  magnets: [list(shape({ ...place, color: whole(0, 1), pull: number(-2, 2) }))],
  gust: [shape({ x: number(-2, 2), calm: ticks, blow: ticks })],
  colors: [list(whole(0, 3), 1)],
  specials: [list(oneOf(null, "long", "heavy", "sticky", "split", "noodle", "rocket", "baby", "goo", "line"), 1)],
  dust: [list(point, 1, 30)],
  parcel: [point],
  sleepers: [list(point)],
  ladder: [list(point, 2, 8)],
  music: [text(40)],
  bubble: [number(60, 36000)],
});

/** What is wrong with something that should be a level, in words, or null if it is fine. */
export function levelProblem(file: unknown): string | null {
  const wrong = LEVEL(file);
  if (wrong) return `The level ${wrong}.`;
  const { par, helmets, surfaces, sleepers } = file as LevelFile;
  if (par > helmets) return "Three stars should not need more helmets than there are.";
  if (sleepers?.length && surfaces.every((s) => s.type === "wall")) return "Helpers need something to sit on.";
  const size = (s: SurfaceDef) => (s.type === "asteroid" ? "radius" : hangs(s) ? "height" : "width");
  const odd = surfaces.findIndex((s) => s[size(s)] === undefined);
  return odd < 0 ? null : `Surface number ${odd + 1} has no ${size(surfaces[odd]!)}.`;
}

export const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function worldProblem(world: unknown): string | null {
  const id: Check = (v) => (typeof v === "string" && v.length <= 60 && ID.test(v) ? null : "should be lower-case words joined by dashes");
  const wrong = shape({ id, name: text(40, true), look: text(20, true), levels: list(id, 0, 200) })(world);
  return wrong && `The world ${wrong}.`;
}
