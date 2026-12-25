// Finds places for the stardust of a puzzle, so that only one way to solve it picks up everything.
//   node tools/stardust.ts "Two Trips"            as long a way as there is, up to three steps more than it takes to solve it
//   node tools/stardust.ts "Two Trips" 6          a way of about so many steps
//   node tools/stardust.ts "Leg Up" trail         the shortest way, with stardust all along each launch to show where to aim
//   node tools/stardust.ts "Goo Shot" known 60    stardust every 60 along the launches of the way that levels/perfect.json has, for when the others find none
// Nothing is changed by that. To keep what it finds:
//   node tools/stardust.ts "Leg Up" trail --json | node tools/stardust.ts --save
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { LEVELS } from "../src/core/levels.ts";
import { type LevelFile, writeLevel } from "../src/core/levelFile.ts";
import { type Shot, speedOf, startFlight, stepFlight } from "../src/core/flight.ts";
import { PUZZLE_REACH } from "../src/core/dust.ts";
import { PUP, hangs, sidesOf, under } from "../src/core/rules.ts";
import { Round, dist } from "../src/core/Round.ts";
import { toSegment } from "../src/core/Stage.ts";
import { assist } from "../src/core/assist.ts";
import { typeOf } from "../src/core/pupTypes.ts";
import { type Go, type Launch, follow } from "../src/core/solve.ts";
import type { LevelData, PupKind, Vec } from "../src/core/types.ts";
import { type Node, type Step, explore, walkPath } from "./explore.ts";
import { type Dusty, dusty, sole } from "./dusty.ts";

/** How many places to choose from: there is one bit for each. */
const PLACES = 30;
/** The most specks that decide the way. Trails add more. */
const MOST = 4;
/** A shot that few others are like is too hard to aim. */
const STEADY = 3;

let seed = 11;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const any = <T>(list: T[]): T => list[Math.floor(rand() * list.length)]!;

/** Every place a pup of this sort passes on the way to where it lands. */
function flightOf(round: Round, shot: Shot, kind: PupKind): Vec[] {
  const stage = round.stage.clone();
  const f = startFlight(round.level.launcher, shot, kind);
  const path: Vec[] = [];
  for (;;) {
    const e = stepFlight(f, stage);
    path.push({ x: f.x, y: f.y });
    if (e?.type === "land" || e?.type === "miss") return path;
  }
}

/** The place this far along a path, from 0 to 1. */
export function along(path: Vec[], at: number): Vec {
  const steps = path.slice(1).map((p, i) => dist(p, path[i]!));
  let left = at * steps.reduce((sum, d) => sum + d, 0);
  const i = steps.findIndex((d) => (left -= d) <= 0);
  return i < 0 ? path.at(-1)! : path[i + 1]!;
}

/** Whether a speck can float here: on screen, clear of everything, and not where pups sit or walk, as they would pick it up without trying. */
export function fits(level: LevelData, p: Vec): boolean {
  const [left, right] = sidesOf(level);
  if (p.x < left + 22 || p.x > right - 22 || p.y < under(level, 215) || p.y > 925 || dist(p, level.launcher) < 105) return false;
  if ([...level.goals, ...(level.sleepers ?? [])].some((q) => dist(p, q) < 36)) return false;
  return level.surfaces.every((s) => {
    if (s.type === "home") return true;
    const [hw, hh] = [(s.width ?? 2 * (s.radius ?? 50)) / 2, (s.height ?? 2 * (s.radius ?? 10)) / 2];
    return [{ x: 0, y: 0 }, ...(s.slides ?? []), ...(s.rail ? [s.rail] : [])].every((d) => {
      const [dx, dy] = [Math.abs(p.x - s.x - d.x) - hw, Math.abs(p.y - s.y - d.y) - hh];
      if (Math.max(dx, dy) < 13) return false;
      if (s.type !== "platform" || s.taken) return !hangs(s) || dx > PUZZLE_REACH + 4 || dy > 0;
      return dx > PUZZLE_REACH - PUP.RADIUS + 6 || Math.abs(p.y - (s.y + d.y - hh - PUP.RADIUS - PUP.LIFT)) > PUZZLE_REACH + 6;
    });
  });
}

