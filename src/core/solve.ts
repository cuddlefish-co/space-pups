import type { LevelData } from "./types.ts";
import { Round } from "./Round.ts";
import { options, play, score } from "./sim.ts";

let seed = 7;
/** Steady pseudo-random numbers, so a check gives the same answer each time. */
export const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const some = <T>(list: T[], n: number) => (list.length <= n ? list : Array.from({ length: n }, () => list[Math.floor(rand() * list.length)]!));

/** Always take the option that closes the most distance, looking at all of them. */
function* greedy(level: LevelData): Generator<void, number> {
  let r = new Round(level);
  while (r.status === "playing" && !r.out) {
    let best: Round | null = null;
    for (const o of options(r)) {
      const after = play(r, o.shot, o.wait);
      if (!best || score(after) < score(best)) best = after;
      yield;
    }
    if (!best) break;
    r = best;
  }
  return r.status === "won" ? r.used : Infinity;
}

function* search(level: LevelData): Generator<void, number | null> {
  let beam = [new Round(level)];
  // Give up when this many pups in a row got no closer.
  let [closest, patience] = [Infinity, 5];
  for (let n = 1; n <= level.helmets; n++) {
    const next: Round[] = [];
    for (const r of beam) {
      for (const o of some(options(r), 130)) {
        const after = play(r, o.shot, o.wait);
        if (after.status === "won") return after.used;
        next.push(after);
        yield;
      }
    }
    beam = next.map((r) => ({ r, s: score(r) })).sort((a, b) => a.s - b.s).slice(0, 6).map(({ r }) => r);
    const now = beam[0] ? score(beam[0]) : Infinity;
    patience = now < closest - 1 ? 5 : patience - 1;
    if (patience === 0) return null;
    closest = Math.min(closest, now);
  }
  return null;
}

/** A small number of helmets that wins the level, or null if no way to win was found. It stops looking once par is met. */
export function fewest(level: LevelData): number | null {
  const work = solving(level);
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
  }
}

/** The same, pausing after each launch it tries so that a page can stay awake. */
export function* solving(level: LevelData): Generator<void, number | null> {
  seed = 7;
  const quick = yield* greedy(level);
  if (quick <= level.par) return quick;
  const best = yield* search(level);
  return best === null && quick === Infinity ? null : Math.min(quick, best ?? Infinity);
}
