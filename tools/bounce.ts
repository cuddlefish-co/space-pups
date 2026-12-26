// Puts stardust on shots that bounce a lot, as much of it as it takes to ask for them.
//   node tools/bounce.ts "Tide Table"          the way in levels/perfect.json, with every launch as bouncy as it can be
//   node tools/bounce.ts "Tide Table" --json | node tools/stardust.ts --save     keeps what it finds
import { readFileSync } from "node:fs";
import { dustReach } from "../src/core/dust.ts";
import { type Shot, pullFor } from "../src/core/flight.ts";
import { LEVELS } from "../src/core/levels.ts";
import { Round, dist } from "../src/core/Round.ts";
import { LAUNCH } from "../src/core/rules.ts";
import { type Go, type Launch, follow } from "../src/core/solve.ts";
import { toSegment } from "../src/core/Stage.ts";
import type { LevelData, Vec } from "../src/core/types.ts";
import { fly, load, shotOf } from "./five.ts";
import { along, alongWay, fits } from "./stardust.ts";

type Way = Array<Launch | Go>;
/** A bouncy shot for one launch, the specks that ask for it, and how many shots of the usual grid get them all. */
interface Idea { step: Launch; dust: Vec[]; off: string[]; shots: number; plainer: number; worth: number }

const [ANGLES, POWERS] = [170, 90];
/** So many shots of that grid are one of the 70 x 40 grid that `explore` tries. */
const FINER = (ANGLES * POWERS) / (70 * 40);
/** A launch that fewer shots of the usual grid than this can do is too hard to aim. */
const STEADY = 4;

const around = ({ x, y }: Vec): Vec => ({ x: Math.round(x), y: Math.round(y) });

/** Bouncy ways to where a launch goes, the best first. */
export function ideas(ready: Round, launch: Launch, level: LevelData, taken: Vec[], most: number): Idea[] {
  const kind = ready.queue[0]!;
  const home = fly(ready, shotOf(ready, launch), kind);
  const reach = dustReach(level);
  type Try = { a: number; p: number; shot: Shot; path: Vec[]; off: string[]; high: number };
  const all: Try[] = [];
  for (let a = 0; a <= ANGLES; a++) for (let p = 0; p <= POWERS; p++) {
    const shot = { angle: LAUNCH.MIN_ANGLE + ((LAUNCH.MAX_ANGLE - LAUNCH.MIN_ANGLE) * a) / ANGLES, speed: LAUNCH.MIN_SPEED + ((LAUNCH.MAX_SPEED - LAUNCH.MIN_SPEED) * p) / POWERS };
    const it = fly(ready, shot, kind);
    if (it.surface === home.surface && Math.abs(it.x - home.x) < 22) all.push({ a, p, shot, path: it.path, off: it.off, high: Math.min(...it.path.map(({ y }) => y)) });
  }
  const groups = new Map<string, Try[]>();
  for (const t of all) groups.set(t.off.join(), [...(groups.get(t.off.join()) ?? []), t]);
  const near = (list: Try[], t: Try, by = 3) => list.filter((o) => Math.abs(o.a - t.a) <= by && Math.abs(o.p - t.p) <= by).length;
  const found: Idea[] = [];
  for (const list of groups.values()) {
    const bounces = list[0]!.off.length;
    const sides = list[0]!.off.filter((o) => !o.startsWith("wall")).length;
    if (!bounces || list.length / FINER < STEADY) continue;
    const mid = list.map((t) => ({ t, n: near(list, t) })).sort((x, y) => y.n - x.n)[0]!.t;
    const spots: Vec[] = [];
    for (let at = 0.1; at < 0.98; at += 0.012) {
      const p = around(along(mid.path, at));
      if (spots.length < 22 && fits(level, p) && [...taken, ...spots].every((q) => dist(p, q) > 38)) spots.push(p);
    }
    if (spots.length < 2) continue;
    const takes = (t: Try) => spots.reduce((bits, s, i) => (t.path.slice(1).some((b, n) => toSegment(s, t.path[n]!, b) < reach) ? bits | (1 << i) : bits), 0);
    const mine = list.map((t) => ({ t, bits: takes(t) }));
    const rest = all.filter((t) => t.off.length < bounces).map(takes);
    let best: Idea | null = null;
    const look = (some: number[]) => {
      const mask = some.reduce((bits, i) => bits | (1 << i), 0);
      const own = mine.filter(({ bits }) => (bits & mask) === mask);
      const shots = own.length / FINER;
      if (shots < STEADY) return;
      const plainer = rest.filter((bits) => (bits & mask) === mask).length / FINER;
      const worth = 10 * Math.min(sides, 4) + 4 * Math.min(bounces - sides, 3) - (mid.high < 0 ? 8 : 0) - 8 * Math.min(plainer, 4) - 2 * Math.max(0, 7 - shots) + 3 * Math.min(some.length, 4);
      if (best && worth <= best.worth) return;
      const { t } = own.map(({ t: s }) => ({ t: s, n: near(own.map((o) => o.t), s, 2) })).sort((x, y) => y.n - x.n)[0]!;
      best = { step: [launch[0], +t.shot.angle.toFixed(3), Math.round(pullFor(t.shot.speed))], dust: some.map((i) => spots[i]!), off: t.off, shots, plainer, worth };
    };
    const grow = (some: number[]) => {
      if (some.length >= 2) look(some);
      if (some.length < most) for (let i = (some.at(-1) ?? -1) + 1; i < spots.length; i++) grow([...some, i]);
    };
    grow([]);
    if (best) found.push(best);
  }
  return found.sort((a, b) => b.worth - a.worth);
}

