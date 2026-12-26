// Plays shots on a Round exactly as the game does, to work out whether levels can be won.
import type { Round } from "./Round.ts";
import { type Shot, startFlight, stepFlight } from "./flight.ts";
import { dustReach, parcelFor } from "./dust.ts";
import { toSegment } from "./Stage.ts";
import { LAUNCH, isThing } from "./rules.ts";

/** Ticks from landing to the next launch, allowing for walking and aiming. */
const TURN = 200;

/**
 * Lower is better. Pups on crumbling platforms count against it, since they won't
 * be there for long, and so do closed doors, so that opening one is worth a detour.
 */
export const score = (r: Round) => (r.status === "won"
  ? -1
  : r.gap() + 70 * r.pups.filter((p) => r.surfaces[p.surface]!.crumble).length
    + 200 * r.surfaces.filter((s) => s.door && !s.open).length);

/** How long the level's moving parts take to repeat, or 0. */
export function cycle({ level }: Round): number {
  return Math.max(
    0,
    ...level.surfaces.map((s) => s.move?.period ?? 0),
    ...(level.comets ?? []).map((c) => c.period),
    ...(level.beams ?? []).map((b) => (b.blink ? b.blink[0] + b.blink[1] : 0)),
    level.gust ? level.gust.calm + level.gust.blow : 0,
  );
}

/** Launch now and see where it ends up. The round itself isn't changed. */
export function fly(round: Round, shot: Shot) {
  const stage = round.stage.clone();
  const f = startFlight(round.level.launcher, shot, round.queue[0]);
  // What it passes on the way: numbers of specks, and -1 for the item
  const passed = new Set<number>();
  const reach = dustReach(round.level);
  for (let ticks = 1; ; ticks++) {
    stage.tick();
    const was = { x: f.x, y: f.y };
    const e = stepFlight(f, stage);
    if (e?.type !== "warp") {
      round.specks.forEach((s, i) => !round.dust.has(i) && !passed.has(i) && toSegment(s, was, f) < reach && passed.add(i));
      if (round.parcel && toSegment(round.parcel, was, f) < reach) passed.add(-1);
    }
    if (e?.type === "land") return { x: f.x, y: f.y, surface: e.surface, soft: false, ticks, passed };
    if (e?.type === "miss") return { x: f.x, y: f.y, surface: null, soft: e.soft, ticks, passed };
  }
}

/** The round after waiting, launching, and getting ready for the next turn. */
export function play(round: Round, shot: Shot, wait = 0): Round {
  const r = round.clone();
  r.advance(wait);
  if (r.status === "won") return r;
  const end = fly(r, shot);
  const kind = r.launch();
  for (const i of end.passed) {
    if (i < 0) r.parcel = null;
    else r.dust.add(i);
  }
  r.advance(end.ticks);
  const gained = r.dust.size > round.dust.size || r.parcel !== round.parcel;
  if (end.surface === null && end.soft && !isThing(kind)) r.rejoin(kind, gained);
  else if (end.surface === null) r.miss(kind);
  else if (r.surfaces[end.surface]!.type === "home") r.rejoin(kind);
  else if (isThing(kind)) r.set(kind, end.x, end.y, end.surface);
  else r.land(end.x, end.y, end.surface, kind);
  // Launch on a quarter of the cycle, so flights can be reused between rounds.
  const quarter = cycle(r) / 4;
  const ready = r.stage.t + TURN;
  r.advance((quarter ? Math.ceil(ready / quarter) * quarter : ready) - r.stage.t);
  return r;
}

/** Everything that decides where a shot goes, apart from the shot. */
function situation(r: Round): string {
  const { level, stage } = r;
  const { color, special } = r.queue[0]!;
  const doors = stage.surfaces.map((s) => Number(Boolean(s.gone || s.open))).join("");
  const phase = cycle(r) ? stage.t % cycle(r) : 0;
  return [level.name, phase, doors, special, level.magnets ? color : ""].join("|");
}

export interface Option {
  shot: Shot;
  wait: number;
}

const cache = new Map<string, Shot[]>();

