import Phaser from "phaser";
import type { Vec } from "../core/types.ts";

type G = Phaser.GameObjects.Graphics;

// The glass dome of the saucer, how it breaks, and how it is glued together again

/** Around the middle of the saucer. */
export const DOME = { x: -6, y: -10, r: 37 };
const GLASS = 0x9fe6e0, SHINE = 0xd8fffb, INSIDE = 0x3b2a55;
/** The glue is thick and pale, so that it stands out from the crew. */
export const GLUE = { mid: 0xfff0c4, dark: 0xb98a45, light: 0xffffff };

const rim = (degrees: number): Vec => ({ x: Math.cos((degrees * Math.PI) / 180) * DOME.r, y: Math.sin((degrees * Math.PI) / 180) * DOME.r });
/** Where all of the cracks meet, from the middle of the dome. They run between the heads of whoever is inside. */
const HUB: Vec = { x: 10, y: -17 };
const [LEFT, TOP, RIGHT] = [222, 283, 318];
/** From the hub to the edge: to the left, up, to the right and down. */
export const CRACKS: ReadonlyArray<readonly Vec[]> = [
  [HUB, { x: 5, y: -24 }, { x: -9, y: -26 }, { x: -16, y: -23 }, rim(LEFT)],
  [HUB, { x: 13, y: -27 }, { x: 8, y: -30 }, rim(TOP)],
  [HUB, { x: 17, y: -22.5 }, { x: 21, y: -27 }, rim(RIGHT)],
  [HUB, { x: 7, y: -11 }, { x: 12, y: -6 }, { x: 10, y: 0 }],
];
const arc = (from: number, to: number) => Array.from({ length: 13 }, (_, i) => rim(from + ((to - from) * i) / 12));
const back = (path: readonly Vec[]) => [...path].reverse();
const [left, top, right, down] = CRACKS as [readonly Vec[], readonly Vec[], readonly Vec[], readonly Vec[]];
/** The four pieces it breaks into: low on the left, high on the left, high on the right and low on the right. */
export const PIECES: ReadonlyArray<readonly Vec[]> = [
  [...arc(180, LEFT), ...back(left), ...down.slice(1)],
  [...arc(LEFT, TOP), ...back(top), ...left.slice(1)],
  [...arc(TOP, RIGHT), ...back(right), ...top.slice(1)],
  [...arc(RIGHT, 360), ...back(down), ...right.slice(1)],
];
const vectors = (points: readonly Vec[]) => points.map(({ x, y }) => new Phaser.Math.Vector2(x, y));

/** One piece of the dome where it belongs, with the middle of the dome at 0,0. `thick` is how much of the view it takes. */
export function drawPiece(g: G, i: number, thick = 0.5) {
  const points = vectors(PIECES[i]!);
  g.fillStyle(GLASS, thick).fillPoints(points, true);
  g.lineStyle(1.3, SHINE, 0.9).strokePoints(points, true);
  // Its share of the round outside is thicker
  g.lineStyle(2.2, SHINE, 0.95).strokePoints(points.slice(0, 13));
}

/** A path as far as `k` of its length, from 0 to 1. */
function partOf(path: readonly Vec[], k: number): Vec[] {
  const long = path.slice(1).map((p, i) => Math.hypot(p.x - path[i]!.x, p.y - path[i]!.y));
  let rest = k * long.reduce((a, b) => a + b, 0);
  const out = [path[0]!];
  for (const [i, l] of long.entries()) {
    const t = Math.min(1, rest / l), [a, b] = [path[i]!, path[i + 1]!];
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    if ((rest -= l) <= 0) break;
  }
  return out;
}
/** A place along a crack, from the middle of the dome. */
export const alongCrack = (crack: number, k: number): Vec => partOf(CRACKS[crack]!, k).at(-1)!;

/** Cracks that have spread `k` of the way to the edge, with the middle of the dome at 0,0. */
export function drawCracks(g: G, k: number) {
  if (k <= 0) return;
  CRACKS.forEach((path, i) => {
    const line = partOf(path, k);
    g.lineStyle(2, 0xffffff, 0.95).strokePoints(vectors(line));
    // Smaller ones branch off
    path.slice(1, -1).forEach((p, n) => {
      const grown = Phaser.Math.Clamp(k * 4 - n - 1, 0, 1), a = i * 1.9 + n * 2.3 + 0.6;
      if (grown) g.lineStyle(1, 0xffffff, 0.8).lineBetween(p.x, p.y, p.x + Math.cos(a) * 8 * grown, p.y + Math.sin(a) * 6 * grown);
    });
  });
}

