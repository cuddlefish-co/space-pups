import Phaser from "phaser";
import type { Vec } from "../core/types.ts";
import { REACH } from "../core/rules.ts";
import { dist, onLadder } from "../core/Round.ts";
import { COLORS } from "./theme.ts";

/** Half as wide as it is, and how far apart its rungs are. */
const HALF = 8;
const RUNGS = 13;
/** How far it goes on above where the first pup holds on. */
const ABOVE = 12;

/** The way home, from its top to the ground, standing behind everything else in a level. */
export function drawLadder(g: Phaser.GameObjects.Graphics, ladder: Vec[]) {
  const [first, second] = ladder as [Vec, Vec];
  const long = Math.hypot(second.x - first.x, second.y - first.y);
  const line = [{ x: first.x + ((first.x - second.x) / long) * ABOVE, y: first.y + ((first.y - second.y) / long) * ABOVE }, ...ladder.slice(1)];
  // Sideways from each point, halfway between the pieces that meet there, so that the rails join up
  const turns = line.slice(1).map((b, i) => Math.atan2(b.y - line[i]!.y, b.x - line[i]!.x));
  const rail = (side: number) => line.map((p, i) => {
    const [a, b] = [turns[Math.max(0, i - 1)]!, turns[Math.min(turns.length - 1, i)]!];
    const wide = HALF / Math.cos((b - a) / 2);
    return { x: p.x - Math.sin((a + b) / 2) * wide * side, y: p.y + Math.cos((a + b) / 2) * wide * side };
  });
  const rails = [rail(-1), rail(1)] as const;
  const stroke = (points: Vec[], wide: number, color: number) => {
    g.lineStyle(wide, color).strokePoints(points.map(({ x, y }) => new Phaser.Math.Vector2(x, y)));
    for (const { x, y } of points) g.fillStyle(color).fillCircle(x, y, wide / 2);
  };
  line.slice(1).forEach((_, i) => {
    const [a, b, c, d] = [rails[0][i]!, rails[1][i]!, rails[0][i + 1]!, rails[1][i + 1]!];
    const n = Math.max(1, Math.round(Math.hypot(line[i + 1]!.x - line[i]!.x, line[i + 1]!.y - line[i]!.y) / RUNGS));
    for (let k = i ? 0 : 1; k < n; k++) {
      const at = (p: Vec, q: Vec) => ({ x: p.x + ((q.x - p.x) * k) / n, y: p.y + ((q.y - p.y) * k) / n });
      const [p, q] = [at(a, c), at(b, d)];
      g.lineStyle(4.2, COLORS.SPACE).lineBetween(p.x, p.y + 1, q.x, q.y + 1);
      g.lineStyle(2.6, COLORS.PLATFORM_TOP).lineBetween(p.x, p.y, q.x, q.y);
    }
  });
  for (const points of rails) {
    stroke(points, 5.4, COLORS.SPACE);
    stroke(points, 4, COLORS.PLATFORM);
    stroke(points, 1.6, COLORS.PLATFORM_TOP);
    // A lamp on each end, to find the way
    g.fillStyle(COLORS.ORIGIN, 0.25).fillCircle(points[0]!.x, points[0]!.y, 6).fillStyle(COLORS.ORIGIN).fillCircle(points[0]!.x, points[0]!.y, 2.8);
  }
}

/** Dots all round the ladder, as far away as a pup can be and still hold on to it. They stop above the crowd on the ground. */
export function reachOfLadder(ladder: Vec[]): Vec[] {
  const dots = ladder.slice(1).flatMap((b, i) => {
    const a = ladder[i]!;
    const [long, turn] = [Math.hypot(b.x - a.x, b.y - a.y), Math.atan2(b.y - a.y, b.x - a.x)];
    const sides = [-1, 1].flatMap((side) => Array.from({ length: Math.floor(long / 9) + 1 }, (_, k) => ({ x: a.x + Math.cos(turn) * k * 9 - Math.sin(turn) * REACH * side, y: a.y + Math.sin(turn) * k * 9 + Math.cos(turn) * REACH * side })));
    const round = Array.from({ length: 46 }, (_, k) => ({ x: a.x + Math.cos((k / 23) * Math.PI) * REACH, y: a.y + Math.sin((k / 23) * Math.PI) * REACH }));
    return [...sides, ...round];
  });
  return dots.filter((p) => p.y < LOW && dist(onLadder(ladder, p), p) > REACH - 0.5);
}

/** Lower down than this nobody looks for it. */
const LOW = 940;
