import Phaser from "phaser";
import type { Vec } from "../core/types.ts";

/** Blend two colours: 0 gives a, 1 gives b. */
export function mix(a: number, b: number, t: number): number {
  const channel = (shift: number) => {
    const [p, q] = [(a >> shift) & 255, (b >> shift) & 255];
    return Math.round(p + (q - p) * t) << shift;
  };
  return channel(16) | channel(8) | channel(0);
}

/** Every tentacle is drawn this much thinner than its nominal width. */
const SLENDER = 0.64;

/** The line a curved limb follows. Two bends make an S or take it round something. */
export function curved(from: Vec, bend: Vec | readonly [Vec, Vec], to: Vec, steps = 12): Vec[] {
  const curve = (t: number, k: "x" | "y") =>
    "x" in bend
      ? (1 - t) ** 2 * from[k] + 2 * (1 - t) * t * bend[k] + t ** 2 * to[k]
      : (1 - t) ** 3 * from[k] + 3 * (1 - t) ** 2 * t * bend[0][k] + 3 * (1 - t) * t ** 2 * bend[1][k] + t ** 3 * to[k];
  return Array.from({ length: steps + 1 }, (_, i) => ({ x: curve(i / steps, "x"), y: curve(i / steps, "y") }));
}

/**
 * A curved limb that thins towards its tip, with a row of suckers. With a root
 * colour it starts out that colour and fades into its own, so it grows out of
 * the body.
 */
export function drawTentacle(
  g: Phaser.GameObjects.Graphics, from: Vec, bend: Vec | readonly [Vec, Vec], to: Vec,
  color: number, thick: number, thin: number, suckers = false, root = color,
) {
  drawLimb(g, curved(from, bend, to), color, thick, thin, suckers, root);
}

/** The same along any line. */
export function drawLimb(g: Phaser.GameObjects.Graphics, path: Vec[], color: number, thick: number, thin: number, suckers = false, root = color) {
  const steps = path.length - 1;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const [last, p] = [path[i - 1]!, path[i]!];
    const w = (thick + (thin - thick) * t) * SLENDER;
    const c = root === color ? color : mix(root, color, Math.max(0, Math.min(1, (t - 0.25) / 0.6)));
    g.lineStyle(w, c).lineBetween(last.x, last.y, p.x, p.y);
    g.fillStyle(c).fillCircle(p.x, p.y, w / 2);
    if (suckers && i % 3 === 0 && i < steps) g.fillStyle(0xffffff, 0.45).fillCircle(p.x, p.y, w * 0.22);
  }
}
