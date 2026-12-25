import type { LevelData, Vec } from "./types.ts";
import { Stage } from "./Stage.ts";
import { sidesOf, under } from "./rules.ts";
import { startFlight, stepFlight } from "./flight.ts";

const SPECKS = 5;
/** How close a baby must pass to pick a speck up. */
export const DUST_REACH = 30;
/** The same for everybody else, since stardust shows them the way and it has to be clear which way picks it up. */
export const PUZZLE_REACH = 20;
export const dustReach = ({ specials }: Pick<LevelData, "specials">) => (specials?.includes("baby") ? DUST_REACH : PUZZLE_REACH);
const known = new WeakMap<LevelData, { specks: Vec[]; parcel: Vec | null }>();

/**
 * Where stardust floats in a level. Specks sit on the paths of launches that
 * land somewhere, spread from the lowest landing to the highest, so all of them can
 * be reached from the slingshot.
 */
export const specksFor = (level: LevelData): Vec[] => places(level).specks;
/** Where the item hidden in a level floats, about half way up it. */
export const parcelFor = (level: LevelData): Vec | null => places(level).parcel;

function places(level: LevelData): { specks: Vec[]; parcel: Vec | null } {
  const before = known.get(level);
  if (before) return before;
  // In puzzles each speck has a place of its own: see tools/stardust.ts
  if (level.puzzle) return { specks: level.dust ?? [], parcel: null };

  const paths: Array<{ end: number; path: Vec[] }> = [];
  for (let deg = -165; deg <= -15; deg += 5) {
    for (let speed = 6; speed <= 22; speed += 1) {
      const stage = new Stage(level);
      const f = startFlight(level.launcher, { angle: (deg * Math.PI) / 180, speed });
      const path: Vec[] = [];
      for (;;) {
        stage.tick();
        const event = stepFlight(f, stage);
        if (event?.type === "miss") break;
        path.push({ x: f.x, y: f.y });
        if (event?.type !== "land") continue;
        if (level.surfaces[event.surface]!.type !== "home") paths.push({ end: -f.y, path });
        break;
      }
    }
  }
  paths.sort((a, b) => a.end - b.end);

  const [left, right] = sidesOf(level);
  const top = under(level, 230);
  const specks: Vec[] = [];
  const fits = (p: Vec, apart: number) =>
    p.x > left + 30 && p.x < right - 30 && p.y > top && p.y < 940
    && level.goals.every((g) => Math.hypot(p.x - g.x, p.y - g.y) > 60)
    && specks.every((q) => Math.hypot(p.x - q.x, p.y - q.y) > apart)
    && level.surfaces.every((s) => {
      const [hw, hh] = s.type === "asteroid" ? [s.radius ?? 40, s.radius ?? 40] : [(s.width ?? 100) / 2, (s.height ?? 20) / 2];
      return Math.abs(p.x - s.x) > hw + 24 || Math.abs(p.y - s.y) > hh + 24;
    });
  for (const apart of [110, 70, 40]) {
    for (let i = 0; i < SPECKS && specks.length < SPECKS; i++) {
      const from = Math.floor((i / SPECKS) * paths.length);
      const to = Math.floor(((i + 1) / SPECKS) * paths.length);
      const spots = paths.slice(from, to).flatMap(({ path }) => path.slice(Math.floor(path.length * 0.35), Math.floor(path.length * 0.9)));
      const good = spots.filter((p) => fits(p, apart));
      const at = good[Math.floor(good.length * (0.3 + 0.1 * i))];
      if (at) specks.push(at);
    }
  }
  const half = paths.slice(Math.floor(paths.length * 0.4), Math.floor(paths.length * 0.75)).flatMap(({ path }) => path.slice(Math.floor(path.length * 0.4), Math.floor(path.length * 0.9)));
  const free = half.filter((p) => fits(p, 45));
  const all = { specks: level.dust ?? specks, parcel: level.find ? level.parcel ?? free[Math.floor(free.length / 2)] ?? null : null };
  known.set(level, all);
  return all;
}