/** Places spread over the ways pups fly and get about, as far apart as they can be. */
export function places(level: LevelData, nodes: Map<string, Node>): Vec[] {
  const flights: Vec[] = [];
  const walks: Vec[] = [];
  const seen = new Set<string>();
  for (const { round, steps } of nodes.values()) {
    for (const s of steps) {
      const key = `${s.label}:${s.path ? s.path.map(({ x, y }) => `${Math.round(x / 8)},${Math.round(y / 8)}`) : [s.way[1 as never], s.way[2 as never]]}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (s.how === "launch") {
        const path = flightOf(round, s.arcs[0]!.shot, { color: 0, special: s.label.startsWith("regular") ? undefined : (s.label.split("@")[0] as PupKind["special"]) });
        for (const at of [0.35, 0.5, 0.65, 0.8, 0.92]) flights.push(along(path, at));
      } else if (s.path) s.path.slice(1).forEach((b, i) => {
        const a = s.path![i]!;
        for (const at of [0.35, 0.65, 1]) walks.push({ x: a.x + (b.x - a.x) * at, y: a.y + (b.y - a.y) * at });
      });
    }
  }
  // Where those on a lift go
  for (const s of level.surfaces) {
    if (s.type !== "platform" || s.taken) continue;
    for (const { x, y } of s.slides ?? []) for (const at of [0.3, 0.5, 0.7]) for (let n = 0; n < 4; n++) walks.push({ x: s.x + x * at, y: s.y - 30 + y * at });
  }
  const chosen: Vec[] = [];
  const spread = (from: Vec[], n: number) => {
    const open = from.map(({ x, y }) => ({ x: Math.round(x), y: Math.round(y) })).filter((p) => fits(level, p));
    for (let i = 0; i < n && open.length; i++) {
      let best = open[0]!;
      let far = -1;
      for (const p of open) {
        const d = chosen.length ? Math.min(...chosen.map((q) => dist(p, q))) : 1000 - p.y;
        if (d > far) [best, far] = [p, d];
      }
      if (far < 16) break;
      chosen.push(best);
    }
  };
  // Right on a ledge with room for one, for whoever stops there
  const stops = level.surfaces.flatMap((s) => (s.type === "platform" && !s.taken && !s.slides && (s.width ?? 100) <= 50 ? [{ x: s.x, y: s.y - (s.height ?? 20) / 2 - PUP.RADIUS - PUP.LIFT }] : []));
  chosen.push(...stops.filter((p) => dist(p, level.launcher) > 105).slice(0, 8));
  spread(walks, (PLACES + chosen.length) / 2);
  spread(flights, PLACES - chosen.length);
  return chosen;
}

export interface Found { specks: number; path: Step[]; worth: number; spare: number }

/** How good a choice of places is: no step of the way may be left out, and then it should have as many steps as wanted. */
export function judge(g: Dusty, specks: number, steps: number): Found | null {
  const path = g.shortest(specks);
  if (!path) return null;
  const spare = sole(g, specks, path);
  const least = Math.min(...path.filter((s) => s.how === "launch").map(({ shots }) => shots));
  const n = specks.toString(2).replaceAll("0", "").length;
  return { specks, path, spare, worth: -10 * spare - 3 * Math.abs(steps - path.length) - 4 * Math.max(0, STEADY - least) - 0.4 * n + Math.min(least, 12) / 12 };
}

export function search(g: Dusty, places: number, steps: number, ms: number): Found | null {
  const known = new Map<number, Found | null>();
  const look = (specks: number) => {
    if (!known.has(specks)) known.set(specks, judge(g, specks, steps));
    return known.get(specks)!;
  };
  const until = Date.now() + ms;
  let best: Found | null = null;
  const singles = Array.from({ length: places }, (_, i) => 1 << i).filter((b) => look(b));
  while (singles.length && Date.now() < until) {
    let at = look(any(singles))!;
    for (let tries = 0; tries < 40 && Date.now() < until; tries++) {
      const on = singles.filter((b) => at.specks & b);
      const add = any(singles);
      const next = rand() < 0.5 && on.length < MOST ? at.specks | add : on.length > 1 && rand() < 0.4 ? at.specks & ~any(on) : (at.specks & ~any(on)) | add;
      const there = look(next);
      if (there && there.worth >= at.worth) at = there;
    }
    if (!best || at.worth > best.worth) best = at;
    if (best.spare === 0 && best.path.length === steps && best.worth > 0 && Date.now() > until - ms * 0.6) break;
  }
  return best;
}

/** Stardust along the launches of a way: some for each, or only for those that have none yet. */
export function trails(level: LevelData, path: Step[], had: Vec[], trail: boolean): Vec[] {
  const all = [...had];
  walkPath(level, path, COARSE).forEach(({ way, round }, i) => {
    if (path[i]!.how === "launch" && Array.isArray(way)) {
      const line = flightOf(round, path[i]!.arcs[0]!.shot, round.queue.find((k) => (k.special ?? "regular") === way[0]) ?? round.queue[0]!);
      const near = (p: Vec) => line.slice(1).some((b, n) => toSegment(p, line[n]!, b) < PUZZLE_REACH);
      const wanted = trail ? Array.from({ length: 24 }, (_, n) => 0.16 + n * 0.035) : had.some(near) ? [] : [0.7, 0.6, 0.8, 0.5, 0.4];
      let made = 0;
      for (const at of wanted) {
        const p = along(line, at);
        const q = { x: Math.round(p.x), y: Math.round(p.y) };
        if (all.length > 28 || !fits(level, q) || all.some((o) => dist(o, q) < (trail ? 44 : 30)) || (!trail && made)) continue;
        all.push(q);
        made++;
      }
    }
  });
  return all;
}

const COARSE = { angles: 60, powers: 34 };

/** Stardust along the launches of a way that is known to work, this far apart. A big distance leaves one speck for each launch. */
export function alongWay(level: LevelData, way: Array<Launch | Go>, gap: number): Vec[] {
  const dust: Vec[] = [];
  let r = new Round({ ...level, dust: [] });
  for (const step of way) {
    if (Array.isArray(step)) {
      const ready = r.clone();
      ready.pick(ready.queue.findIndex((kind) => typeOf(kind, level).id === step[0]));
      const line = flightOf(ready, assist(ready.stage, { angle: step[1], speed: speedOf(step[2]) }, ready.queue[0]!), ready.queue[0]!);
      for (let at = 0.1; at < 0.98; at += 0.01) {
        const { x, y } = along(line, at);
        const p = { x: Math.round(x), y: Math.round(y) };
        if (dust.length < 26 && fits(level, p) && dust.every((q) => dist(p, q) >= gap)) dust.push(p);
      }
    }
    r = follow(r, [step]);
  }
  return dust;
}

/** Tries the result by the real rules, on a finer grid. */
export function proof(level: LevelData, dust: Vec[]) {
  const it = { ...level, dust };
  const h = dusty(explore(it, { angles: 70, powers: 40 })!);
  const path = h.shortest((1 << dust.length) - 1);
  if (!path) return null;
  const way = walkPath(it, path).map((s) => s.way);
  const end = follow(new Round(it), way);
  return { path, way, spare: sole(h, (1 << dust.length) - 1, path), least: Math.min(...path.filter((s) => s.how === "launch").map(({ shots }) => shots)), good: end.status === "won" && end.gathered };
}

function main() {
  if (process.argv.includes("--save")) {
    const root = new URL("../levels/", import.meta.url);
    const ways = new URL("perfect.json", root);
    const files = readdirSync(root, { recursive: true }).map(String).filter((p) => /[\\/].+\.json$/.test(p)).map((p) => new URL(p, root));
    for (const line of readFileSync(0, "utf8").split("\n").filter((l) => l.startsWith("{"))) {
      const { name, dust, way } = JSON.parse(line) as { name: string; dust: Vec[]; way: unknown[] };
      const at = files.find((u) => (JSON.parse(readFileSync(u, "utf8")) as LevelFile).name === name)!;
      writeFileSync(at, writeLevel({ ...(JSON.parse(readFileSync(at, "utf8")) as LevelFile), dust }));
      const start = `  ${JSON.stringify(name)}: `;
      writeFileSync(ways, readFileSync(ways, "utf8").split("\n").map((l) => (l.startsWith(start) ? `${start}${JSON.stringify(way)}${l.endsWith(",") ? "," : ""}` : l)).join("\n"));
    }
    return;
  }
  const [name, wish, gap] = process.argv.slice(2).filter((a) => a !== "--json");
  const level = LEVELS.find((l) => l.name === name);
  if (!level?.puzzle) throw new Error(`No puzzle is called ${name}`);
  if (wish === "known") {
    const way = JSON.parse(readFileSync(new URL("../levels/perfect.json", import.meta.url), "utf8"))[name!] as Array<Launch | Go>;
    const dust = alongWay(level, way, Number(gap ?? 46));
    const end = follow(new Round({ ...level, dust }), way);
    const p = end.status === "won" && end.gathered ? proof(level, dust) : null;
    if (!p) throw new Error(`${name}: the way in perfect.json doesn't pick everything up`);
    console.log(`${name!.padEnd(20)} ${dust.length} specks, ${p.path.length} steps, ${p.spare ? `${p.spare} NOT NEEDED` : "one way"}`);
    if (process.argv.includes("--json")) console.log(JSON.stringify({ name, dust, way }));
    return;
  }
  const bare = { ...level, dust: [] };
  const nodes = explore(bare, COARSE)!;
  const spots = places(level, nodes);
  const trail = wish === "trail";
  const g = dusty(explore({ ...level, dust: spots }, COARSE)!);
  const least = g.shortest(0)!.length;
  const found = trail
    ? judge(g, 0, least)
    : [...(wish ? [Number(wish)] : [least + 4, least + 3, least + 2, least + 1, least])].map((n) => { const f = search(g, spots.length, n, 8000); return f; }).filter((f) => f).sort((a, b) => a!.spare - b!.spare || b!.path.length - a!.path.length)[0];
  if (!found) throw new Error(`${name}: no way`);
  const had = spots.filter((_, i) => found.specks & (1 << i));

  const tries = [trails(level, found.path, had, trail), had];
  let done: { dust: Vec[]; p: NonNullable<ReturnType<typeof proof>> } | null = null;
  for (const dust of tries) {
    const p = dust.length ? proof(level, dust) : null;
    if (p?.good && (!done || p.spare < done.p.spare)) done = { dust, p };
    if (done && !done.p.spare) break;
  }
  if (!done) throw new Error(`${name}: the way found doesn't work by the real rules`);
  console.log(`${name!.padEnd(20)} ${done.dust.length} specks, ${done.p.path.length} steps (${least} without stardust), ${done.p.spare ? `${done.p.spare} NOT NEEDED` : "one way"}, hardest shot ${done.p.least}: ${done.p.path.map((s) => s.label).join(", ")}`);
  if (process.argv.includes("--json")) console.log(JSON.stringify({ name, dust: done.dust, way: done.p.way }));
}

if (process.argv[1]?.endsWith("stardust.ts")) main();