/** One steady shot for each different place the next pup could land. */
function landings(r: Round, spot: number): Shot[] {
  const key = situation(r);
  const known = cache.get(key);
  if (known) return known;
  const ANGLES = 60;
  const POWERS = 36;
  const grid = Array.from({ length: ANGLES + 1 }, (_, a) => Array.from({ length: POWERS + 1 }, (_, p) => {
    const shot = {
      angle: LAUNCH.MIN_ANGLE + ((LAUNCH.MAX_ANGLE - LAUNCH.MIN_ANGLE) * a) / ANGLES,
      speed: LAUNCH.MIN_SPEED + ((LAUNCH.MAX_SPEED - LAUNCH.MIN_SPEED) * p) / POWERS,
    };
    return { shot, end: fly(r, shot) };
  }));
  const places = new Map<string, { shot: Shot; steady: number }>();
  grid.forEach((row, a) => row.forEach(({ shot, end }, p) => {
    const { surface } = end;
    if (surface === null || r.level.surfaces[surface]!.type === "home") return;
    const around = [grid[a - 1]?.[p], grid[a + 1]?.[p], row[p - 1], row[p + 1]];
    const steady = around.filter((n) => n?.end.surface === surface).length;
    const place = `${surface}:${Math.round(end.x / spot)}:${Math.round(end.y / spot)}`;
    if (steady > (places.get(place)?.steady ?? -1)) places.set(place, { shot, steady });
  }));
  const shots = [...places.values()].map((v) => v.shot);
  cache.set(key, shots);
  return shots;
}

/** What the player could do next: shots now or, if things move, a bit later. */
export function options(round: Round, spot = 35): Option[] {
  if (!round.queue.length) return [];
  const quarter = cycle(round) / 4;
  const waits = quarter ? [0, quarter, quarter * 2, quarter * 3] : [0];
  return waits.flatMap((wait) => {
    let r = round;
    if (wait) {
      r = round.clone();
      r.advance(wait);
    }
    return r.status === "won" ? [] : landings(r, spot).map((shot) => ({ shot, wait }));
  });
}

/** Every way for the next pup to do something useful: land in a new place, or pick something up, even if it then misses. Shots with fewer than `steady` neighbours on the grid that end the same way take too steady a hand, and are left out. */
export function errands(round: Round, least = 2, spot = 35): Option[] {
  if (!round.queue.length) return [];
  const quarter = cycle(round) / 4;
  return (quarter ? [0, quarter, quarter * 2, quarter * 3] : [0]).flatMap((wait) => {
    let r = round;
    if (wait) {
      r = round.clone();
      r.advance(wait);
      if (r.status === "won") return [];
    }
    const best = new Map<string, { shot: Shot; steady: number }>();
    for (const { shot, end, steady } of flights(r)) {
      const gains = [...end.passed].filter((i) => (i < 0 ? r.parcel : !r.dust.has(i))).sort((a, b) => a - b);
      const lands = end.surface !== null && r.level.surfaces[end.surface]!.type !== "home";
      if (!lands && !gains.length) continue;
      const place = lands ? `${end.surface}:${Math.round(end.x / spot)}:${Math.round(end.y / spot)}` : end.surface === null ? "miss" : "home";
      const key = `${place}|${gains}`;
      if (steady > (best.get(key)?.steady ?? least - 1)) best.set(key, { shot, steady });
    }
    return [...best.values()].map(({ shot }) => ({ shot, wait }));
  });
}

type Flown = { shot: Shot; end: ReturnType<typeof fly>; steady: number };
const flown = new Map<string, Flown[]>();

/** A grid of shots and how they end, with how many of the four next to each end the same way. */
function flights(r: Round): Flown[] {
  const key = situation(r);
  const known = flown.get(key);
  if (known) return known;
  const fresh = r.clone();
  fresh.dust = new Set();
  fresh.parcel = parcelFor(r.level);
  const [ANGLES, POWERS] = [72, 40];
  const grid = Array.from({ length: ANGLES + 1 }, (_, a) => Array.from({ length: POWERS + 1 }, (_, p) => {
    const shot = {
      angle: LAUNCH.MIN_ANGLE + ((LAUNCH.MAX_ANGLE - LAUNCH.MIN_ANGLE) * a) / ANGLES,
      speed: LAUNCH.MIN_SPEED + ((LAUNCH.MAX_SPEED - LAUNCH.MIN_SPEED) * p) / POWERS,
    };
    return { shot, end: fly(fresh, shot) };
  }));
  const list = grid.flatMap((row, a) => row.map(({ shot, end }, p) => ({
    shot, end,
    steady: [grid[a - 1]?.[p], grid[a + 1]?.[p], row[p - 1], row[p + 1]]
      .filter((n) => n && n.end.surface === end.surface && [...end.passed].every((i) => n.end.passed.has(i))).length,
  })));
  flown.set(key, list);
  return list;
}
