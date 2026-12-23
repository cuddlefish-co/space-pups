import type { SurfaceDef, Vec } from "../core/types.ts";
import type { LevelFile } from "../core/levelFile.ts";
import { WORLD, hangs } from "../core/rules.ts";
import { toSegment } from "../core/Stage.ts";
import { dist, restingPoint } from "../core/Round.ts";

/** The lists in a level whose items can be placed. */
export const LISTS = ["goals", "sleepers", "surfaces", "holes", "magnets", "wormholes", "beams", "comets"] as const;
export type ListName = (typeof LISTS)[number];

/** One thing in a level. */
export interface Thing {
  list: ListName;
  i: number;
}

/** Something to take hold of: the whole thing, one of its two ends, or a handle that changes it. */
export type Part = "all" | "from" | "to" | "width" | "height" | "radius" | "path";

type Item = Record<string, unknown> & Partial<Vec>;
const items = (file: LevelFile, list: ListName) => (file[list] ?? []) as unknown as Item[];
export const get = (file: LevelFile, { list, i }: Thing) => items(file, list)[i];
export const same = (a: Thing | null, b: Thing | null) => a?.list === b?.list && a?.i === b?.i;

const GRID = 5;
export const snap = (n: number) => Math.round(n / GRID) * GRID;

export interface Kind {
  name: string;
  list: ListName;
  make(at: Vec): unknown;
}

const flat = (more: Partial<SurfaceDef> = {}) => (at: Vec): SurfaceDef => ({ type: "platform", ...at, width: 120, height: 14, ...more });
const line = (at: Vec, half: number) => ({ from: { x: at.x - half, y: at.y }, to: { x: at.x + half, y: at.y } });

/** Everything that can be added, in the order the builder shows it. */
export const KINDS: Kind[] = [
  { name: "Pup to rescue", list: "goals", make: (at) => at },
  { name: "Ship part", list: "goals", make: (at) => ({ ...at, part: "engine" }) },
  { name: "Platform", list: "surfaces", make: flat() },
  { name: "Rock", list: "surfaces", make: (at) => ({ type: "asteroid", ...at, radius: 40 }) },
  { name: "Wall", list: "surfaces", make: (at) => ({ type: "wall", ...at, width: 24, height: 140 }) },
  { name: "Goo", list: "surfaces", make: flat({ sticky: true }) },
  { name: "Ice", list: "surfaces", make: flat({ ice: true }) },
  { name: "Crumbling", list: "surfaces", make: flat({ crumble: true }) },
  { name: "Trampoline", list: "surfaces", make: flat({ bouncy: true, width: 120 }) },
  { name: "Drifting", list: "surfaces", make: flat({ move: { x: 70, y: 0, period: 420 } }) },
  { name: "Vine", list: "surfaces", make: (at) => ({ type: "vine", ...at, height: 180 }) },
  { name: "Rope", list: "surfaces", make: (at) => ({ type: "rope", ...at, height: 180 }) },
  { name: "Heavy rock", list: "surfaces", make: (at) => ({ type: "asteroid", ...at, radius: 42, pull: 0.4 }) },
  { name: "Button", list: "surfaces", make: flat({ width: 70, button: 1 }) },
  { name: "Door", list: "surfaces", make: ({ y }) => ({ type: "wall", x: WORLD.WIDTH / 2, y, width: WORLD.WIDTH + 40, height: 24, door: 1 }) },
  { name: "Black hole", list: "holes", make: (at) => ({ ...at, radius: 24, pull: 0.4 }) },
  { name: "Wormholes", list: "wormholes", make: ({ x, y }) => [{ x: x - 80, y }, { x: x + 80, y: y - 100 }] },
  { name: "Magnet", list: "magnets", make: (at) => ({ ...at, color: 0, pull: 0.35 }) },
  { name: "Tickle beam", list: "beams", make: (at) => line(at, 120) },
  { name: "Comet", list: "comets", make: ({ y }) => ({ from: { x: -60, y: y + 70 }, to: { x: WORLD.WIDTH + 60, y: y - 70 }, period: 300, travel: 150 }) },
  { name: "Helper pup", list: "sleepers", make: (at) => at },
];

/** Both ends of a wormhole, a beam or a comet's path. Null for things in one place. */
export function ends(file: LevelFile, thing: Thing): [Vec, Vec] | null {
  const item = get(file, thing);
  if (!item) return null;
  if (thing.list === "wormholes") return item as unknown as [Vec, Vec];
  return item.from ? [item.from as Vec, item.to as Vec] : null;
}

/** Handles that show on the selected thing. */
export function handles(file: LevelFile, thing: Thing): Array<{ part: Part; at: Vec }> {
  const both = ends(file, thing);
  if (both) return [{ part: "from", at: both[0] }, { part: "to", at: both[1] }];
  const item = get(file, thing) as unknown as SurfaceDef | undefined;
  if (!item) return [];
  const found: Array<{ part: Part; at: Vec }> = [];
  const { x, y, radius, width, height, move } = item;
  if (radius) found.push({ part: "radius", at: { x: x + radius, y } });
  if (width) found.push({ part: "width", at: { x: Math.min(WORLD.WIDTH - 12, x + width / 2), y } });
  if (item.type === "wall" || hangs(item)) found.push({ part: "height", at: { x, y: y + (height ?? 20) / 2 } });
  if (move) found.push({ part: "path", at: { x: x + move.x, y: y + move.y } });
  return found;
}

