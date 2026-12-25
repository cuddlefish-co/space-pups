import type { Stage } from "./Stage.ts";
import type { Vec } from "./types.ts";

/** One end of a tentacle: the middle of a body, which the rules measure from, and where on it the tentacle comes out. */
export interface Shoulder {
  at: Vec;
  under: Vec;
}

/** Half as thick as a tentacle is drawn. */
const THICK = 1.5;
/** How far from a wall a tentacle straightens out to go through the opening. */
const NEAR = 7;

const between = (a: Vec, b: Vec, t: number): Vec => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** Whether none of a tentacle is in a wall. */
export const clearsWalls = (stage: Stage, path: Vec[], slack = THICK): boolean => path.slice(1).every((b, i) => !stage.walled(path[i]!, b, slack));

/** Rounds the corners, but keeps both ends. */
const rounded = (path: Vec[]): Vec[] => [path[0]!, ...path.slice(1).flatMap((b, i) => [between(path[i]!, b, 0.25), between(path[i]!, b, 0.75)]), path.at(-1)!];

/**
 * How a tentacle gets from one pup to another. The way it would like to hang does if no wall is there. Otherwise it
 * goes to the opening, straight through it and on. Null if there is no way through.
 */
export function armPath(stage: Stage, a: Shoulder, b: Shoulder, hanging: Vec[], aside = 0): Vec[] | null {
  if (clearsWalls(stage, hanging)) return hanging;
  const long = Math.max(1, Math.hypot(b.at.x - a.at.x, b.at.y - a.at.y));
  const off = { x: (-(b.at.y - a.at.y) / long) * aside, y: ((b.at.x - a.at.x) / long) * aside };
  const [from, to] = [a.at, b.at].map(({ x, y }) => ({ x: x + off.x, y: y + off.y })) as [Vec, Vec];
  // Every stretch of the line that is close to a wall
  const steps = Math.ceil(long / 2);
  const close = Array.from({ length: steps }, (_, i) => stage.walled(between(from, to, i / steps), between(from, to, (i + 1) / steps), NEAR));
  const mouths = close.flatMap((is, i) => [...(is && !close[i - 1] ? [i / steps] : []), ...(is && !close[i + 1] ? [(i + 1) / steps] : [])]).map((t) => between(from, to, t));
  const through = [a.under, ...mouths, b.under];
  const straight = [from, to];
  return [rounded(rounded(through)), rounded(through), through, [a.at, ...mouths, b.at], straight, [a.at, b.at]].find((path) => clearsWalls(stage, path)) ?? null;
}

/** The part of a path from its start up to this share of its length. */
export function partOf(path: Vec[], share: number): Vec[] {
  const lengths = path.slice(1).map((b, i) => Math.hypot(b.x - path[i]!.x, b.y - path[i]!.y));
  let left = lengths.reduce((sum, n) => sum + n, 0) * share;
  const part = [path[0]!];
  for (const [i, n] of lengths.entries()) {
    if (left <= n) return [...part, between(path[i]!, path[i + 1]!, n ? left / n : 0)];
    part.push(path[i + 1]!);
    left -= n;
  }
  return part;
}

/**
 * Which side a pup turns to: the one that all its tentacles go to, if it holds on to at least two others and they
 * are on the same side. -1 is left, 1 right, and 0 straight ahead. It doesn't turn back `now` for one step.
 */
export function sideOf(at: Vec, others: Vec[], now = 0): number {
  if (others.length < 2) return 0;
  const side = Math.sign(others[0]!.x - at.x);
  return others.every(({ x }) => (x - at.x) * side > (side === now ? 2 : 5)) ? side : 0;
}
