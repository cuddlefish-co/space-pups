import { hangs } from "./rules.ts";
import { ORIGIN, type PupNode, type Round, SPACING, dist, isGoal } from "./Round.ts";
import type { Vec } from "./types.ts";

/** How far apart the places are that a pup tries along its ledge, and how many steps to look before giving up. */
const STEP = 1;
const MOST = 4000;

/** Somebody at a place where they could be. */
interface Spot extends Vec {
  id: number;
}

/**
 * Where everybody has to stand for the level to be won, if all it takes is a walk along what they are on already. The
 * player could drag them there, so this never solves a puzzle, only finishes it. Null if there is no such place for them.
 */
export function finish(round: Round): Map<number, Vec> | null {
  const { goalIds, pups } = round;
  const spots: Spot[] = [
    ...pups.flatMap((p) => placesFor(round, p).map(({ x, y }) => ({ id: p.id, x, y }))),
    ...goalIds.filter((id) => !round.pup(id)).map((id) => ({ id, x: round.at(id).x, y: round.at(id).y })),
  ];
  const asleep = new Set(pups.filter((p) => p.asleep).map((p) => p.id));
  const stands = new Map(pups.map((p) => [p.id, p]));

  /** Whether somebody who is joined up can get hold of somebody who isn't yet. */
  const takes = (a: Spot, b: Spot): boolean => {
    if (isGoal(b.id) || asleep.has(b.id) ? a.id < 0 : isGoal(a.id) && b.id < 0) return false;
    if (stands.get(a.id)?.dangles === b.id || stands.get(b.id)?.dangles === a.id) return true;
    const from = a.id === ORIGIN ? round.rung(b) : a;
    return dist(from, b) <= round.span(a.id, b.id) - 0.01 && !round.apart(from, b);
  };
  const first: Spot = { id: ORIGIN, ...round.at(ORIGIN) };
  const known = new Map<Spot, Spot[]>();
  const next = (a: Spot) => {
    if (!known.has(a)) known.set(a, spots.filter((b) => b.id !== a.id && takes(a, b)));
    return known.get(a)!;
  };

  // Most of the time somebody can't be reached at all, wherever the others stand
  const seen = new Set([first]);
  for (const a of seen) for (const b of next(a)) seen.add(b);
  if (goalIds.some((id) => ![...seen].some((s) => s.id === id))) return null;

  /** Nobody walks past anybody else on the same ledge, or gets too close. */
  const fits = (a: Spot, b: Spot): boolean => {
    const [p, q] = [stands.get(a.id), stands.get(b.id)];
    if (!p || !q || p.surface !== q.surface || p.dangles !== undefined || q.dangles !== undefined) return true;
    const along = hangs(round.surfaces[p.surface]!) ? "y" : "x";
    const [was, is] = [q[along] - p[along], b[along] - a[along]];
    return (a.x === p.x && a.y === p.y && b.x === q.x && b.y === q.y) || (was * is > 0 && Math.abs(is) >= Math.min(SPACING, Math.abs(was)) - 0.01);
  };
  const tried = new Set<string>();
  let steps = 0;
  const join = (joined: Spot[]): Spot[] | null => {
    if (goalIds.every((id) => joined.some((s) => s.id === id))) {
      // Whoever isn't needed stays put, so there has to be room for them
      const rest = pups.filter((p) => !joined.some((s) => s.id === p.id));
      return rest.every((p) => joined.every((s) => fits(p, s))) ? joined : null;
    }
    const key = joined.map((s) => `${s.id}:${s.x},${s.y}`).sort().join();
    if (tried.has(key) || ++steps > MOST) return null;
    tried.add(key);
    for (const a of joined) {
      for (const b of next(a)) {
        if (joined.some((s) => s.id === b.id || !fits(s, b))) continue;
        const all = join([...joined, b]);
        if (all) return all;
      }
    }
    return null;
  };
  const all = join([first]);
  return all && new Map(all.filter(({ id }) => stands.has(id)).map(({ id, x, y }) => [id, { x, y }]));
}

/** Everywhere a pup can walk to, the closest first. Around an asteroid it stays where it is. */
function placesFor(round: Round, p: PupNode): Vec[] {
  const here = { x: p.x, y: p.y };
  const s = round.surfaces[p.surface]!;
  if (!round.canDrag(p.id) || p.dangles !== undefined || s.type === "asteroid") return [here];
  const [lo, hi] = round.room(p);
  const along = hangs(s) ? "y" : "x";
  const steps = Math.max(0, Math.ceil((hi - lo) / STEP));
  const places = Array.from({ length: steps + 1 }, (_, i) => ({ ...here, [along]: steps ? lo + ((hi - lo) * i) / steps : lo }));
  return [here, ...places.sort((a, b) => dist(a, here) - dist(b, here))];
}
