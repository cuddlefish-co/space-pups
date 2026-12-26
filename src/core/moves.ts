import type { Surface, Vec } from "./types.ts";
import { PUP, hangs, has } from "./rules.ts";
import { type PupNode, type Round, SPACING, dist, isGoal, restingPoint } from "./Round.ts";

/**
 * Puzzles: how a pup that has landed gets to another surface.
 *
 * hop:   on to something right next to it
 * drop:  over the edge and on to something close underneath
 * hang:  over the edge, and there it stays, in the arms of a friend who comes to the edge with it
 * fall:  from hanging, when the player says so
 * back:  from hanging, up to where it was
 * climb: up a rope and on to what it hangs from
 * boost: up from the heads of other pups on the same surface, unless it is heavy
 * pull:  up to a friend it is linked to, unless it is heavy or the friend is a baby
 * cross: along the arms of a friend it is linked to
 *
 * Only pups that were launched get about like this. Helpers keep to their own perch, but they can hold and pull. Pups squeeze through gaps that are too narrow to be launched through.
 */
export type MoveKind = "hop" | "drop" | "hang" | "fall" | "back" | "climb" | "boost" | "pull" | "cross";

export interface Move {
  kind: MoveKind;
  /** Where it ends up. While it hangs, that is still the one it went over the edge of. */
  surface: number;
  at: Vec;
  /** The way there, from where it is now. */
  path: Vec[];
  /** Who stands underneath and lifts. */
  friends: number[];
  /** Who holds on to it from above, and where they go to do that. */
  friend?: { id: number; at: Vec };
  /** What is underneath, if it can't simply drop on to it. */
  below?: number;
  /** Why it can't be done, in words for the player. */
  problem?: string;
}

export const MOVES = {
  /** How many times all the distances up and down below a noodle can manage. */
  NOODLE: 2,
  /** How far away something next to a pup can be, and how much higher or lower. */
  HOP: 46,
  HOP_UP: 20,
  /** How far down a pup can drop by itself, and in all when a friend has let it down first. */
  DROP: 80,
  LOWERED: 170,
  /** How far below the edge it hangs, and how far out from it, if there is room. */
  HANG: 44,
  OUT: 16,
  /** How much higher each friend underneath gets it, and how many can help. */
  BOOST: 72,
  FRIENDS: 2,
  /** How far past the edge of what it stands on a pup can lean. */
  LEAN: 34,
  /** Half the width of a gap it can squeeze through, or a little less. */
  SQUEEZE: 7,
  /** How close the pointer has to be to where a pup would sit. */
  NEAR: 52,
  /** How far past the edge the pointer has to be to take a pup over it. */
  PAST: 20,
  /** How long a pup that is held somewhere it can go takes to make up its mind, in ms. */
  DECIDE: 600,
  /** How long getting there takes, in ms for each pixel: falling by itself, climbing along something, and every other way. */
  FALL_PACE: 7,
  CLIMB_PACE: 15,
  PACE: 12,
};

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const half = (s: Surface) => (s.width ?? 100) / 2;
/** How high a pup on top of something sits. */
const levelOf = (s: Surface) => s.y - (s.height ?? 20) / 2 - PUP.RADIUS - PUP.LIFT;
/** Something a pup can climb on to. */
const holds = (s: Surface) => (s.type === "platform" || hangs(s)) && !s.bouncy && !s.gone;
const isBaby = (p: PupNode) => has(p.kind, "baby");
const isHeavy = (p: PupNode) => has(p.kind, "heavy");
/** Noodles go this many times as far down and up as anybody else. */
const stretch = (p: PupNode) => (has(p.kind, "noodle") ? MOVES.NOODLE : 1);

/** The numbers in any of the ranges, from the closest to `x` to the furthest. */
function closest(x: number, ranges: Array<[number, number]>): number[] {
  const all = ranges.flatMap(([lo, hi]) => (lo > hi ? [] : [clamp(x, lo, hi), hi, ...Array.from({ length: Math.ceil((hi - lo) / 2) }, (_, i) => lo + i * 2)]));
  return all.sort((a, b) => Math.abs(a - x) - Math.abs(b - x));
}

