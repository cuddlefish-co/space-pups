// Puts five specks of stardust in a puzzle.
//   node tools/five.ts "Go Away" show     along the launches of the shortest way, to show where to go: for early levels
//   node tools/five.ts "Two Trips"        where they ask for the trickiest way there is, bounced shots included, with only one way to get them all
//   node tools/five.ts "Two Trips" hard 90   the same, looking for 90 seconds instead of 25
// Nothing is changed by that. To keep what it finds:
//   node tools/five.ts "Go Away" show --json | node tools/stardust.ts --save
import { readFileSync } from "node:fs";
import { assist } from "../src/core/assist.ts";
import { type Shot, pullFor, speedOf, startFlight, stepFlight } from "../src/core/flight.ts";
import { LEVELS } from "../src/core/levels.ts";
import { allMoves } from "../src/core/moves.ts";
import { typeOf } from "../src/core/pupTypes.ts";
import { Round, dist, restingPoint } from "../src/core/Round.ts";
import { LAUNCH, under } from "../src/core/rules.ts";
import { type Go, type Launch, follow } from "../src/core/solve.ts";
import type { LevelData, PupKind, Vec } from "../src/core/types.ts";
import { dusty, sole } from "./dusty.ts";
import { type Step, explore, walkPath } from "./explore.ts";
import { along, fits, places } from "./stardust.ts";

const FIVE = 5;
/** There is one bit for each place to choose from. */
const PLACES = 30;
/** A launch that fewer shots of the grid than this can do is too hard to aim. */
const STEADY = { show: 6, hard: 4 };

/** Somewhere a speck could go. On the way of a launch: which one, and how far along. */
interface Spot extends Vec { launch?: number; at?: number; old?: boolean }

/** A flight from start to end: the way it takes, where it lands, and what it bounces off. */
export function fly(round: Round, shot: Shot, kind: PupKind) {
  const stage = round.stage.clone();
  const f = startFlight(round.level.launcher, shot, kind);
  const path: Vec[] = [{ x: f.x, y: f.y }];
  const off: string[] = [];
  for (;;) {
    const e = stepFlight(f, stage);
    path.push({ x: f.x, y: f.y });
    if (e?.type === "edge") off.push(f.x < 300 ? "left" : "right");
    if (e?.type === "bounce") off.push(`wall ${e.surface}`);
    if (e?.type === "land") return { path, off, surface: e.surface, x: restingPoint(stage.surfaces[e.surface]!, f.x, f.y).x };
    if (e?.type === "miss") return { path, off, surface: -1, x: f.x };
  }
}

/** A round with the pup of a launch at the front of the line. */
export function load(round: Round, [type]: Launch): Round {
  const ready = round.clone();
  ready.pick(ready.queue.findIndex((kind) => typeOf(kind, ready.level).id === type));
  return ready;
}

export const shotOf = (ready: Round, [, angle, pull]: Launch) => assist(ready.stage, { angle, speed: speedOf(pull) }, ready.queue[0]!);

/** The simplest shot that ends up where a launch does: a short one that stays on the screen, off as few things as possible, and right in the middle of the shots like it. A wide one goes off a side of the screen. */
function plainest(ready: Round, launch: Launch, wide = false): Launch {
  const kind = ready.queue[0]!;
  const home = fly(ready, shotOf(ready, launch), kind);
  const all: Array<{ a: number; p: number; off: string; high: number; long: number }> = [];
  const [A, P] = [140, 80];
  const shot = (a: number, p: number): Shot => ({ angle: LAUNCH.MIN_ANGLE + ((LAUNCH.MAX_ANGLE - LAUNCH.MIN_ANGLE) * a) / A, speed: LAUNCH.MIN_SPEED + ((LAUNCH.MAX_SPEED - LAUNCH.MIN_SPEED) * p) / P });
  for (let a = 0; a <= A; a++) for (let p = 0; p <= P; p++) {
    const it = fly(ready, shot(a, p), kind);
    if (it.surface === home.surface && Math.abs(it.x - home.x) < 22 && (!wide || it.off.some((o) => !o.startsWith("wall")))) all.push({ a, p, off: it.off.join(), high: Math.min(...it.path.map(({ y }) => y)), long: it.path.length });
  }
  const like = (s: (typeof all)[number]) => all.filter((o) => o.off === s.off && Math.abs(o.a - s.a) < 4 && Math.abs(o.p - s.p) < 4).length;
  const worth = (s: (typeof all)[number]) => Math.min(like(s), 24) - 20 * (s.off ? s.off.split(",").length : 0) - (s.high < under(ready.level, 215) ? 30 : 0) - s.long / 10;
  const [best] = all.filter((s) => like(s) >= 8).map((s) => ({ s, w: worth(s) })).sort((x, y) => y.w - x.w);
  if (!best) return launch;
  const { angle, speed } = shot(best.s.a, best.s.p);
  return [launch[0], +angle.toFixed(3), Math.round(pullFor(speed))];
}