/** Glue along the cracks, each as far as it has got. `ooze` is how much of it has been squeezed out by the glass. */
export function drawGlue(g: G, along: readonly number[] = [1, 1, 1, 1], ooze = 1) {
  const lines = CRACKS.map((path, i) => (along[i]! > 0 ? partOf(path, along[i]!) : []));
  const r = 0.75 + 0.2 * ooze;
  for (const [more, color] of [[0.5, GLUE.dark], [0, GLUE.mid]] as const) {
    g.fillStyle(color);
    for (const [i, line] of lines.entries()) {
      if (!line.length) continue;
      g.lineStyle((r + more) * 2, color).strokePoints(vectors(line));
      line.forEach(({ x, y }, n) => {
        // Lumps where the edges meet, and a drop hanging from some of them
        const lump = r + more + (n && n < line.length - 1 ? 0.65 * ooze : 0.2);
        g.fillCircle(x, y, lump);
        const drop = (n + i) % 2 && n < CRACKS[i]!.length - 1 ? (2 + ((i * 3 + n * 5) % 4) * 0.8) * ooze : 0;
        if (drop > 0.5) g.fillRect(x - 0.45 - more, y, 0.9 + more * 2, drop).fillCircle(x, y + drop, 0.95 + more);
      });
    }
  }
  g.fillStyle(GLUE.light, 0.9);
  for (const line of lines) for (const { x, y } of line.slice(1, -1)) g.fillCircle(x - 0.4, y - 0.5, 0.45);
}

/** The state of the dome of a ship under repair. */
export interface Dome {
  /** Which of the four pieces are in place. */
  on?: readonly boolean[];
  glue?: readonly number[];
  ooze?: number;
  /** Not broken yet: how far the cracks have spread. */
  cracks?: number;
  /** Draws whoever is inside, behind the glass. */
  inside?: () => void;
}
/** All of it, in the scale of the saucer: the dark inside, whatever `inside` and `seat` draw, the glass, and what holds it together. */
export function drawDome(g: G, { on = [true, true, true, true], glue, ooze, cracks, inside }: Dome, seat?: () => void) {
  const there = PIECES.map((_, i) => i).filter((i) => on[i]);
  const placed = (draw: () => void) => {
    g.save().translateCanvas(DOME.x, DOME.y);
    draw();
    g.restore();
  };
  placed(() => { for (const i of there) g.fillStyle(INSIDE).fillPoints(vectors(PIECES[i]!), true); });
  seat?.();
  inside?.();
  placed(() => {
    if (cracks === undefined) {
      for (const i of there) drawPiece(g, i, 0.3);
      drawGlue(g, glue, ooze);
    } else {
      g.fillStyle(GLASS, 0.14).slice(0, 0, DOME.r, Math.PI, 0).fillPath();
      g.lineStyle(2, SHINE, 0.7).beginPath().arc(0, 0, DOME.r, Math.PI, 0).strokePath();
      drawCracks(g, cracks);
    }
  });
}

/** A bottle of glue with the end of its nozzle at 0,0, pointing down. */
export function drawBottle(g: G) {
  g.fillStyle(0xe07a1f).fillTriangle(-4.5, -10, 4.5, -10, 0, 0).fillRoundedRect(-6, -13, 12, 5, 1.5);
  g.fillStyle(0x1f4a86).fillRoundedRect(-9, -36, 18, 24, 5).fillStyle(0x3f7fd0).fillRoundedRect(-8, -35, 16, 22, 4);
  // A drop of what is in it, for a label
  g.fillStyle(GLUE.dark).fillCircle(0, -26, 5).fillTriangle(-4.4, -24, 4.4, -24, 0, -16).fillStyle(GLUE.mid).fillCircle(0, -26, 3.8).fillTriangle(-3.3, -24, 3.3, -24, 0, -18);
  g.fillStyle(GLUE.light).fillCircle(-1.3, -27.5, 1.1);
}
