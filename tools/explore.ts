// Everything that can happen in a puzzle: every order of pups, every place each can land and every way they can get about after that.
import { type MoveKind, allMoves } from "../src/core/moves.ts";
import { typeOf } from "../src/core/pupTypes.ts";
import { Round, restingPoint } from "../src/core/Round.ts";
import { type Shot, pullFor, startFlight, stepFlight } from "../src/core/flight.ts";
import { LAUNCH, PUP, has, isThing, sidesOf } from "../src/core/rules.ts";
import type { Go, Launch } from "../src/core/solve.ts";
import type { LevelData, Vec } from "../src/core/types.ts";
import { dustReach } from "../src/core/dust.ts";
import { toSegment } from "../src/core/Stage.ts";

/** Somewhere the next pup can land: a steady shot that gets it there, and how many shots of the grid do. */
interface End { shot: Shot; x: number; y: number; surface: number; shots: number; arcs: Arc[] }
/** Of the shots that end the same way, those that pick up the same stardust: which specks, as bits, the steadiest shot, and how many there are. */
export interface Arc { takes: number; shot: Shot; shots: number }
/** One thing the player can do. Steps with the same label do the same thing. */
export interface Step {
  label: string;
  how: MoveKind | "walk" | "launch";
  surface: number;
  way: Launch | Go;
  /** For a launch: how many shots of the grid end like this. */
  shots: number;
  /** The stardust it can pick up, as bits: one or more choices for a launch, and always one for anything else. */
  arcs: Arc[];
  /** The way a pup gets about takes it. */
  path?: Vec[];
  /** The key of the state it leads to. */
  to: string;
  /** That state without the stardust, where that is part of it. */
  base?: string;
}
/** A state of the puzzle, with everything that can be done from there. */
export interface Node { round: Round; key: string; won: boolean; steps: Step[] }

export interface Options {
  /** What pups can't do, for checking that a puzzle needs it. */
  without?: string;
  /** Also have pups walk to the ends of their ledges, which players hardly ever need to do. */
  walk?: boolean;
  /** Only do steps with these labels, to see quickly whether a plan works. */
  only?: Set<string>;
  /** Give up past this many states. */
  most?: number;
  /** How fine the grid of shots is. */
  angles?: number;
  powers?: number;
}

const near = (n: number, to: number) => Math.round(n / to);
const [CELL, COLS, ROWS] = [12, 60, 100];
/** The furthest a pup flies in one step. */
const REACH = LAUNCH.MAX_SPEED + 2;