/** What is under a point: a handle of the selected thing first, then whatever is in front. */
export function under(file: LevelFile, p: Vec, chosen: Thing | null, slack: number): { thing: Thing; part: Part } | null {
  if (chosen) {
    const handle = handles(file, chosen).map((h) => ({ ...h, d: dist(h.at, p) })).filter((h) => h.d < slack).sort((a, b) => a.d - b.d)[0];
    if (handle) return { thing: chosen, part: handle.part };
  }
  for (const list of LISTS) {
    for (let i = items(file, list).length - 1; i >= 0; i--) {
      const thing = { list, i };
      const both = ends(file, thing);
      if (both) {
        const end = both.findIndex((at) => dist(at, p) < slack + 6);
        if (end >= 0) return { thing, part: end ? "to" : "from" };
        if (list !== "wormholes" && toSegment(p, ...both) < slack * 0.6) return { thing, part: "all" };
        continue;
      }
      const s = get(file, thing) as unknown as SurfaceDef;
      const inside = s.width || s.height
        ? Math.abs(p.x - s.x) < (s.width ? s.width / 2 + 4 : slack * 0.8) && Math.abs(p.y - s.y) < Math.max(slack * 0.8, (s.height ?? 20) / 2 + 4)
        : dist(s, p) < (s.radius ?? 24) + 4;
      if (inside) return { thing, part: "all" };
    }
  }
  return null;
}

/** Pups to rescue and helpers sitting on a surface, which go where it goes. */
export function riders(file: LevelFile, { list, i }: Thing): Thing[] {
  if (list !== "surfaces") return [];
  const s = file.surfaces[i]!;
  return (["goals", "sleepers"] as const).flatMap((kind) => (file[kind] ?? []).flatMap((at, n) => (dist(restingPoint(s, at.x, at.y - 1), at) < 3 ? [{ list: kind, i: n }] : [])));
}

/** Pups settle on a surface when they are put close to one. */
function settle(file: LevelFile, at: Vec): Vec {
  const near = file.surfaces
    .filter((s) => s.type !== "wall")
    .map((s) => restingPoint(s, at.x, s.type === "platform" ? s.y - 30 : at.y))
    .map((rest) => ({ rest, d: dist(rest, at) }))
    .sort((a, b) => a.d - b.d)[0];
  if (!near || near.d > 34) return at;
  return { x: Math.round(near.rest.x * 10) / 10, y: Math.round(near.rest.y * 10) / 10 };
}

/** Take hold of a part and bring it to a point. `grip` is how far from its middle it was picked up. */
export function pull(file: LevelFile, thing: Thing, part: Part, to: Vec, grip: Vec) {
  const p = { x: snap(to.x - grip.x), y: snap(to.y - grip.y) };
  const both = ends(file, thing);
  if (both) {
    if (part === "from") Object.assign(both[0], p);
    else if (part === "to") Object.assign(both[1], p);
    else {
      const d = { x: p.x - both[0].x, y: p.y - both[0].y };
      for (const at of both) Object.assign(at, { x: at.x + d.x, y: at.y + d.y });
    }
    return;
  }
  const item = get(file, thing) as unknown as SurfaceDef;
  if (part === "radius") item.radius = Math.max(15, Math.min(160, snap(to.x - item.x)));
  else if (part === "width") item.width = Math.max(20, Math.min(WORLD.WIDTH + 40, snap((to.x - item.x) * 2)));
  else if (part === "height") item.height = Math.max(20, Math.min(WORLD.HEIGHT, snap((to.y - item.y) * 2)));
  else if (part === "path") Object.assign(item.move!, { x: snap(to.x - item.x), y: snap(to.y - item.y) });
  else if (thing.list === "goals" || thing.list === "sleepers") Object.assign(item, settle(file, p));
  else {
    const carried = riders(file, thing).map((r) => get(file, r) as unknown as Vec);
    for (const c of carried) Object.assign(c, { x: c.x + p.x - item.x, y: c.y + p.y - item.y });
    Object.assign(item, p);
  }
}

/** The point a whole thing is held by. */
export const middle = (file: LevelFile, thing: Thing): Vec => ends(file, thing)?.[0] ?? (get(file, thing) as unknown as Vec);

export function nudge(file: LevelFile, thing: Thing, dx: number, dy: number) {
  const at = middle(file, thing);
  pull(file, thing, "all", { x: at.x + dx, y: at.y + dy }, { x: 0, y: 0 });
}

export function add(file: LevelFile, kind: Kind, at: Vec): Thing {
  return insert(file, kind.list, kind.make(kind.list === "goals" || kind.list === "sleepers" ? settle(file, { x: snap(at.x), y: snap(at.y) }) : { x: snap(at.x), y: snap(at.y) }));
}

function insert(file: LevelFile, list: ListName, item: unknown): Thing {
  const all = [...items(file, list), item];
  Object.assign(file, { [list]: all });
  return { list, i: all.length - 1 };
}

export function copy(file: LevelFile, thing: Thing): Thing {
  const made = insert(file, thing.list, structuredClone(get(file, thing)));
  nudge(file, made, 30, 40);
  return made;
}

export function remove(file: LevelFile, { list, i }: Thing) {
  const left = items(file, list).filter((_, n) => n !== i);
  Object.assign(file, { [list]: left.length || list === "goals" || list === "surfaces" ? left : undefined });
}