/** The same way with the simplest shots that still make it work. */
function simpler(level: LevelData, way: Array<Launch | Go>, wide = -1): Array<Launch | Go> {
  let best = way;
  way.forEach((step, i) => {
    if (!Array.isArray(step)) return;
    const next = [...best];
    next[i] = plainest(load(follow(new Round(level), best.slice(0, i)), step), step, i === wide);
    try {
      if (follow(new Round(level), next).status === "won") best = next;
    } catch {
      // Something later on needs the pup to be right where it was
    }
  });
  return best;
}

/** Places on ways to where a launch goes that bounce off something first, for each thing to bounce off. */
function bounced(ready: Round, launch: Launch): Vec[] {
  const kind = ready.queue[0]!;
  const home = fly(ready, shotOf(ready, launch), kind);
  const ways = new Map<string, Array<{ a: number; p: number; path: Vec[] }>>();
  const [A, P] = [100, 56];
  for (let a = 0; a <= A; a++) for (let p = 0; p <= P; p++) {
    const it = fly(ready, { angle: LAUNCH.MIN_ANGLE + ((LAUNCH.MAX_ANGLE - LAUNCH.MIN_ANGLE) * a) / A, speed: LAUNCH.MIN_SPEED + ((LAUNCH.MAX_SPEED - LAUNCH.MIN_SPEED) * p) / P }, kind);
    if (it.surface !== home.surface || Math.abs(it.x - home.x) > 22 || !it.off.length || it.off.length > 3) continue;
    const key = it.off.join();
    ways.set(key, [...(ways.get(key) ?? []), { a, p, path: it.path }]);
  }
  return [...ways.values()].filter((list) => list.length >= 8).sort((x, y) => y.length - x.length).slice(0, 2).flatMap((list) => {
    const near = (s: { a: number; p: number }) => list.filter((o) => Math.abs(o.a - s.a) < 3 && Math.abs(o.p - s.p) < 3).length;
    const mid = list.map((s) => ({ s, n: near(s) })).sort((x, y) => y.n - x.n)[0]!.s;
    return [0.45, 0.62, 0.8, 0.3].map((at) => along(mid.path, at));
  });
}

const round = ({ x, y }: Vec): Vec => ({ x: Math.round(x), y: Math.round(y) });

/** Every place along the launches of a way, and along the longer walks in it. */
function onTheWay(level: LevelData, way: Array<Launch | Go>, gap: number, walks = false): Spot[] {
  const spots: Spot[] = [];
  let r = new Round(level);
  way.forEach((step, launch) => {
    if (Array.isArray(step)) {
      const ready = load(r, step);
      const { path } = fly(ready, shotOf(ready, step), ready.queue[0]!);
      const mine: Spot[] = [];
      for (let at = 0.12; at < 0.97; at += 0.01) {
        const p = round(along(path, at));
        if (fits(level, p) && [...mine, ...spots].every((q) => dist(p, q) >= gap)) mine.push({ ...p, launch, at });
      }
      spots.push(...mine);
    }
    const next = follow(r, [step]);
    if (!Array.isArray(step) && walks) {
      const move = allMoves(r).find(({ id, move: m }) => id === step.id && m.kind === step.how && (step.to === undefined || m.surface === step.to))?.move;
      move?.path.slice(1).forEach((b, i) => {
        for (const at of [0.25, 0.5, 0.75, 1]) {
          const a = move.path[i]!;
          const p = round({ x: a.x + (b.x - a.x) * at, y: a.y + (b.y - a.y) * at });
          if (fits(level, p) && spots.every((q) => dist(p, q) >= gap)) spots.push({ ...p, launch, at: i + at });
        }
      });
    }
    r = next;
  });
  return spots;
}