/** Every different place the next pup can land, with everything where it is now. */
function landings(r: Round, known: Map<string, End[]>, ANGLES: number, POWERS: number): End[] {
  const { level } = r;
  const kind = r.queue[0]!;
  const [goo, line] = [has(kind, "goo"), has(kind, "line")];
  const key = [kind.special, kind.color % 2, JSON.stringify(r.surfaces.map((s) => [s.slid, s.full, s.railed && near(s.railed, 0.03), s.stuck && [near(s.x, 6), near(s.y, 6)]]))].join("|");
  const old = known.get(key);
  if (old) return old;
  // Which surfaces are near each part of the level, so that a flight only has to look at those
  const { surfaces } = r;
  const close: Array<typeof surfaces> = Array.from({ length: COLS * ROWS }, () => []);
  const slack = PUP.RADIUS + 8 + CELL + REACH;
  surfaces.forEach((s) => {
    const [hw, hh] = [(s.width ?? 2 * (s.radius ?? 50)) / 2 + slack, (s.height ?? 2 * (s.radius ?? 10)) / 2 + slack];
    for (let c = Math.max(0, Math.floor((s.x - hw) / CELL)); c <= Math.min(COLS - 1, (s.x + hw) / CELL); c++) {
      for (let w = Math.max(0, Math.floor((s.y - hh) / CELL)); w <= Math.min(ROWS - 1, (s.y + hh) / CELL); w++) close[w * COLS + c]!.push(s);
    }
  });
  const places = new Map<string, End & { best: number }>();
  const grid: Array<Array<{ place: string; takes: number; end: Omit<End, "shots" | "arcs"> } | null>> = [];
  const [specks, reach] = [r.specks, dustReach(level)];
  const stage = r.stage.clone();
  stage.surfaces = surfaces;
  const [left, right] = sidesOf(level);
  const plain = !level.holes && !level.wormholes && !level.magnets?.length && !level.gust && !surfaces.some((s) => s.pull || s.ice);
  for (let a = 0; a <= ANGLES; a++) {
    const row: (typeof grid)[number] = [];
    for (let p = 0; p <= POWERS; p++) {
      const shot = {
        angle: LAUNCH.MIN_ANGLE + ((LAUNCH.MAX_ANGLE - LAUNCH.MIN_ANGLE) * a) / ANGLES,
        speed: LAUNCH.MIN_SPEED + ((LAUNCH.MAX_SPEED - LAUNCH.MIN_SPEED) * p) / POWERS,
      };
      // Nothing moves between launches, so the stage doesn't have to
      const f = startFlight(level.launcher, shot, kind);
      let e;
      let takes = 0;
      const was = { x: 0, y: 0 };
      do {
        [was.x, was.y] = [f.x, f.y];
        if (plain) {
          // All it could touch in one step
          const far = Math.hypot(f.vx, f.vy) + 1;
          const at = Math.floor(f.y / CELL) * COLS + Math.floor(f.x / CELL);
          stage.surfaces = far <= REACH && f.x > left && f.x < right && f.y > 0 ? close[at] ?? [] : f.y < 200 ? [] : surfaces;
        }
        e = stepFlight(f, stage);
        if (e?.type !== "warp") for (let i = 0; i < specks.length; i++) if (toSegment(specks[i]!, was, f) < reach) takes |= 1 << i;
      } while (e?.type !== "land" && e?.type !== "miss");
      const surface = e.type === "land" ? surfaces.indexOf(stage.surfaces[e.surface]!) : -1;
      if (surface < 0 || surfaces[surface]!.type === "home" || (line && surfaces[surface]!.type !== "platform")) {
        row.push(null);
        continue;
      }
      const { x, y } = f;
      const at = goo ? { x, y } : line ? { x: surfaces[surface]!.x + Math.sign(x - surfaces[surface]!.x || 1) * 40, y: surfaces[surface]!.y } : restingPoint(surfaces[surface]!, x, y);
      row.push({ place: [surface, near(at.x, goo ? 60 : 20), near(at.y, 20)].join(), takes, end: { shot, x, y, surface } });
    }
    grid.push(row);
  }
  grid.forEach((row, a) => row.forEach((it, p) => {
    if (!it) return;
    const steady = [grid[a - 1]?.[p], grid[a + 1]?.[p], row[p - 1], row[p + 1]].filter((n) => n?.place === it.place).length;
    const was = places.get(it.place);
    if (!was) places.set(it.place, { ...it.end, shots: 1, arcs: [], best: steady });
    else if (steady > was.best) places.set(it.place, { ...it.end, shots: was.shots + 1, arcs: was.arcs, best: steady });
    else was.shots++;
    const now = places.get(it.place)! as { arcs: Array<Arc & { best?: number }> };
    const same = [grid[a - 1]?.[p], grid[a + 1]?.[p], row[p - 1], row[p + 1]].filter((n) => n?.place === it.place && n.takes === it.takes).length;
    const arc = now.arcs.find(({ takes }) => takes === it.takes);
    if (!arc) now.arcs.push({ takes: it.takes, shot: it.end.shot, shots: 1, best: same });
    else {
      arc.shots++;
      if (same > arc.best!) Object.assign(arc, { shot: it.end.shot, best: same });
    }
  }));
  known.set(key, [...places.values()]);
  return known.get(key)!;
}

