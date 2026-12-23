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

/**
 * A curved limb that thins towards its tip, with a row of suckers. With a root
 * colour it starts out that colour and fades into its own, so it grows out of
 * the body. Two bends make an S or take it round something.
 */
export function drawTentacle(
  g: Phaser.GameObjects.Graphics, from: Vec, bend: Vec | readonly [Vec, Vec], to: Vec,
  color: number, thick: number, thin: number, suckers = false, root = color,
) {
  const steps = 12;
  const curve = (t: number, k: "x" | "y") =>
    "x" in bend
      ? (1 - t) ** 2 * from[k] + 2 * (1 - t) * t * bend[k] + t ** 2 * to[k]
      : (1 - t) ** 3 * from[k] + 3 * (1 - t) ** 2 * t * bend[0][k] + 3 * (1 - t) * t ** 2 * bend[1][k] + t ** 3 * to[k];
  const at = (t: number) => ({ x: curve(t, "x"), y: curve(t, "y") });
  let last = from;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const p = at(t);
    const w = (thick + (thin - thick) * t) * SLENDER;
    const c = root === color ? color : mix(root, color, Math.max(0, Math.min(1, (t - 0.25) / 0.6)));
    g.lineStyle(w, c).lineBetween(last.x, last.y, p.x, p.y);
    g.fillStyle(c).fillCircle(p.x, p.y, w / 2);
    if (suckers && i % 3 === 0 && i < steps) g.fillStyle(0xffffff, 0.45).fillCircle(p.x, p.y, w * 0.22);
    last = p;
  }
}