export interface Five { name: string; dust: Vec[]; way: Array<Launch | Go>; steps: number; plain: number; spare: number; least: number; bounces: number }

export function five(given: LevelData, known: Array<Launch | Go>, mode: "show" | "hard", ms: number): Five | null {
  const level = { ...given, dust: [] };
  const old = (given.dust ?? []).map((p) => ({ ...p, old: true }));
  let spots: Spot[] = [];
  let simple: Array<Launch | Go> | null = null;
  if (mode === "show") {
    const g = dusty(explore(level, { angles: 60, powers: 34 })!);
    const path = g.shortest(0);
    const found = path ? walkPath(level, path, { angles: 60, powers: 34 }).map((s) => s.way) : known;
    // The plain shots, one after the other, unless something later on needs them to be as they were
    // With too little room for a trail to where pups go straight up, one of them takes a way round
    for (const wide of [-1, ...found.keys()]) {
      if (spots.length > 7 || (wide >= 0 && !Array.isArray(found[wide]))) continue;
      const way = simpler(level, found, wide);
      let some: Spot[] = [];
      for (let gap = 24; !some.length || some.length > PLACES; gap += 4) some = onTheWay(level, way, gap, true);
      if (some.length > spots.length) [spots, simple] = [some, way];
    }
  } else {
    spots = [...old];
    const add = (from: Vec[], most: number) => {
      for (const p of from.map(round)) if (spots.length < most && fits(level, p) && spots.every((q) => dist(p, q) > 26)) spots.push(p);
    };
    let r = new Round(level);
    const ways: Vec[][] = [];
    for (const step of known) {
      if (Array.isArray(step)) ways.push(bounced(load(r, step), step));
      r = follow(r, [step]);
    }
    // One place for each launch in turn
    add(Array.from({ length: 8 }, (_, i) => ways.flatMap((w) => w[i] ?? [])).flat(), old.length + 9);
    add(onTheWay(level, known, 90), spots.length + 5);
    add(places(level, explore(level, { angles: 36, powers: 20 })!), PLACES);
  }

  const nodes = explore({ ...level, dust: spots.map(round) })!;
  const g = dusty(nodes);
  const plain = g.shortest(0)?.length;
  if (!plain) return null;
  const launches = [...new Set(spots.flatMap((s) => s.launch ?? []))];
  const share = (i: number) => Math.floor(FIVE / launches.length) + Number(i < FIVE % launches.length);

  const seen = new Map<number, { worth: number; path: Step[]; spare: number } | null>();
  const list = (specks: number) => spots.filter((_, i) => specks & (1 << i));
  /** What a choice is worth without looking for other ways to get it all, and then with that if it could still beat `than`. */
  const judge = (specks: number, than: number) => {
    const was = seen.get(specks);
    if (was !== undefined) return was;
    const some = list(specks);
    const path = g.shortest(specks);
    if (!path) {
      seen.set(specks, null);
      return null;
    }
    const flights = path.filter((s) => s.how === "launch");
    const least = Math.min(...flights.map(({ shots }) => shots));
    let worth = -6 * Math.max(0, STEADY[mode] - least) + Math.min(least, 16) / 16;
    for (const [i, p] of some.entries()) for (const q of some.slice(i + 1)) worth -= Math.max(0, 48 - dist(p, q)) / 8;
    if (mode === "show") {
      worth -= 6 * (path.length - plain);
      launches.forEach((l, i) => {
        const mine = some.filter((s) => s.launch === l).map((s) => s.at!).sort((a, b) => a - b);
        const all = spots.filter((s) => s.launch === l).map((s) => s.at!);
        // Near the sling every shot looks the same, so most of them float further on
        const to = Math.max(...all);
        const from = Math.min(...all) + (to - Math.min(...all)) * [0.75, 0.75, 0.4, 0.3, 0.15, 0][mine.length]!;
        worth -= 3 * Math.abs(mine.length - share(i));
        mine.forEach((at, n) => (worth -= 5 * Math.abs((at - from) / (to - from || 1) - n / Math.max(1, mine.length - 1))));
      });
    } else {
      worth += 2 * Math.min(path.length - plain, 5);
      worth += 0.5 * some.filter((s) => s.old).length;
      const start = new Round(level);
      for (const { arcs, way } of flights) {
        // Only what is still where it was at the start counts, which is nearly always what matters
        const ready = load(start, way as Launch);
        worth += arcs[0]!.takes ? 1 : 0;
        if (arcs[0]!.takes) worth += 1.5 * Math.min(2, fly(ready, arcs[0]!.shot, ready.queue[0]!).off.length);
      }
    }
    if (worth <= than) return { worth, path, spare: 0 };
    const spare = sole(g, specks, path);
    const it = { worth: worth - 8 * spare, path, spare };
    seen.set(specks, it);
    return it;
  };

  let seed = 11;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const any = <T>(from: T[]): T => from[Math.floor(rand() * from.length)]!;
  const open = spots.map((_, i) => 1 << i).filter((b) => judge(b, Infinity));
  if (open.length < FIVE) return null;
  const best: Array<{ specks: number; worth: number }> = [];
  const until = Date.now() + ms;
  for (let go = 0; Date.now() < until; go++) {
    let at = 0;
    // The first tries start from what there is now
    const first = open.filter((b) => list(b)[0]!.old).sort(() => rand() - 0.5).slice(0, FIVE);
    if (go < 6) for (const b of first) at |= b;
    for (let n = 0; n < 60 && list(at).length < FIVE; n++) at |= any(open);
    if (list(at).length !== FIVE) continue;
    let worth = judge(at, -Infinity)?.worth ?? -Infinity;
    for (let stuck = 0; stuck < 45 && Date.now() < until; stuck++) {
      const on = open.filter((b) => at & b);
      let next = (at & ~any(on)) | any(open);
      if (rand() < 0.3) next = (next & ~any(on)) | any(open);
      if (next === at || list(next).length !== FIVE) continue;
      const there = judge(next, worth);
      if (!there || there.worth <= worth) continue;
      [at, worth, stuck] = [next, there.worth, 0];
    }
    if (worth > -Infinity && !best.some((b) => b.specks === at)) best.push({ specks: at, worth });
  }
  // The best one that also works by the real rules
  for (const { specks } of best.sort((a, b) => b.worth - a.worth).slice(0, 25)) {
    const { path, spare } = judge(specks, -Infinity)!;
    const dust = list(specks).map(round);
    const it = { ...level, dust };
    try {
      const way = simple ?? walkPath(it, path).map((s) => s.way);
      const end = follow(new Round(it), way);
      if (end.status !== "won" || !end.gathered) continue;
      const flights = path.filter((s) => s.how === "launch");
      const start = new Round(level);
      const bounces = flights.reduce((sum, s) => sum + fly(load(start, s.way as Launch), s.arcs[0]!.shot, load(start, s.way as Launch).queue[0]!).off.length, 0);
      return { name: level.name, dust, way, steps: path.length, plain, spare, least: Math.min(...flights.map(({ shots }) => shots)), bounces };
    } catch {
      // Tried again with the next one
    }
  }
  return null;
}

if (process.argv[1]?.endsWith("five.ts")) {
  const [name, mode = "hard", seconds = "25"] = process.argv.slice(2).filter((a) => a !== "--json");
  const level = LEVELS.find((l) => l.name === name);
  if (!level?.puzzle) throw new Error(`No puzzle is called ${name}`);
  const known = JSON.parse(readFileSync(new URL("../levels/perfect.json", import.meta.url), "utf8"))[name!] as Array<Launch | Go>;
  const it = five(level, known, mode as "show" | "hard", Number(seconds) * 1000);
  if (!it) throw new Error(`${name}: no five places found`);
  console.log(`${name!.padEnd(20)} ${mode}, ${it.steps} steps (${it.plain} without stardust), ${it.spare ? `${it.spare} NOT NEEDED` : "one way"}, hardest shot ${it.least}, ${it.bounces} bounces: ${it.way.map((s) => (Array.isArray(s) ? s[0] : s.how)).join(", ")}`);
  if (process.argv.includes("--json")) console.log(JSON.stringify({ name, dust: it.dust, way: it.way }));
}