/** Specks that are not on the flight of a launch: picked up on foot, in a hop or on a lift. */
function onFoot(level: LevelData, way: Way): Vec[] {
  const kept: Vec[] = [];
  let r = new Round(level);
  for (const step of way) {
    const had = new Set(r.dust);
    const next = follow(r, [step]);
    const path = Array.isArray(step) ? fly(load(r, step), shotOf(load(r, step), step), load(r, step).queue[0]!).path : [];
    for (const i of next.dust) {
      const s = next.specks[i]!;
      if (!had.has(i) && !path.slice(1).some((b, n) => toSegment(s, path[n]!, b) < dustReach(level))) kept.push({ x: s.x, y: s.y });
    }
    r = next;
  }
  return kept;
}

export function bounce(given: LevelData, known: Way) {
  const bare = { ...given, dust: [] };
  const kept = onFoot(given, known);
  const most = known.filter((s) => Array.isArray(s)).length > 2 ? 3 : 4;
  /** Whether a way wins with its last step and not before, and picks all this up. */
  const wins = (way: Way, dust: Vec[]) => {
    try {
      const it = { ...bare, dust };
      const end = follow(new Round(it), way);
      return end.status === "won" && end.gathered && follow(new Round(it), way.slice(0, -1)).status === "playing";
    } catch {
      return false;
    }
  };
  // One launch after the other, each with the best idea that still lets the rest of the way work
  let way = [...known];
  let dust = [...kept];
  const used: Array<Idea | null> = [];
  known.forEach((step, i) => {
    if (!Array.isArray(step)) return;
    const ready = load(follow(new Round(bare), way.slice(0, i)), step);
    const idea = ideas(ready, step, bare, dust, most).slice(0, 12).find((it) => wins(way.with(i, it.step), [...dust, ...it.dust])) ?? null;
    if (idea) {
      way = way.with(i, idea.step);
      dust = [...dust, ...idea.dust];
    }
    used.push(idea);
  });
  // What there was stays where that is on the way as well, and more goes along it if there is little
  const more = [...(given.dust ?? []), ...alongWay(bare, way, 60)];
  for (const p of more) {
    if (dust.length >= 7) break;
    const q = { x: p.x, y: p.y };
    if (dust.every((o) => dist(o, q) > 38) && wins(way, [...dust, q])) dust.push(q);
  }
  return used.some((u) => u) && wins(way, dust) ? { name: given.name, dust, way, used } : null;
}

if (process.argv[1]?.endsWith("bounce.ts")) {
  const name = process.argv[2];
  const level = LEVELS.find((l) => l.name === name);
  if (!level?.puzzle) throw new Error(`No puzzle is called ${name}`);
  const known = JSON.parse(readFileSync(new URL("../levels/perfect.json", import.meta.url), "utf8"))[name!] as Way;
  const it = bounce(level, known);
  if (!it) throw new Error(`${name}: nothing found`);
  console.log(`${name!.padEnd(20)} ${it.dust.length} specks, ${it.way.length} steps, bounces, and shots that do it or do it with fewer: ${it.used.map((u) => (u ? `${u.off.join(" ")} (${u.shots.toFixed(0)}, ${u.plainer.toFixed(0)})` : "none")).join(" | ")}`);
  if (process.argv.includes("--json")) console.log(JSON.stringify({ name, dust: it.dust, way: it.way }));
}