/** Whether a pup fits along every part of a way. */
const clear = (round: Round, path: Vec[]) => path.slice(1).every((b, i) => !round.stage.walled(path[i]!, b, MOVES.SQUEEZE));

/** Everybody else standing on a surface. */
const others = (round: Round, surface: number, ...not: number[]) => round.pups.filter((q) => q.surface === surface && q.dangles === undefined && !not.includes(q.id));

/** Somebody who could take the weight of another. */
const strong = (round: Round, q: PupNode) => q.id > 0 && !q.asleep && !isBaby(q) && q.dangles === undefined && !round.holding(q.id);

/** What a pup comes down on from here, if there is anything and no wall is in the way. */
function under(round: Round, at: Vec, not: number): { surface: number; level: number } | null {
  const [first] = round.surfaces
    .map((s, surface) => ({ s, surface, level: levelOf(s) }))
    .filter(({ s, surface, level }) => surface !== not && s.type === "platform" && !s.gone && Math.abs(at.x - s.x) < half(s) && level > at.y)
    .sort((a, b) => a.level - b.level);
  return first && holds(first.s) && clear(round, [at, { x: at.x, y: first.level }]) ? first : null;
}

/** Who can hold a pup that is over the edge here, and where they stand to do that. Whoever is next to it comes to the edge. */
function holder(round: Round, p: PupNode, at: Vec, side: number): Move["friend"] {
  const s = round.surfaces[p.surface]!;
  const reaches = (q: PupNode, from: Vec) => dist(from, at) < round.span(p.id, q.id) - 1 && !round.stage.walled(from, at, 2);
  const [next] = others(round, p.surface, p.id).sort((a, b) => side * (b.x - a.x));
  if (next && strong(round, next)) {
    const to = round.canDrag(next.id) ? { x: s.x + side * Math.max(0, half(s) - PUP.RADIUS), y: next.y } : { x: next.x, y: next.y };
    if (reaches(next, to)) return { id: next.id, at: to };
  }
  const linked = round.neighbours(p.id).filter((n) => n > 0).map((n) => round.pup(n)).find((q) => q.surface !== p.surface && strong(round, q) && reaches(q, q));
  return linked && { id: linked.id, at: { x: linked.x, y: linked.y } };
}

/** What happens when a pup goes over one side of what it stands on: -1 left, 1 right. Null if it can't get there. */
export function over(round: Round, id: number, side: number): Move | null {
  const p = round.pup(id);
  const s = round.surfaces[p.surface]!;
  if (s.type !== "platform" || p.stray || p.dangles !== undefined || !round.canDrag(id) || others(round, p.surface, id).some((q) => side * (q.x - p.x) > 0)) return null;
  const edge = s.x + side * half(s);
  const here = { x: p.x, y: p.y };
  const reach = [edge + side * (MOVES.SQUEEZE + 2), edge + side * MOVES.LEAN].sort((a, b) => a - b) as [number, number];
  const ways = closest(edge + side * MOVES.OUT, [reach]).filter((x) => clear(round, [here, { x, y: p.y }]));
  let best: { worth: number; move: Move } | null = null;
  const offer = (worth: number, move: Omit<Move, "friends">) => {
    if (!best || worth > best.worth) best = { worth, move: { friends: [], ...move } };
  };
  for (const x of ways) {
    const out = { x, y: p.y };
    const land = under(round, out, p.surface);
    const down = land ? land.level - p.y : Infinity;
    const below = land && down <= MOVES.LOWERED * stretch(p) ? land.surface : undefined;
    const on = land && restingPoint(round.surfaces[land.surface]!, x, land.level);
    if (on && round.spotFor(id, land.surface, on)) {
      const drop = { kind: "drop" as const, surface: land.surface, at: on, path: [here, out, { x, y: on.y }, on] };
      const friend = holder(round, p, on, side);
      // So close that they don't have to let go
      if (friend && down <= MOVES.DROP * stretch(p)) offer(4, { ...drop, friend });
      if (down <= MOVES.DROP * stretch(p)) offer(1, drop);
    }
    if (isHeavy(p)) continue;
    for (const deep of [1, 0.8, 0.6]) {
      const at = { x, y: p.y + MOVES.HANG * deep };
      const friend = land && at.y > land.level ? undefined : holder(round, p, at, side);
      if (friend && clear(round, [out, at])) offer(below === undefined ? 2 : 3, { kind: "hang", surface: p.surface, at, path: [here, out, at], friend, below });
    }
  }
  if (best) return (best as { move: Move }).move;
  const [x] = ways;
  if (x === undefined) return null;
  const at = { x: edge - side * PUP.RADIUS, y: p.y };
  const friendly = others(round, p.surface, id).some((q) => strong(round, q));
  return { kind: "drop", surface: p.surface, at, path: [here, at], friends: [], below: under(round, { x, y: p.y }, p.surface)?.surface, problem: isHeavy(p) && friendly ? "Too heavy to hold" : "Too far without a friend to hold on to" };
}

