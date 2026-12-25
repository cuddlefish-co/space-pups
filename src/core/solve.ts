import { type MoveKind, fall, moveTo, over } from "./moves.ts";
import { assist } from "./assist.ts";
import { speedOf } from "./flight.ts";
import { typeOf } from "./pupTypes.ts";
import type { LevelData } from "./types.ts";
import { Round } from "./Round.ts";
import { type Option, errands, options, play, score } from "./sim.ts";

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

/**
 * The fewest launches found that win a level with everything in it picked up, or null.
 * It keeps the most promising rounds for each number of things still to pick up,
 * so that neither the links nor the stardust are left too late.
 */
export function* perfecting(level: LevelData, width = 5, steady = 2): Generator<void, Option[] | null> {
  type Try = { r: Round; way: Option[] };
  const left = ({ r }: Try) => r.specks.length - r.dust.size + Number(r.parcel !== null);
  const pick = (all: Try[]) => {
    const seen = new Set<string>();
    const kept = new Map<number, number>();
    return all.map((t) => ({ t, s: score(t.r), n: left(t) })).sort((a, b) => a.s - b.s).filter(({ t: { r }, s, n }) => {
      const key = [n, [...r.dust].sort().join(""), Math.round(s / 4), r.links.length].join("|");
      if (seen.has(key) || (kept.get(n) ?? 0) >= width) return false;
      seen.add(key);
      kept.set(n, (kept.get(n) ?? 0) + 1);
      return true;
    }).map(({ t }) => t);
  };
  let beam: Try[] = [{ r: new Round(level), way: [] }];
  for (let n = 1; n <= level.helmets && beam.length; n++) {
    const next: Try[] = [];
    // Pups that drop back in the net cost nothing, so a round can gain some of those first
    for (let i = 0; i < beam.length; i++) {
      const at = beam[i]!;
      for (const o of errands(at.r, steady)) {
        const r = play(at.r, o.shot, o.wait);
        const t = { r, way: [...at.way, o] };
        yield;
        if (r.status === "won") {
          // A bubble that ran out costs a star
          if (r.gathered && !r.newBubbles) return t.way;
        } else if (r.used > at.r.used) next.push(t);
        else if (left(t) < left(at) && beam.length < 60) beam.push(t);
      }
    }
    beam = pick(next);
  }
  return null;
}

/** The same without pausing. */
export function perfect(level: LevelData, width?: number, steady?: number): Option[] | null {
  const work = perfecting(level, width, steady);
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
  }
}

/** Both answers for the level builder: helmets to win, and helmets to win with everything. */
export function* checking(level: LevelData): Generator<void, { best: number | null; perfect: number | null }> {
  const best = yield* solving(level);
  const way = best === null ? null : yield* perfecting(level);
  return { best, perfect: way && replay(level, way).used };
}

/** A whole game, launch by launch. */
export const replay = (level: LevelData, way: Option[]): Round => way.reduce((r, { shot, wait }) => play(r, shot, wait), new Round(level));

/** One step of a way to solve a puzzle: a pup of this type, the angle it goes and how far to pull. */
export type Launch = [type: string, angle: number, pull: number];
/** Or the pup with this id gets to a surface, near this x. Off the side of its own ledge there is only a side to say, and without either, the arrow under it is pressed. `walk` is only along what it sits on. */
export type Go = { id: number; to?: number; x?: number; side?: number; how: MoveKind | "walk" };

/** Does all this in a puzzle as a player would, with the help puzzles give. */
export function follow(round: Round, way: Array<Launch | Go>): Round {
  return way.reduce((r, step) => {
    const ready = r.clone();
    if (Array.isArray(step)) {
      const [type, angle, pull] = step;
      ready.pick(ready.queue.findIndex((kind) => typeOf(kind, r.level).id === type));
      return play(ready, assist(ready.stage, { angle, speed: speedOf(pull) }, ready.queue[0]!));
    }
    const { id, to, x, side, how } = step;
    if (how === "walk") {
      ready.drag(id, { x: x!, y: 0 });
      ready.drop();
    } else {
      const move = side ? over(ready, id, side) : to === undefined ? fall(ready, id) : moveTo(ready, id, to, x!);
      if (move?.kind !== how || move.problem) throw new Error(`${r.level.name}: pup ${id} can't ${how}${move ? `: ${move.problem ?? move.kind}` : ""}`);
      ready.go(id, move);
    }
    ready.advance(200);
    return ready;
  }, round);
}
