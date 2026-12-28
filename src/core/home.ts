import { FLIGHT, PUP, WORLD, hangs, has, sidesOf } from "./rules.ts";
import { ORIGIN, type Round, dist, downLadder, restingPoint } from "./Round.ts";
import type { SurfaceDef, Vec } from "./types.ts";

/** How somebody who is linked to the ladder gets down once the level is won. */
export interface WayHome {
  id: number;
  /** Whose arm it holds on to in front, or ORIGIN for whoever goes straight to the ladder. */
  after: number;
  /** From where it is, past where those in front of it were, to the ladder and down to the ground. */
  path: Vec[];
  /** How far along that the ladder begins. */
  ladder: number;
  /** There is air between its ledge and the ladder, so it holds on to that while the others go down along its arms, and goes last itself. */
  grips: boolean;
  /** How far those who don't have to wait have gone when it sets off. */
  wait: number;
}

/** Where a pup is when it stands on the ground. */
const FLOOR_Y = WORLD.GROUND_Y - PUP.RADIUS - PUP.LIFT;
/** Closer together than this they would climb on top of each other. */
const APART = 34;
/** Half as wide as a ladder is. */
const RAIL = 8;
/** With less air than this in between, a ladder rests against a ledge. */
const AIR = 7;

/** Whether a ladder rests against this, so that a pup on it only has to step over. */
export function rests(ladder: Vec[], s: SurfaceDef): boolean {
  const [wide, high] = [(s.width ?? 2 * (s.radius ?? 5)) / 2, (s.height ?? 2 * (s.radius ?? 10)) / 2];
  const long = lengthOf(ladder);
  for (let far = 0; far <= long; far += 2) {
    const { x, y } = placeOn(ladder, far);
    if (Math.hypot(Math.max(0, Math.abs(x - s.x) - wide), Math.max(0, Math.abs(y - s.y) - high)) <= RAIL + AIR) return true;
  }
  return false;
}

/** Who has to hold on to the ladder for the others. */
export const grippers = (round: Round): number[] =>
  round.level.ladder ? round.neighbours(ORIGIN).filter((id) => id > 0 && !rests(round.level.ladder!, round.surfaces[round.pup(id).surface]!)) : [];

export const lengthOf = (path: Vec[]) => path.slice(1).reduce((sum, p, i) => sum + dist(p, path[i]!), 0);

/** The place this far along a path. Before it that is its start, and after it its end. */
export function placeOn(path: Vec[], far: number): Vec {
  let left = Math.max(0, far);
  for (const [i, b] of path.slice(1).entries()) {
    const a = path[i]!;
    const long = dist(a, b);
    if (left < long) return { x: a.x + ((b.x - a.x) * left) / long, y: a.y + ((b.y - a.y) * left) / long };
    left -= long;
  }
  return path.at(-1)!;
}

/**
 * Everybody who is linked to the ladder goes home arm in arm: the closest first, and each one takes the way of the one
 * in front of it. They all go equally fast, so an arm never has to get longer, except by a little where two ways meet
 * and one lets the other go first. Somebody who has to reach over to the ladder stays there for the others to climb along,
 * and goes after them. In the order in which they get to the ground.
 */
export function waysHome(round: Round, at: (id: number) => Vec = (id) => round.at(id)): WayHome[] {
  const { ladder, origin } = round.level;
  const gripping = new Set(grippers(round));
  const ways = round.homeward().filter(({ linked }) => linked).map(({ id, along }) => {
    const over = [id, ...along].map(at);
    const last = over.at(-1)!;
    const down = ladder ? [round.rung(last), ...downLadder(ladder, round.rung(last))] : [{ x: origin.x, y: FLOOR_Y }];
    const path = [...over, ...down].map((p) => ({ x: p.x, y: Math.min(p.y, FLOOR_Y) }));
    return { id, after: along[0] ?? ORIGIN, path, ladder: lengthOf([...over, down[0]!]), grips: gripping.has(id), wait: 0, along };
  });
  const done = new Map<number, number>([[ORIGIN, 0]]);
  // Whoever holds the ladder stays put, so those behind it don't wait for it but it does for them
  const before = (w: WayHome) => (gripping.has(w.after) ? 0 : done.get(w.after)!);
  const end = (w: WayHome) => lengthOf(w.path) + before(w);
  const may = ({ id, after }: WayHome) => !done.has(id) && (gripping.has(id) ? ways.every((w) => done.has(w.id) || !w.along.includes(id)) : gripping.has(after) || done.has(after));
  const sorted: WayHome[] = [];
  let last = -Infinity;
  while (sorted.length < ways.length) {
    const next = ways.filter(may).reduce((a, b) => (end(b) < end(a) ? b : a));
    const arrives = Math.max(end(next), last + APART);
    next.wait = arrives - lengthOf(next.path);
    done.set(next.id, next.wait);
    sorted.push(next);
    last = arrives;
  }
  return sorted;
}

