import Phaser from "phaser";
import { WORLD } from "../core/rules.ts";
import { mix } from "./tentacle.ts";

export type G = Phaser.GameObjects.Graphics;
export type P = readonly [number, number];
const { WIDTH: W, HEIGHT: H } = WORLD;
const { sin, max, min, abs } = Math;

// Small helpers for drawing scenes by the clock

export const V = (x: number, y: number) => new Phaser.Math.Vector2(x, y);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (t: number) => max(0, min(1, t));
export const ease = (t: number) => { const c = clamp(t); return c * c * (3 - 2 * c); };
export const seg = (u: number, a: number, b: number) => clamp((u - a) / (b - a));
/** A number from 0 to 1 that is always the same for the same `n`. */
export const rand = (n: number) => { const s = sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

/** A smooth closed shape through some points. */
export function blob(g: G, color: number, pts: readonly P[], alpha = 1) {
  const n = pts.length, out: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [pts[(i + n - 1) % n]!, pts[i]!, pts[(i + 1) % n]!, pts[(i + 2) % n]!];
    for (let k = 0; k < 8; k++) {
      const t = k / 8;
      const f = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
      out.push(V(f(0), f(1)));
    }
  }
  g.fillStyle(color, alpha).fillPoints(out, true);
}

export const poly = (g: G, color: number, pts: readonly P[], alpha = 1) => void g.fillStyle(color, alpha).fillPoints(pts.map(([x, y]) => V(x, y)), true);

export function at(g: G, x: number, y: number, s: number, turn: number, draw: () => void, flip = false) {
  g.save().translateCanvas(x, y).rotateCanvas(turn).scaleCanvas(flip ? -s : s, s);
  draw();
  g.restore();
}

export function glow(g: G, x: number, y: number, r: number, color: number, alpha = 0.5) {
  for (let i = 0; i < 9; i++) g.fillStyle(color, (alpha / 9) * (0.6 + i * 0.14)).fillCircle(x, y, r * (1 - i / 9.5) ** 1.35);
}

export function line(g: G, w: number, color: number, pts: readonly P[], alpha = 1) {
  g.lineStyle(w, color, alpha).strokePoints(pts.map(([x, y]) => V(x, y)));
}

// Water

/** The colour of the water at a depth in metres. */
const DEPTHS: ReadonlyArray<readonly [number, number]> = [[0, 0x4cc4cc], [60, 0x2a9fbd], [200, 0x146a96], [600, 0x0d3f70], [1000, 0x0a2850], [2500, 0x07173a], [4000, 0x060f2a], [6000, 0x050a20], [11000, 0x04061a]];

export function waterAt(m: number) {
  let i = 1;
  while (i < DEPTHS.length - 1 && m > DEPTHS[i]![0]) i++;
  const [[a, ca], [b, cb]] = [DEPTHS[i - 1]!, DEPTHS[i]!];
  return mix(ca, cb, clamp((m - a) / (b - a)));
}

export function water(g: G, top: number, bottom: number, y0 = 0, y1 = H) {
  for (let i = 0; i < 70; i++) {
    const y = Math.floor(lerp(y0, y1, i / 70));
    g.fillStyle(waterAt(top + (bottom - top) * (i / 69) ** 1.2)).fillRect(-50, y, W + 100, Math.ceil((y1 - y0) / 70) + 1);
  }
}

export function rays(g: G, t: number, alpha: number, y = 0) {
  for (const [x, w, lean] of [[40, 60, 120], [180, 34, 100], [300, 80, 150], [470, 46, 110]] as const)
    for (let i = 0; i < 4; i++) {
      const far = H + 140 + i * 40, s = sin(t * 0.7 + x) * 14;
      poly(g, 0xd6fbff, [[x + s, y], [x + w + s, y], [x + w + lean * 2.4 + i * 22, far], [x + lean * 2.4 - i * 22, far]], alpha);
    }
}

/** The same light on a page that scrolls, from the surface at `y` down to where the last of it is gone, `deep` further down. */
export function sunbeams(g: G, t: number, alpha: number, y: number, deep: number) {
  const STEP = 24;
  // Slices stay with the water, or they would shimmer when the page moves
  for (let top = y + Math.max(0, Math.floor(-y / STEP)) * STEP; top < Math.min(H, y + deep); top += STEP) {
    const light = 1 - ease((top + STEP / 2 - y) / deep);
    for (const [x, w, lean] of [[40, 60, 120], [180, 34, 100], [300, 80, 150], [470, 46, 110]] as const)
      for (let i = 0; i < 4; i++) {
        const far = H + 140 + i * 40, s = sin(t * 0.7 + x) * 14;
        const edges = (at: number): [number, number] => {
          const u = (at - y) / (far - y);
          return [x + s * (1 - u) + (lean * 2.4 - i * 22) * u, x + w + s * (1 - u) + (lean * 2.4 + i * 22) * u];
        };
        const [[a, b], [c, d]] = [edges(top), edges(top + STEP)];
        poly(g, 0xd6fbff, [[a, top], [b, top], [d, top + STEP], [c, top + STEP]], alpha * light);
      }
  }
}

