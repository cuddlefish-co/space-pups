// How hard a puzzle is, from everything that can happen in it. README.md, "How hard is it?", says what the numbers mean.
import { type Node, type Options, type Step, distances, explore, walkPath } from "./explore.ts";
import { merge } from "./dusty.ts";
import type { Go, Launch } from "../src/core/solve.ts";
import type { LevelData } from "../src/core/types.ts";

export interface Difficulty {
  /** Everything together. */
  score: number;
  /** The fewest steps that solve it: launches, and what pups do after that. */
  steps: number;
  /** How many things in the level have to be used: scales, buttons and plates, each way of getting about, and every pup to find after the first. */
  parts: number;
  /** How many times in a row one pup has to wait for what another one does, where going too soon is possible and spoils it, or has to be made up for. 0 means that nothing can be done in the wrong order. */
  order: number;
  /** How unlikely it is to solve it by doing just anything, as a number of coin flips. */
  luck: number;
  /** From 0 to 1: how small the hardest landing is to hit. */
  aim: number;
  /** One of the shortest ways to solve it. */
  path: Step[];
  /** The same as `levels/perfect.json` has it. */
  way: Array<Launch | Go>;
  /** Which steps of it have to come before which. */
  before: Array<[number, number]>;
  /** Those of them that the player can get wrong. */
  traps: Array<[number, number]>;
  states: number;
  /** The share of states it can still be solved from. */
  open: number;
}

/** The states of a puzzle with the stardust taken so far, up to solving it with all of it: that is what three stars take. */
function withDust(nodes: Map<string, Node>, specks: number): Map<string, Node> {
  if (!specks) return nodes;
  const all = new Map<string, Node>();
  const open: Array<[base: Node, had: number, node: Node]> = [];
  const add = (key: string, had: number): string => {
    const id = key === "start" && !had ? key : key === "won" ? (had === specks ? key : "won too soon") : `${key}|${had}`;
    if (!all.has(id)) {
      const base = nodes.get(key)!;
      const node: Node = { round: base.round, key: id, won: id === "won", steps: [] };
      all.set(id, node);
      if (key !== "won") open.push([base, had, node]);
    }
    return id;
  };
  add("start", 0);
  for (let next = open.pop(); next; next = open.pop()) {
    const [base, had, node] = next;
    for (const step of base.steps) for (const arc of merge(step.arcs, specks & ~had)) node.steps.push({ ...step, shots: arc.shots, arcs: [arc], base: step.to, to: add(step.to, had | arc.takes) });
  }
  return all;
}

/** With more stardust than this there are too many states to go through. */
const MOST = 7;

/** Only some of the specks if there are many: of those that the same launches pick up together, the one that is hardest to get stands for all. */
function thin(nodes: Map<string, Node>, specks: number, most: number): number {
  const bits = Array.from({ length: 31 }, (_, i) => 1 << i).filter((b) => specks & b);
  const [alone, both] = [new Map<number, number>(), new Map<number, number>()];
  for (const { steps } of nodes.values()) for (const { arcs } of steps) for (const { takes, shots } of arcs) {
    const had = bits.filter((b) => takes & b);
    for (const b of had) alone.set(b, (alone.get(b) ?? 0) + Math.max(1, shots));
    for (const a of had) for (const b of had) if (a < b) both.set(a | b, (both.get(a | b) ?? 0) + Math.max(1, shots));
  }
  while (bits.length > most) {
    let best = { like: -1, drop: 0 };
    for (const a of bits) for (const b of bits) if (a < b) {
      const [m, n] = [alone.get(a) ?? 0, alone.get(b) ?? 0];
      const like = (both.get(a | b) ?? 0) / Math.max(1, Math.min(m, n));
      if (like > best.like) best = { like, drop: m > n ? a : b };
    }
    bits.splice(bits.indexOf(best.drop), 1);
  }
  return bits.reduce((all, b) => all | b, 0);
}

/** The steps with a different label each. Which end of a ledge a pup lands on hardly ever matters. */
const choices = (node: Node) => {
  const all = new Map<string, Step[]>();
  for (const s of node.steps) if (s.to !== node.key) all.set(s.label, [...(all.get(s.label) ?? []), s]);
  return [...all.values()];
};

/** The chance to solve it within so many steps by picking any of them. */
function chance(nodes: Map<string, Node>, steps: number): number {
  let now = new Map([["start", 1]]);
  for (let i = 0; i < steps; i++) {
    const next = new Map<string, number>();
    for (const [key, p] of now) {
      const all = key === "won" ? [] : choices(nodes.get(key)!);
      if (!all.length) next.set(key, (next.get(key) ?? 0) + p);
      for (const same of all) for (const { to } of same) next.set(to, (next.get(to) ?? 0) + p / all.length / same.length);
    }
    now = next;
  }
  return now.get("won") ?? 0;
}