/** What the arrow under a hanging pup does: it lets go, if there is something underneath. */
export function fall(round: Round, id: number): Move | null {
  const p = round.pup(id);
  const land = p.dangles === undefined ? null : under(round, p, p.surface);
  if (!land || land.level - levelOf(round.surfaces[p.surface]!) > MOVES.LOWERED * stretch(p)) return null;
  const at = restingPoint(round.surfaces[land.surface]!, p.x, land.level);
  return { kind: "fall", surface: land.surface, at, path: [{ x: p.x, y: p.y }, { x: p.x, y: at.y }, at], friends: [], ...(!round.spotFor(id, land.surface, at) && { problem: "No room there" }) };
}

/** Why a hanging pup can't be let go of. Null if it can. */
export function whyStays(round: Round, id: number): string | null {
  const p = round.pup(id);
  if (p.dangles === undefined) return null;
  const move = fall(round, id);
  if (move) return move.problem ?? null;
  return under(round, p, p.surface) ? "Too far to drop" : "Nothing under it to land on";
}

/** Up over one side of a surface, to a friend there who makes room. */
function up(round: Round, id: number, q: PupNode, side: number, kind: "back" | "pull"): Move | null {
  const p = round.pup(id);
  const s = round.surfaces[q.surface]!;
  const [edge, y] = [s.x + side * half(s), levelOf(s)];
  const reach = [edge + side * (MOVES.SQUEEZE + 2), edge + side * MOVES.LEAN].sort((a, b) => a - b) as [number, number];
  const x = closest(p.x, [reach]).find((n) => clear(round, [p, { x: n, y: p.y }, { x: n, y }, { x: edge, y }]));
  if (x === undefined) return null;
  const inside = Math.max(0, half(s) - PUP.RADIUS);
  const first = { x: s.x + side * inside, y };
  const step = Math.max(-inside, inside - SPACING) * side + s.x;
  const free = (at: number) => others(round, q.surface, id, q.id).every((o) => Math.abs(o.x - at) > SPACING - 4);
  const canStep = round.canDrag(q.id) || round.holding(q.id)?.id === id;
  // The friend takes a step back, or stays at the edge and helps it past
  const away = canStep && Math.abs(first.x - step) > SPACING - 4 && free(step) && free(first.x);
  const friend = { id: q.id, at: away ? { x: step, y } : { x: q.x, y: q.y } };
  const at = away ? first : round.spotFor(id, q.surface, { x: q.x - side * SPACING, y });
  const path = [{ x: p.x, y: p.y }, { x, y: p.y }, { x, y }, at ?? first];
  return { kind, surface: q.surface, at: at ?? first, path, friends: [], friend, ...(!at && { problem: "No room there" }) };
}

/** From hanging, back up to where it was. */
export function back(round: Round, id: number): Move | null {
  const p = round.pup(id);
  const q = p.dangles === undefined ? undefined : round.pup(p.dangles);
  if (!q) return null;
  const s = round.surfaces[p.surface]!;
  const side = p.x < s.x ? -1 : 1;
  if (q.surface === p.surface) return up(round, id, q, side, "back");
  const at = round.spotFor(id, p.surface, { x: s.x + side * half(s), y: levelOf(s) });
  return at && { kind: "back", surface: p.surface, at, path: [{ x: p.x, y: p.y }, { x: p.x, y: at.y }, at], friends: [] };
}

/** What going over the left (-1) and right (1) side does, for asking about many places at once. */
type Sides = Record<-1 | 1, Move | null>;