export function bubble(g: G, x: number, y: number, r: number, alpha = 0.7) {
  g.fillStyle(0xc8f4ff, 0.12 * alpha).fillCircle(x, y, r).lineStyle(1.3, 0xc8f4ff, alpha).strokeCircle(x, y, r).fillStyle(0xffffff, alpha).fillCircle(x - r * 0.35, y - r * 0.35, r * 0.22);
}

/** Specks that go by at `vx`,`vy` pixels a second, as streaks when that is fast. */
export function drift(g: G, t: number, n: number, vx: number, vy: number, alpha = 0.4) {
  const fast = Math.hypot(vx, vy) > 110;
  const wrap = (v: number, size: number) => ((v % size) + size) % size;
  for (let i = 0; i < n; i++) {
    const near = 0.4 + rand(i) * 0.9;
    const x = wrap(rand(i * 7.7) * 700 + t * vx * near, 700) - 50 + sin(t * 0.6 + i) * 4;
    const y = wrap(rand(i * 3.3) * 1200 + t * vy * near, 1200) - 50;
    if (fast) g.lineStyle(1.5 * near, 0xd4ecff, alpha * near).lineBetween(x, y, x - vx * 0.06 * near, y - vy * 0.06 * near);
    else g.fillStyle(0xd4ecff, alpha * near).fillCircle(x, y, 1.7 * near);
  }
}

/** Lights in the dark that could be stars. `up` is how far they have moved up the screen. */
export function starlight(g: G, t: number, up: number, alpha = 1) {
  for (let i = 0; i < 130; i++) {
    const far = 0.25 + rand(i * 11) * 0.5;
    const y = (((rand(i * 7) * 1200 - up * far) % 1200) + 1200) % 1200 - 50;
    const color = [0xffffff, 0xbfe9ff, 0xffd3e4, 0xd8ffb0][i % 4]!;
    g.fillStyle(color, alpha * (0.45 + 0.45 * sin(t * (1 + rand(i)) + i))).fillCircle(rand(i * 3) * W + sin(t * 0.5 + i) * 3, y, 0.8 + rand(i * 5) * 1.6);
  }
}

/** Bubbles streaming up from a place. */
export function stream(g: G, t: number, x: number, y: number, n: number, high: number, wide: number, big = 6) {
  for (let i = 0; i < n; i++) {
    const k = (t * (0.5 + rand(i) * 0.5) + rand(i * 5)) % 1;
    bubble(g, x + (rand(i * 9) - 0.5) * wide * (0.4 + k) + sin(t * 3 + i) * 4, y - k * high, (0.35 + rand(i * 2)) * big, 0.8 * (1 - k));
  }
}

// Places

export function waves(g: G, t: number, y: number, color: number, amp = 6, bottom = H) {
  poly(g, color, [...Array.from({ length: 41 }, (_, i): P => [i * 16 - 20, y + sin(i * 0.55 + t * 1.6) * amp + sin(i * 0.23 - t) * amp * 0.6]), [640, bottom], [-20, bottom]]);
}

/** Seabed: soft mud with a rim of light. */
export function mud(g: G, y: number, top: number, color: number, bump = 8, seed = 0, left = -60, right = 660) {
  const edge = (d: number) => Array.from({ length: 46 }, (_, i): P => { const x = lerp(left, right, i / 45); return [x, y + d + sin(x / 90 + seed) * bump + sin(x / 37 + seed * 2) * bump * 0.35]; });
  poly(g, top, [...edge(0), [right, H + 20], [left, H + 20]]);
  poly(g, color, [...edge(4), [right, H + 20], [left, H + 20]]);
}

export function wall(g: G, side: number, color: number, inset: number, seed: number, y0 = -20, y1 = H + 20) {
  const pts: P[] = [];
  for (let i = 0; i <= 24; i++) {
    const y = lerp(y0, y1, i / 24);
    const x = inset + (rand(i + seed) - 0.4) * 46 + sin(i * 0.6 + seed) * 24;
    pts.push([side < 0 ? x : W - x, y]);
  }
  const out = side < 0 ? -40 : W + 40;
  poly(g, color, [...pts, [out, y1], [out, y0]]);
}

export function puffs(g: G, u: number, x: number, y: number, n: number, wide: number, color: number) {
  if (u <= 0 || u >= 1) return;
  for (let i = 0; i < n; i++) {
    const k = 1 - (1 - u) ** 2, d = (rand(i) - 0.5) * 2;
    g.fillStyle(color, 0.55 * (1 - u)).fillCircle(x + d * wide * (0.35 + k), y - k * (20 + rand(i * 3) * 70) * (1.2 - abs(d)), 16 + k * 30 * rand(i * 5) + 6);
  }
}