/** Wait until everything has come to rest. */
function rest(c: Round): Round {
  // Pups can start to walk once things have come to rest, and set magnets going again
  for (let still = 0, t = 0; still < 31 && t < 900 && c.status === "playing"; t++) {
    c.tick(false);
    still = c.stage.sliding ? 0 : still + 1;
  }
  return c;
}

const keyOf = (r: Round): string => (r.status === "won" ? "won" : JSON.stringify([
  r.queue.map((kind) => typeOf(kind, r.level).id).sort(),
  r.pups.map((p) => [p.surface, p.id < 0 || p.stray ? "" : typeOf(p.kind, r.level).id, near(p.x, 12), near(p.y, 12), p.dangles ? 1 : 0].join()).sort(),
  r.surfaces.map((s) => [s.slid, s.railed && near(s.railed, 0.1), s.stuck && [near(s.x, 12), near(s.y, 12)]]),
]));

/** Everything that can be done in a state. */
type Doing = Omit<Step, "to"> & { does(): Round };
function* doings(r: Round, known: Map<string, End[]>, { without, only, walk, angles = 70, powers = 40 }: Options): Generator<Doing> {
  const { level } = r;
  const nameOf = (id: number) => typeOf(r.pup(id).kind, level).id;
  const kinds = new Set<string>();
  for (const [pick, kind] of r.queue.entries()) {
    const type = typeOf(kind, level).id;
    if (kinds.has(type) || type === without) continue;
    kinds.add(type);
    const ready = r.clone();
    ready.pick(pick);
    for (const { shot, x, y, surface, shots, arcs } of landings(ready, known, angles, powers)) {
      if (only && !only.has(`${type}@${surface}`)) continue;
      const does = () => {
        const c = ready.clone();
        const sent = c.launch();
        if (isThing(sent)) c.set(sent, x, y, surface);
        else c.land(x, y, surface, sent);
        return c;
      };
      yield { label: `${type}@${surface}`, how: "launch", surface, shots, arcs, way: [type, +shot.angle.toFixed(3), Math.round(pullFor(shot.speed))], does };
    }
  }
  if (walk) {
    for (const { id, surface, stray, dangles } of r.pups) {
      const { x, width = 0, type } = r.surfaces[surface]!;
      if (stray || dangles !== undefined || type !== "platform" || width < 40) continue;
      for (const to of [-0.5, 0, 0.5]) {
        const does = () => {
          const c = r.clone();
          c.drag(id, { x: x + to * width, y: 0 });
          c.drop();
          return c;
        };
        yield { label: `${nameOf(id)} walk@${surface}`, how: "walk", surface, shots: 0, arcs: [], way: { id, to: surface, x: Math.round(x + to * width), how: "walk" }, does };
      }
    }
  }
  for (const { id, move } of allMoves(r)) {
    if (move.kind === without || (only && !only.has(`${nameOf(id)} ${move.kind}@${move.surface}`))) continue;
    const does = () => {
      const c = r.clone();
      c.go(id, move);
      return c;
    };
    const { x } = r.surfaces[r.pup(id).surface]!;
    const side = move.path[1]!.x < x ? -1 : 1;
    const way: Go = move.kind === "fall" ? { id, how: "fall" } : move.kind === "hang" || (move.kind === "drop" && r.surfaces[r.pup(id).surface]!.type === "platform") ? { id, side, how: move.kind } : { id, to: move.surface, x: Math.round(move.at.x), how: move.kind };
    yield { label: `${nameOf(id)} ${move.kind}@${move.surface}`, how: move.kind, surface: move.surface, shots: 0, arcs: [], path: move.path, way, does };
  }
}

/** Three stars take the fewest pups, so the ones to spare at the end of the line stay out of it. */
const fewest = (level: LevelData): LevelData => ({ ...level, helmets: Math.min(level.helmets, level.par) });

/** The stardust picked up in a round, as bits. */
export const bits = (dust: Iterable<number>) => [...dust].reduce((all, i) => all | (1 << i), 0);

