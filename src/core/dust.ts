import type { LevelData, Vec } from "./types.ts";
import { Stage } from "./Stage.ts";
import { WORLD } from "./rules.ts";
import { startFlight, stepFlight } from "./flight.ts";

const SPECKS = 5;
/** How close a flying pup must pass to pick a speck up. */
export const DUST_REACH = 30;
const known = new WeakMap<LevelData, Vec[]>();

/**
 * Where stardust floats in a level. Specks sit on the paths of launches that
 * land somewhere, spread from the lowest landing to the highest, so all of them can
 * be reached from the slingshot.
 */
export function specksFor(level: LevelData): Vec[] {
  const before = known.get(level);
  if (before) return before;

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

  const specks: Vec[] = [];
  const fits = (p: Vec, apart: number) =>
    p.x > 30 && p.x < WORLD.WIDTH - 30 && p.y > 230 && p.y < 940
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
  known.set(level, specks);
  return specks;
}