/** The best way for a pup on to one surface, near `x` if there is a choice. Null if there is none worth telling about. */
export function moveTo(round: Round, id: number, surface: number, x: number, sides?: Sides): Move | null {
  const { surfaces } = round;
  const p = round.pup(id);
  const [from, to] = [surfaces[p.surface]!, surfaces[surface]!];
  if (!holds(to) || !holds(from) || !round.canDrag(id) || isGoal(id) || p.stray) return null;
  if (p.dangles !== undefined) return surface === p.surface ? back(round, id) : null;
  if (surface === p.surface) return null;
  const linked = round.neighbours(id).filter((n) => n > 0 && !round.pup(n).asleep);
  const move = (kind: MoveKind, at: Vec, path: Vec[], friends: number[] = [], problem?: string): Move =>
    ({ kind, surface, at: restingPoint(to, at.x, at.y), path: [{ x: p.x, y: p.y }, ...path], friends, ...(problem && { problem }) });
  const inside = Math.max(0, half(to) - PUP.RADIUS);
  const top = (at: number): Vec => restingPoint(to, at, hangs(to) ? p.y : to.y - (to.height ?? 20) / 2 - 1);
  const found: Move[] = [];

  // From the closest place it can walk or climb to
  const rest = top(clamp(p.x, to.x - inside, to.x + inside));
  const near = hangs(from) ? restingPoint(from, from.x, rest.y) : { x: clamp(rest.x, from.x - half(from), from.x + half(from)), y: p.y };
  if (dist(near, rest) <= MOVES.HOP && Math.abs(near.y - rest.y) <= MOVES.HOP_UP * stretch(p) && !round.stage.walled(near, rest, MOVES.SQUEEZE)) found.push(move("hop", rest, [near, rest]));

  // Up through what a rope hangs from
  if (hangs(from) && !hangs(to) && Math.abs(from.y - (from.height ?? 100) / 2 - to.y - (to.height ?? 20) / 2) < 6 && Math.abs(from.x - to.x) <= half(to)) {
    const above = top(from.x);
    if (!round.stage.walled(p, above, MOVES.SQUEEZE)) found.push(move("climb", above, [above]));
  }

  if (!hangs(to)) {
    const level = levelOf(to);
    const down = level - p.y;
    if (down > 0 && hangs(from)) {
      const land = under(round, p, p.surface);
      if (land?.surface === surface) found.push(move("drop", { x: p.x, y: level }, [{ x: p.x, y: level }], [], down > MOVES.DROP * stretch(p) ? "Too far to drop" : undefined));
    } else if (down > 0) {
      const order = x < from.x ? [-1, 1] as const : [1, -1] as const;
      found.push(...order.flatMap((side) => (sides ? sides[side] : over(round, id, side)) ?? []).filter((m) => m.surface === surface || m.below === surface));
    } else if (!hangs(from)) {
      const [left, right] = [from.x - half(from), from.x + half(from)];
      const n = closest(x, [[Math.max(to.x - half(to), left - MOVES.LEAN), Math.min(to.x + half(to), right + MOVES.LEAN)]]).find((n) => clear(round, [p, { x: n, y: p.y }, { x: n, y: level }]));
      if (n !== undefined) {
        const below = others(round, p.surface, id).filter((q) => q.id > 0 && !q.asleep && !round.holding(q.id)).slice(0, MOVES.FRIENDS).map((q) => q.id);
        const needed = Math.ceil(-down / (MOVES.BOOST * stretch(p)));
        const problem = needed > MOVES.FRIENDS ? "Too high" : isHeavy(p) ? "Too heavy to lift" : below.length >= needed ? undefined : below.length ? "Needs one more friend underneath" : "Needs a friend to stand on";
        found.push(move("boost", { x: n, y: level }, [{ x: n, y: p.y }, { x: n, y: level }], below.slice(0, needed), problem));
      }
    }
  }

  for (const q of linked.map((n) => round.pup(n)).filter((q) => q.surface === surface && q.dangles === undefined)) {
    if (!hangs(to) && q.y < p.y - MOVES.HOP_UP) {
      const m = up(round, id, q, p.x < to.x ? -1 : 1, "pull");
      const problem = isHeavy(p) ? "Too heavy to pull up" : isBaby(q) ? "Too heavy for a baby" : round.holding(q.id) ? "Its friend has its arms full" : m?.problem;
      if (m) found.unshift({ ...m, ...(problem && { problem }) });
      continue;
    }
    // To whichever side of the friend the pointer is on
    const beside = restingPoint(to, q.x + (hangs(to) ? 0 : x < q.x ? -SPACING : SPACING), q.y + (hangs(to) ? SPACING : -1));
    if (!round.stage.walled(p, q, MOVES.SQUEEZE)) found.push(move("cross", beside, [{ x: q.x, y: q.y }, beside], [], isHeavy(p) ? "Too heavy to climb across" : undefined));
  }
  const best = found.find((m) => !m.problem) ?? found[0] ?? null;
  return best && !best.problem && best.kind !== "hang" && !round.spotFor(id, best.surface, best.at) ? { ...best, friends: [], problem: "No room there" } : best;
}

