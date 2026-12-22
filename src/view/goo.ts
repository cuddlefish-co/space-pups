import Phaser from "phaser";

type G = Phaser.GameObjects.Graphics;

/** A steady pseudo-random number from 0 to 1 for each pair of whole numbers. */
const chance = (seed: number, n: number) => {
  const v = Math.sin(seed * 127.1 + n * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

export interface Goop {
  /** Where the edge the goo hangs from starts, and how long it is. */
  x: number;
  y: number;
  length: number;
  color: number;
  /** The longest drip. */
  longest: number;
  seed: number;
  /** Which way it oozes. */
  way?: "down" | "right" | "left";
  /** Pass the time to make it ooze slowly. */
  time?: number;
  alpha?: number;
  /** How far apart the drips are. */
  gap?: number;
  /** Only the drips, with nothing along the edge between them. */
  loose?: boolean;
}

/** Slime along an edge, thicker where it gathers into rounded drips. */
export function goop(g: G, { x, y, length, color, longest, seed, way = "down", time = 0, alpha = 1, gap = 24, loose = false }: Goop) {
  const count = Math.max(1, Math.round(length / gap));
  const drips = Array.from({ length: count }, (_, i) => ({
    at: ((i + 0.25 + chance(seed, i) * 0.5) / count) * length,
    wide: Math.min(gap * 0.36, 9) * (0.7 + chance(seed, i + 50) * 0.6),
    long: longest * (0.25 + chance(seed, i + 100) * 0.75) * (1 + (time ? 0.22 * Math.sin(time / 1300 + i * 2.3 + seed) : 0)),
  }));
  const base = loose ? 0 : Math.min(5, longest * 0.25);
  const place = (along: number, out: number) => new Phaser.Math.Vector2(
    way === "down" ? x + along : x + (way === "right" ? out : -out),
    way === "down" ? y + out : y + along,
  );
  const edge = [place(0, 0)];
  for (let a = 0; a <= length; a += 2.5) {
    let out = base;
    for (const d of drips) out = Math.max(out, base + (d.long - base) * Math.exp(-(((a - d.at) / d.wide) ** 4)));
    // Thin away to nothing at both ends.
    edge.push(place(a, out * Math.min(1, a / 5, (length - a) / 5)));
  }
  edge.push(place(length, 0));
  g.fillStyle(color, alpha).fillPoints(edge, true);
  g.fillStyle(0xffffff, 0.32 * alpha);
  for (const d of drips) {
    if (d.long < 9) continue;
    const p = place(d.at - d.wide * 0.35, d.long * 0.72);
    g.fillEllipse(p.x, p.y, d.wide * 0.4, d.wide * 0.8);
  }
}

/** One falling drop. */
export function drop(g: G, x: number, y: number, r: number, color: number, alpha = 1) {
  g.fillStyle(color, alpha).fillCircle(x, y, r).fillTriangle(x - r * 0.9, y - r * 0.4, x + r * 0.9, y - r * 0.4, x, y - r * 2.6);
}