/** Which steps of a way to solve it always come before which, in whatever order it is done, and which of those can be done too soon, which is of no use: either there is no way to solve it any more, or something has to be done over. */
function needs(nodes: Map<string, Node>, path: Step[], far: Map<string, number>): Pick<Difficulty, "before" | "traps"> {
  const all = path.map((_, i) => i);
  type At = { key: string; left: number[]; next: At[]; live: boolean };
  const seen = new Map<string, At>();
  const visit = (key: string, left: number[]): At => {
    const id = `${left}|${key}`;
    const old = seen.get(id);
    if (old) return old;
    const at: At = { key, left, next: [], live: key === "won" };
    seen.set(id, at);
    if (key === "won") return at;
    const steps = nodes.get(key)!.steps;
    // Steps that do the same thing can be swapped, so the first of them always goes first
    for (const i of left.filter((n) => !left.some((m) => m < n && path[m]!.label === path[n]!.label))) {
      for (const s of steps) if (s.label === path[i]!.label && s.to !== key) at.next.push(visit(s.to, left.filter((n) => n !== i)));
    }
    at.live = at.next.some(({ live }) => live);
    return at;
  };
  visit("start", all);
  const spoils = new Set<string>();
  for (const { key, left } of seen.values()) {
    if (key === "won" || !far.has(key)) continue;
    for (const j of left) if (nodes.get(key)!.steps.some((s) => s.label === path[j]!.label && (far.get(s.to) ?? Infinity) >= far.get(key)!)) for (const i of left) spoils.add(`${i},${j}`);
  }
  const live = [...seen.values()].filter((at) => at.live);
  const before = all.flatMap((i) => all.filter((j) => i !== j && path[i]!.label !== path[j]!.label && !live.some(({ left }) => left.includes(i) && !left.includes(j))).map((j): [number, number] => [i, j]));
  return { before, traps: before.filter(([i, j]) => spoils.has(`${i},${j}`)) };
}

/** Measures a puzzle, or null if it can't be solved. With stardust in it, that means with all of it, or with only these specks, as bits. */
export function measure(level: LevelData, how: Options = {}, plain = explore(level, how), specks = 2 ** (level.dust?.length ?? 0) - 1): Difficulty | null {
  if (!plain) return null;
  const nodes = withDust(plain, thin(plain, specks, plain.size > 2000 ? MOST - 2 : MOST));
  const far = distances(nodes);
  const steps = far.get("start");
  if (steps === undefined) return null;
  const path: Step[] = [];
  for (let key = "start"; key !== "won";) {
    // Of the ways that are as short, the one with the biggest landings
    const step = nodes.get(key)!.steps.filter(({ to }) => far.get(to) === far.get(key)! - 1).sort((a, b) => b.shots - a.shots)[0]!;
    path.push(step);
    key = step.to;
  }
  const { before, traps } = needs(nodes, path, far);
  const done = walkPath(level, path.map((s) => ({ ...s, to: s.base ?? s.to })), how);
  // The longest run of steps that each have to wait for the one before, counting only where it goes from one pup to another
  const runs: number[] = [];
  path.forEach((_, j) => runs.push(Math.max(0, ...before.filter(([, b]) => b === j).map(([a]) => (runs[a] ?? 0) + Number(done[a]!.pup !== done[j]!.pup && traps.some(([c, d]) => c === a && d === j))))));
  const order = Math.max(...runs);
  const pads = new Set<number>();
  for (let key = "start", i = 0; i <= path.length; i++) {
    for (const id of nodes.get(key)!.round.stage.pressed) pads.add(id);
    if (i < path.length) key = path[i]!.to;
  }
  const ways = new Set(path.filter((s) => s.how !== "launch").map(({ how: h }) => (h === "fall" ? "hang" : h)));
  const parts = pads.size + ways.size + level.goals.length - 1;
  const luck = -Math.log2(Math.max(1e-12, chance(nodes, steps * 2)));
  const least = Math.min(...path.filter((s) => s.how === "launch").map(({ shots }) => shots));
  const aim = Math.max(0, Math.min(1, 1 - Math.log2(least) / 7));
  return { score: Math.round(4 * order + 2 * parts + steps + luck / 2 + aim), steps, parts, order, luck, aim, path, way: done.map(({ way }) => way), before, traps, states: nodes.size, open: far.size / nodes.size };
}