/** What letting go of a dragged pup at a point would do, if that is another surface and not just further along its own. */
export function moveNear(round: Round, id: number, to: Vec): Move | null {
  const p = round.pup(id);
  const away = (i: number) => {
    const s = round.surfaces[i]!;
    return dist(restingPoint(s, to.x, hangs(s) ? to.y : s.y - (s.height ?? 20) / 2 - 1), to);
  };
  if (p.dangles !== undefined) return away(p.surface) < dist(p, to) ? back(round, id) : null;
  const own = away(p.surface);
  return round.surfaces
    .map((s, i) => ({ s, i, d: s.type === "home" ? Infinity : away(i) }))
    .filter(({ s, i, d }) => holds(s) && i !== p.surface && d < MOVES.NEAR && d < own)
    .sort((a, b) => a.d - b.d)
    .map(({ i }) => moveTo(round, id, i, to.x))
    .find((m) => m) ?? null;
}

/** What dragging a pup to a point past the edge of what it stands on does, at once. Null while it is still on it, or if it could be going to something at its side. */
export function overEdge(round: Round, id: number, to: Vec, past = MOVES.PAST): Move | null {
  const p = round.pup(id);
  const s = round.surfaces[p.surface]!;
  if (s.type !== "platform" || p.stray || p.dangles !== undefined) return null;
  const side = Math.sign(to.x - s.x);
  if (Math.abs(to.x - s.x) < half(s) + past || to.y < p.y - 24) return null;
  const beside = to.y < p.y + 24 && round.surfaces.some((t, i) => {
    if (i === p.surface || !holds(t) || side * (t.x - s.x) <= 0) return false;
    const m = moveTo(round, id, i, to.x);
    return m && !m.problem && (m.kind === "hop" || m.kind === "cross");
  });
  return beside ? null : over(round, id, side);
}

/** Whether a pup that is dragged to a point is about to go over the edge: to which side, and how close it is to that, from 0 to 1. */
export function teeters(round: Round, id: number, to: Vec): { side: number; close: number; move: Move } | null {
  // From where it can't walk any further
  const move = overEdge(round, id, to, -PUP.RADIUS);
  if (!move || move.problem) return null;
  const s = round.surfaces[round.pup(id).surface]!;
  const out = Math.abs(to.x - s.x) - half(s) + PUP.RADIUS;
  return { side: Math.sign(to.x - s.x), close: clamp(out / (MOVES.PAST + PUP.RADIUS), 0, 1), move };
}

/** Everything every pup could do now. */
export function allMoves(round: Round): Array<{ id: number; move: Move }> {
  return round.pups.filter(({ id, stray }) => id > 0 && !stray).flatMap(({ id }) => {
    const seen = new Map<string, Move>();
    const add = (m: Move | null) => {
      if (m && !m.problem) seen.set(`${m.kind}${m.surface}:${Math.round(m.at.x / 20)}`, m);
    };
    const sides: Sides = { [-1]: over(round, id, -1), 1: over(round, id, 1) };
    for (const m of [sides[-1], sides[1], fall(round, id), back(round, id)]) add(m);
    round.surfaces.forEach((s, i) => {
      for (const x of [s.x - half(s), s.x, s.x + half(s)]) add(moveTo(round, id, i, x, sides));
    });
    return [...seen.values()].map((move) => ({ id, move }));
  });
}