/** Every state a puzzle can get into, from the start on, or null if there are too many. What stardust is left is not part of a state: `withDust` in measure.ts adds it. */
export function explore(given: LevelData, options: Options = {}): Map<string, Node> | null {
  const level = fewest(given);
  const how = { walk: level.surfaces.some((s) => s.rail), ...options };
  const known = new Map<string, End[]>();
  const start = rest(new Round(level));
  const nodes = new Map<string, Node>();
  const open: Node[] = [];
  const add = (round: Round): string => {
    const key = nodes.size ? keyOf(round) : "start";
    if (!nodes.has(key)) {
      const node = { round, key, won: round.status === "won", steps: [] };
      nodes.set(key, node);
      if (!node.won) open.push(node);
    }
    return key;
  };
  add(start);
  for (let node = open.shift(); node; node = open.shift()) {
    if (nodes.size > (how.most ?? 60000)) return null;
    for (const { does, ...step } of doings(node.round, known, how)) {
      const next = rest(does());
      // What pups pass on foot or on a lift comes on top of what one picks up in the air
      const more = bits(next.dust);
      next.dust.clear();
      const arcs = step.arcs.length ? step.arcs.map((arc) => (more & ~arc.takes ? { ...arc, takes: arc.takes | more } : arc)) : [{ takes: more, shot: { angle: 0, speed: 0 }, shots: 0 }];
      node.steps.push({ ...step, arcs, to: add(next) });
    }
  }
  return nodes;
}

/** How many steps each state is from being solved. Those that can't be any more are left out. */
export function distances(nodes: Map<string, Node>): Map<string, number> {
  const before = new Map<string, string[]>();
  for (const { key, steps } of nodes.values()) for (const { to } of steps) before.set(to, [...(before.get(to) ?? []), key]);
  const far = new Map<string, number>(nodes.has("won") ? [["won", 0]] : []);
  for (const [key, n] of far) for (const from of before.get(key) ?? []) if (!far.has(from)) far.set(from, n + 1);
  return far;
}

/** How different two states are: a little when pups only stand somewhere else on the same ledges, and 100 or more otherwise. */
function apart(a: string, b: string): number {
  if (a === b) return 0;
  const [m, n] = [a, b].map((key) => key.split(/[^\w.-]+/)) as [string[], string[]];
  return m.length !== n.length ? 100 : m.reduce((sum, x, i) => sum + (x === n[i] ? 0 : Math.abs(Number(x) - Number(n[i])) <= 2 ? 1 : 100), 0);
}

/**
 * Does the steps of a path one after the other. Different ways to a state can give its pups other ids, so each step
 * is looked up again by what it leads to. Gives the steps as they really go, and whose each of them is.
 */
export function walkPath(given: LevelData, path: Step[], options: Options = {}): Array<{ way: Launch | Go; pup: number; round: Round }> {
  const level = fewest(given);
  const known = new Map<string, End[]>();
  const how = { walk: path.some((s) => s.how === "walk"), ...options };
  let r = rest(new Round(level));
  return path.map((step) => {
    let best: { off: number; next: Round; way: Launch | Go } | null = null;
    for (const { does, label, way: first } of doings(r, known, { ...how, only: new Set([step.label]) })) {
      if (label !== step.label) continue;
      const next = rest(does());
      const off = apart(keyOf(next), step.to);
      if (!best || off < best.off) best = { off, next, way: first };
      if (!off) break;
    }
    if (best && best.off < 100) {
      const { next, way: first } = best;
      // With stardust to pick up, it matters how a pup gets there
      const arc = step.arcs[0]!;
      const way: Launch | Go = Array.isArray(first) && step.arcs.length === 1 ? [first[0], +arc.shot.angle.toFixed(3), Math.round(pullFor(arc.shot.speed))] : first;
      const round = r;
      const pup = Array.isArray(way) ? Math.max(...next.pups.map(({ id }) => id)) : way.id;
      r = next;
      return { way, pup, round };
    }
    throw new Error(`${level.name}: ${step.label} can't be done again`);
  });
}