/** The room for those who catch whoever has to jump down from higher up than pups can land on their feet (`FLIGHT.SOFT_FALL`): see `Catchers.ts`. */
export const CATCH = { WIDTH: 104 };

/** How a pup that isn't linked to the ladder gets down once the level is won. */
export interface Leap {
  id: number;
  /** Where it walks first, at the end of what it is on. */
  edge: Vec;
  /** Which way it goes from there: -1 left, 1 right. */
  side: number;
  /** Where it comes down. */
  x: number;
  /** How far up it jumps first: more if there is a wall to get over. */
  up: number;
  /** Too high to do that without something soft underneath. */
  high: boolean;
}

/** How high a pup jumps before it falls, and how fast it falls, in pixels per ms². */
export const JUMP = { UP: 14, GRAVITY: 0.0017 };

/** How long a jump takes in ms, `up` pixels up first and then down, and where it has got to after each part of that from 0 to 1. */
export function jump(from: Vec, to: Vec, up = JUMP.UP, gravity = JUMP.GRAVITY) {
  const start = Math.sqrt(2 * gravity * up);
  const ms = (start + Math.sqrt(start ** 2 + 2 * gravity * Math.max(0, to.y - from.y))) / gravity;
  const at = (t: number): Vec => ({ x: from.x + (to.x - from.x) * t, y: from.y - start * t * ms + (gravity * (t * ms) ** 2) / 2 });
  return { ms, at };
}

/** Where whoever is too heavy to jump lets go, once it has sagged over the edge. */
export const slumpEnd = (edge: Vec, side: number): Vec => ({ x: edge.x + side * 20, y: edge.y + 12 });
/** Half as wide as a pup is with its arms down. */
const SIDE = 9;

/** The way down for someone who can't take the ladder: off the end of what it is on, to the nearest place it can get to without hitting anything. */
export function leapOf(round: Round, id: number, from: Vec): Leap {
  const own = round.surfaces[round.pup(id).surface]!;
  const [left, right] = sidesOf(round.level);
  const half = own.type === "asteroid" ? own.radius ?? 40 : hangs(own) ? 6 : (own.width ?? 100) / 2;
  const heavy = has(round.pup(id).kind, "heavy");
  const others = round.surfaces.filter((s) => s !== own && !s.gone && !s.open && s.type !== "home");
  const inWay = (p: Vec) => others.filter((s) => {
    if (s.type === "asteroid") return dist(p, s) < (s.radius ?? 40) + PUP.RADIUS;
    return Math.abs(p.x - s.x) < (hangs(s) ? 0 : (s.width ?? 100) / 2) + SIDE && Math.abs(p.y - s.y) < (s.height ?? 20) / 2 + PUP.RADIUS;
  });
  // From further back there may be room to jump over a wall at the end
  const ways = [-1, 1].flatMap((side) => (heavy ? [6] : [6, 22, 38]).flatMap((back) => {
    const edge = hangs(own) || from.y > own.y ? from
      : own.type === "asteroid" ? restingPoint(own, own.x + side, own.y - 0.6)
      : { x: own.x + side * Math.max(0, half - back), y: from.y };
    const walk = [0.25, 0.5, 0.75].map((t) => ({ x: from.x + (edge.x - from.x) * t, y: from.y }));
    return (heavy ? [0] : [JUMP.UP, 45, 80]).flatMap((up) => Array.from({ length: 28 }, (_, i) => {
      const x = Math.max(left + CATCH.WIDTH / 2, Math.min(right - CATCH.WIDTH / 2, own.x + side * (half + 16 + i * 6)));
      const { at } = jump(heavy ? slumpEnd(edge, side) : edge, { x, y: FLOOR_Y }, up);
      const hit = new Set([...walk, ...Array.from({ length: 61 }, (_, k) => at(k / 60))].flatMap(inWay));
      // Next to a wall there may be no room on this side
      const through = (x - own.x) * side < half + PUP.RADIUS;
      // Preferably not in front of the lineup or the launcher
      const busy = x > round.level.origin.x - 20 ? 70 : Math.abs(x - round.level.launcher.x) < 80 ? 35 : 0;
      return { leap: { id, edge, side, x, up, high: WORLD.GROUND_Y - from.y > FLIGHT.SOFT_FALL }, cost: Math.abs(x - from.x) + up + back + busy + hit.size * 500 + (through ? 2000 : 0) };
    }));
  }));
  return ways.reduce((a, b) => (b.cost < a.cost ? b : a)).leap;
}
