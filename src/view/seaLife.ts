import { type G, type P, at, blob, glow, line, poly, rand } from "./sea.ts";
import type { Animal } from "../core/dive.ts";
import { drawSquint } from "./PupView.ts";
import { mix } from "./tentacle.ts";

const { sin, cos, PI, abs } = Math;

// Everything faces right around 0,0 unless it says otherwise. How deep each one lives is in src/core/dive.ts.

const eye = (g: G, x: number, y: number, r: number, white = 0xf6fbef) => g.fillStyle(white).fillCircle(x, y, r).fillStyle(0x10141f).fillCircle(x + r * 0.25, y, r * 0.55).fillStyle(0xffffff).fillCircle(x, y - r * 0.3, r * 0.2);

export function sardine(g: G, t: number, color = 0xbfd9e6) {
  const w = sin(t * 14) * 2;
  poly(g, mix(color, 0x3a6a8a, 0.4), [[-9, 0], [-16, -5 + w], [-16, 5 + w]]);
  g.fillStyle(color).fillEllipse(0, 0, 22, 7.5).fillStyle(0x4f86a6).fillEllipse(0, -1.8, 20, 3.4).fillStyle(0x10141f).fillCircle(7, -0.4, 1.1);
}

/** A shoal in a ring that leaves a gap in the middle. */
export function shoal(g: G, t: number, x: number, y: number, n: number, rx: number, ry: number, hole = 0.55) {
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + t * (0.7 + rand(i) * 0.25), r = hole + rand(i * 3) * (1 - hole);
    const px = x + cos(a) * rx * r, py = y + sin(a) * ry * r;
    at(g, px, py, 0.7 + rand(i * 4) * 0.5, Math.atan2(cos(a) * ry, -sin(a) * rx), () => sardine(g, t + i));
  }
}

export function turtle(g: G, t: number) {
  const f = sin(t * 2.2);
  blob(g, 0x5f9a72, [[26, -2], [46, -30 * f - 8], [40, -34 * f - 14], [10, -8]]);
  blob(g, 0x4f8562, [[-34, 4], [-54, 12 + f * 5], [-48, 18 + f * 5], [-28, 10]]);
  blob(g, 0x7fb58a, [[36, -4], [54, -13], [66, -8], [64, 2], [44, 8]]);
  g.fillStyle(0x10240f).fillEllipse(57, -6, 3.4, 4.4).lineStyle(1.4, 0x3d6a4c).lineBetween(60, 0, 65, -1);
  blob(g, 0xd9cf9a, [[-36, 6], [0, 18], [38, 6], [0, 2]]);
  blob(g, 0x8a6a3f, [[-42, 5], [-30, -17], [0, -27], [30, -18], [42, 4], [0, 10]]);
  for (const [x, y, r] of [[-22, -8, 8], [0, -14, 10], [22, -8, 8]] as const) g.fillStyle(0xb08a54).fillEllipse(x, y, r * 2, r * 1.5);
  blob(g, 0x6fae82, [[20, 6], [30, 30 * f + 14], [18, 36 * f + 18], [6, 10]]);
}

/** A seal looking straight out, with much the same face as a pup. */
export function seal(g: G, t: number) {
  const [body, dark, light] = [0x8f9bb0, 0x5f6a80, 0xc6cedb];
  blob(g, body, [[-12, -16], [-32, 12], [-74, 34], [-118, 34 + sin(t * 3) * 6], [-116, 44 + sin(t * 3) * 6], [-70, 56], [-10, 40], [22, 14]]);
  blob(g, dark, [[-112, 38 + sin(t * 3) * 6], [-142, 24 + sin(t * 3) * 14], [-134, 40], [-144, 56 + sin(t * 3) * 14]]);
  blob(g, dark, [[-22, 34], [-44, 62], [-28, 66], [-4, 40]]);
  g.fillStyle(body).fillEllipse(0, 0, 58, 50).fillStyle(light, 0.6).fillEllipse(0, 11, 34, 22).fillStyle(light, 0.5).fillEllipse(-6, -16, 26, 9);
  g.save().scaleCanvas(1.5, 1.5);
  for (const s of [-1, 1]) drawSquint(g, s, dark);
  for (const s of [-1, 1]) g.fillStyle(0xffffff).fillCircle(s * 8.4, -0.3, 0.8);
  g.fillStyle(0x2d3240).fillTriangle(-2.4, 4.4, 2.4, 4.4, 0, 7).lineStyle(1.1, 0x2d3240).beginPath().arc(-2.1, 7.4, 2.1, 0.1, PI - 0.3).strokePath().beginPath().arc(2.1, 7.4, 2.1, 0.3, PI - 0.1).strokePath();
  g.restore();
}

export function manta(g: G, t: number, color = 0x2c4a66) {
  const f = sin(t * 1.8) * 16;
  line(g, 2.4, color, [[-26, 2], [-60, 6], [-96, 2 + f * 0.3]]);
  blob(g, color, [[34, -4], [14, -14], [-14, -40 - f], [-22, -40 - f], [-28, 0], [-22, 40 + f * 0.6], [-14, 40 + f * 0.6], [14, 12]]);
  g.fillStyle(mix(color, 0xffffff, 0.35), 0.7).fillEllipse(6, -10, 14, 7).fillEllipse(6, 9, 14, 7);
  blob(g, color, [[30, -9], [44, -10], [32, -4]]);
  blob(g, color, [[30, 7], [44, 8], [32, 2]]);
}

export function swordfish(g: G, t: number) {
  const w = sin(t * 8) * 5;
  poly(g, 0x3c5a86, [[-60, 0], [-84, -26 + w], [-74, 0 + w * 0.6], [-84, 26 + w]]);
  poly(g, 0x2c4668, [[16, -12], [2, -40], [-10, -12]]);
  blob(g, 0x4f74a6, [[54, 0], [30, -13], [-20, -12], [-64, 0], [-20, 11], [30, 11]]);
  blob(g, 0xc3d6e6, [[50, 3], [20, 4], [-40, 4], [-10, 10], [30, 11]]);
  poly(g, 0x3c5a86, [[48, -3], [118, 1], [48, 4]]);
  eye(g, 38, -3, 4.4);
}

export function squid(g: G, t: number, color = 0xc4553f) {
  // Swims backwards, fins first
  const w = sin(t * 3);
  for (let i = -3; i <= 3; i++) line(g, 4 - abs(i) * 0.5, mix(color, 0x401018, 0.15), Array.from({ length: 10 }, (_, k): P => [-26 - k * (abs(i) === 3 ? 10 : 6.5), i * 3.4 + sin(t * 3 + k * 0.55 + i) * k * 0.7]));
  poly(g, mix(color, 0x401018, 0.25), [[96, 0], [62, -30 - w * 4], [50, 0], [62, 30 + w * 4]]);
  blob(g, color, [[96, 0], [58, -15], [0, -17], [0, 17], [58, 15]]);
  g.fillStyle(mix(color, 0xffffff, 0.3), 0.7).fillEllipse(46, -7, 64, 6).fillStyle(mix(color, 0x401018, 0.1)).fillEllipse(-12, 0, 34, 27);
  eye(g, -14, -5, 7, 0xffe9a0);
}

export function lanternfish(g: G, t: number, on = 1) {
  const w = sin(t * 10) * 2;
  poly(g, 0x2c3a5c, [[-15, 0], [-26, -8 + w], [-26, 8 + w]]);
  g.fillStyle(0x3a4b72).fillEllipse(0, 0, 38, 15);
  eye(g, 11, -1.5, 4);
  for (let i = 0; i < 5; i++) { glow(g, -11 + i * 5.4, 5, 6, 0x7fe9ff, 0.6 * on); g.fillStyle(0xd8fbff, on).fillCircle(-11 + i * 5.4, 5, 1.3); }
}

export function siphonophore(g: G, t: number, n = 30) {
  for (let i = n; i >= 0; i--) {
    const x = -i * 12, y = sin(t * 1.1 - i * 0.24) * 26, k = 1 - i / n / 2;
    line(g, 1.2, 0xff9ec4, [[x, y], [x - 3, y + 26 * k + sin(t * 2 + i) * 5]], 0.45);
    glow(g, x, y, 12 * k, 0xff8fc0, 0.5);
    g.fillStyle(0xffd3e4, 0.9).fillEllipse(x, y, 9 * k, 6 * k);
  }
}

/** Only its front half is ever in view. */
export function whale(g: G, t: number, look = 0) {
  const [body, dark, light] = [0x31445f, 0x223149, 0x4a6284];
  blob(g, body, [[270, -40], [262, -118], [180, -142], [20, -138], [-220, -96], [-420, -40], [-420, 60], [-200, 112], [40, 116], [120, 88], [200, 66], [262, 40]]);
  blob(g, light, [[255, -100], [180, -132], [20, -128], [-200, -90], [20, -112], [180, -114]], 0.5);
  blob(g, dark, [[214, 74], [120, 92], [20, 100], [30, 118], [120, 112], [206, 90]]);
  blob(g, dark, [[-10, 96], [-70, 160 + sin(t) * 8], [-110, 158 + sin(t) * 8], [-80, 92]]);
  for (let i = 0; i < 9; i++) line(g, 2, dark, [[-250 + i * 22, -60 + i * 3], [-240 + i * 22, -10], [-252 + i * 22, 50]], 0.45);
  line(g, 2.5, 0x8397b4, [[196, -80], [222, -58], [230, -24]], 0.6);
  line(g, 2, 0x8397b4, [[180, -60], [204, -40], [212, -8]], 0.5);
  g.fillStyle(dark).fillEllipse(48, 44, 46, 34).fillStyle(0xe9eee0).fillEllipse(48, 45, 32, 22).fillStyle(0x3a2a1c).fillCircle(48 + look * 6, 45, 9).fillStyle(0x0a0a10).fillCircle(48 + look * 6, 45, 5.4).fillStyle(0xffffff).fillCircle(45 + look * 6, 41, 2.6);
  blob(g, dark, [[22, 38], [48, 28], [76, 38], [48, 35]]);
}

export function gulper(g: G, t: number) {
  const tail = Array.from({ length: 26 }, (_, i): P => [-20 - i * 9, sin(t * 2.4 - i * 0.32) * i * 0.9]);
  tail.forEach(([x, y], i) => { const n = tail[i + 1]; if (n) g.lineStyle(15 - i * 0.55, 0x2f2a4e).lineBetween(x, y, n[0], n[1]).fillStyle(0x2f2a4e).fillCircle(n[0], n[1], (15 - i * 0.55) / 2); });
  glow(g, tail[25]![0], tail[25]![1], 16, 0xff6a9a, 0.7);
  blob(g, 0x3b3562, [[62, -26], [20, -20], [-24, -8], [-24, 8], [10, 34], [54, 44], [60, 34], [16, 6]]);
  blob(g, 0x17122c, [[58, -20], [22, -12], [4, 4], [18, 22], [54, 34], [34, 6]]);
  eye(g, 46, -23, 4);
}

export function dumbo(g: G, t: number, color = 0xf09a86) {
  const f = sin(t * 2.6);
  for (const s of [-1, 1]) blob(g, mix(color, 0x7a2a3a, 0.2), [[s * 20, -12], [s * 46, -26 - f * 14], [s * 54, -16 - f * 16], [s * 24, 0]]);
  blob(g, mix(color, 0x7a2a3a, 0.12), [[-22, 6], [-36, 34 + f * 4], [-22, 28], [-12, 40 + f * 4], [0, 30], [12, 40 + f * 4], [22, 28], [36, 34 + f * 4], [22, 6]]);
  blob(g, color, [[-25, 6], [-24, -18], [0, -34], [24, -18], [25, 6], [0, 16]]);
  g.fillStyle(0xffffff, 0.35).fillEllipse(-7, -22, 18, 8).fillStyle(0x24121f).fillEllipse(-11, -4, 7, 9).fillEllipse(11, -4, 7, 9).fillStyle(0xffffff).fillCircle(-12, -6, 1.8).fillCircle(10, -6, 1.8).lineStyle(1.8, 0x7a2a3a).beginPath().arc(0, 2, 4, 0.3, PI - 0.3).strokePath();
}

/** Stands on the bottom on two very long fin rays and one from its tail, with its nose to the current. Its feet are at 0. */
export function tripod(g: G, t: number) {
  const s = sin(t * 1.1) * 1.6, up = -92 + sin(t * 0.8) * 0.8;
  const [back, side, belly, fin] = [0x4b4a55, 0x8a8893, 0xc9c5c4, 0x9c98a6];
  /** A ray that bends a little, thick at the body and thin at the foot. */
  const ray = (x: number, y: number, foot: number, bow: number) => {
    const p = (k: number): P => [x + s + (foot - x - s) * k + sin(k * PI) * bow, y + (0 - y) * k];
    for (let i = 0; i < 9; i++) line(g, 2.7 - i * 0.17, fin, [p(i / 9), p((i + 1) / 9)]);
    g.fillStyle(fin).fillEllipse(foot, -1, 8, 2.6);
  };
  // The far one of the pair is a little darker, being behind
  ray(17, up + 5, 47, 5);
  ray(-50, up + 2, -88, -5);
  // Tail, with its lower edge drawn out into the third leg
  poly(g, fin, [[-48 + s, up - 1.5], [-72 + s, up - 15], [-63 + s, up - 1], [-70 + s, up + 11], [-48 + s, up + 2.5]], 0.85);
  // Fins on the back and under the tail
  poly(g, fin, [[6 + s, up - 6], [1 + s, up - 25], [-12 + s, up - 14], [-13 + s, up - 5]], 0.8);
  poly(g, fin, [[-15 + s, up + 5], [-22 + s, up + 17], [-29 + s, up + 4]], 0.8);
  // A long thin body, deepest just behind the head
  blob(g, side, [[56 + s, up + 1], [46 + s, up - 5], [22 + s, up - 7.5], [-15 + s, up - 5.5], [-50 + s, up - 2.4], [-50 + s, up + 2.4], [-15 + s, up + 5], [22 + s, up + 7], [45 + s, up + 5.5]]);
  blob(g, back, [[54 + s, up - 0.5], [45 + s, up - 5.2], [22 + s, up - 7.7], [-15 + s, up - 5.7], [-50 + s, up - 2.4], [-15 + s, up - 2.6], [22 + s, up - 3.4], [42 + s, up - 2.2]]);
  blob(g, belly, [[44 + s, up + 5.4], [22 + s, up + 6.9], [-12 + s, up + 4.8], [20 + s, up + 4]], 0.75);
  line(g, 1, 0x34333d, [[33 + s, up + 0.4], [0 + s, up + 0.6], [-48 + s, up + 0.2]], 0.8);
  // A flat dark head: a wide mouth with the lower jaw in front, a gill cover, and hardly any eye
  blob(g, back, [[57 + s, up + 1.6], [47 + s, up - 5.2], [35 + s, up - 6.4], [32 + s, up], [36 + s, up + 5.8], [50 + s, up + 5]], 0.75);
  line(g, 1.3, 0x1d1c24, [[57 + s, up + 1.2], [48 + s, up + 2.2], [42 + s, up + 3.4]]);
  g.lineStyle(1, 0x1d1c24, 0.8).beginPath().arc(38 + s, up, 5.4, 1.9, 4.4).strokePath();
  g.fillStyle(0x0d0d12).fillCircle(48.5 + s, up - 2.6, 1.3).fillStyle(0xffffff, 0.8).fillCircle(48.9 + s, up - 3, 0.4);
  // The rays of its chest fins are held up and forward, to feel for what drifts by
  for (let i = 0; i < 6; i++) line(g, 1.1, fin, [[29 + s, up - 1], [31 + i * 3 + s, up - 13 - i * 0.6], [30 + i * 6 + s + sin(t * 1.3 + i * 0.5) * 1.5, up - 27 + i * 2.2]], 0.95);
  ray(20, up + 6, 66, 7);
}
export function seaPig(g: G, t: number) {
  for (let i = 0; i < 5; i++) line(g, 5, 0xe39ab0, [[-18 + i * 9, -8], [-19 + i * 9 + sin(t * 2 + i) * 2, 1]]);
  for (const x of [-10, 10]) line(g, 3, 0xe39ab0, [[x, -22], [x + 5, -36], [x + 2 + sin(t + x) * 2, -42]]);
  blob(g, 0xf4b6c6, [[27, -10], [18, -24], [-14, -25], [-27, -12], [-14, -2], [18, -2]]);
  g.fillStyle(0xffffff, 0.45).fillEllipse(-3, -20, 24, 5);
}

/** The deep red crown jelly, with a groove around its bell and one arm that is much longer than the rest. */
export function atolla(g: G, t: number) {
  const p = 1 + sin(t * 2.2) * 0.07;
  const arm = (x: number, n: number, step: number, w: number) => line(g, w, 0xb8323f, Array.from({ length: n }, (_, k): P => [x * p + sin(t * 1.6 + k * 0.5 + x) * k * 0.9, 8 + k * step]), 0.8);
  for (let i = -5; i <= 5; i++) arm(i * 5.6, 8, 5 + (i % 2) * 1.5, 1.8);
  arm(12, 18, 9, 2.4);
  blob(g, 0x8f1d30, [[-36 * p, 4], [-29 * p, -11], [0, -20 / p], [29 * p, -11], [36 * p, 4], [22, 11], [0, 13], [-22, 11]]);
  g.lineStyle(2.4, 0x5c0f20).strokeEllipse(0, -5, 48 * p, 15);
  for (let i = -4; i <= 4; i++) g.fillStyle(0xc7485a).fillEllipse(i * 7.6 * p, 7 - abs(i) * 0.9, 6, 6);
  g.fillStyle(0xff9aa6, 0.4).fillEllipse(-9, -13, 18, 5);
}
/** A small jelly of the trenches, like a thimble with a fringe. */
export function crossota(g: G, t: number) {
  const p = 1 + sin(t * 3) * 0.09;
  glow(g, 0, 0, 50, 0xff8a7a, 0.25);
  for (let i = -6; i <= 6; i++) line(g, 1.3, 0xffb09a, Array.from({ length: 9 }, (_, k): P => [i * 3.7 * p * (1 + k * 0.07) + sin(t * 2.4 + k * 0.5 + i) * k * 0.7, 10 + k * 5.4]), 0.75);
  blob(g, 0xd9574f, [[-24 * p, 11], [-23 * p, -12], [0, -31 / p], [23 * p, -12], [24 * p, 11], [0, 14]], 0.55);
  blob(g, 0xa82a34, [[-11, 4], [-9, -14], [0, -21], [9, -14], [11, 4], [0, 9]], 0.9);
  g.fillStyle(0xffffff, 0.5).fillEllipse(-11, -14, 7, 13);
}
/** A comb jelly: rows of tiny paddles that split the light into colours. */
export function comb(g: G, t: number) {
  for (const s of [-1, 1]) line(g, 1.5, 0xffc9d8, Array.from({ length: 16 }, (_, k): P => [s * (8 + k * 1.2) + sin(t * 1.5 + k * 0.4 + s) * k * 0.8, 10 + k * 7]), 0.7);
  glow(g, 0, 0, 52, 0x8fd8ff, 0.3);
  blob(g, 0x9fcbe8, [[0, -34], [21, -17], [24, 8], [12, 28], [-12, 28], [-24, 8], [-21, -17]], 0.32);
  for (let row = -2; row <= 2; row++) for (let k = 0; k < 11; k++) {
    const y = -26 + k * 5, wide = sin(((k + 1.5) / 13) * PI);
    g.fillStyle([0xff7ab0, 0xffd27a, 0xa6ff8a, 0x7ae6ff, 0xb79aff][(((k + row * 2 - Math.floor(t * 9)) % 5) + 5) % 5]!, 0.9).fillEllipse(row * 9.5 * wide, y, 4.6 - abs(row), 2.2);
  }
}
/** A red shrimp of the deep. `alarm` lifts its feelers. */
export function shrimp(g: G, t: number, alarm = 0) {
  const [red, dark, light] = [0xe2473f, 0x9c2230, 0xff8d78];
  for (const s of [0, 1]) line(g, 1, light, Array.from({ length: 12 }, (_, k): P => [17 + k * 3.4 * (1 - alarm * 0.45), -5 + s * 2 - k * (0.4 + s * 0.7 + alarm * 2.6) + sin(t * 3 + k * 0.4 + s) * k * 0.18]));
  for (let i = 0; i < 5; i++) line(g, 1.3, dark, [[9 - i * 3, 3], [11 - i * 3.4 + sin(t * 9 + i) * 1.4, 8], [9 - i * 3.6 + sin(t * 9 + i) * 2, 12]]);
  poly(g, dark, [[-21, 4], [-31, 0], [-29, 5], [-32, 10], [-22, 8]]);
  blob(g, red, [[17, -2], [8, -7], [-4, -7], [-14, -3], [-22, 4], [-20, 8], [-12, 4], [-2, 4], [10, 4]]);
  for (let i = 0; i < 4; i++) line(g, 1, dark, [[-3 - i * 4.4, -6 + i * 1.9], [-3.6 - i * 4, 3.6 + i * 0.5]], 0.7);
  poly(g, red, [[12, -5], [24, -6], [14, -2]]);
  g.fillStyle(light, 0.7).fillEllipse(4, -4.4, 11, 2.4).fillStyle(0xfff4e6).fillCircle(13, -4.6, 2.4 + alarm).fillStyle(0x14101c).fillCircle(13.4, -4.6, 1.4);
}
export function snailfish(g: G, t: number) {
  const w = sin(t * 3);
  blob(g, 0xf3c9d3, [[34, -2], [20, -14], [-6, -12], [-40, -4 + w * 2], [-72, 2 + w * 7], [-40, 5 + w * 2], [-4, 12], [24, 10]], 0.93);
  blob(g, 0xe6a6b6, [[10, 4], [-2, 18 + w * 3], [-12, 16 + w * 3], [-4, 4]]);
  g.fillStyle(0xe08a9f, 0.5).fillEllipse(2, 2, 18, 10).fillStyle(0x1a1420).fillCircle(22, -4, 2.8).fillStyle(0xffffff).fillCircle(21.4, -5, 0.9);
  g.lineStyle(1.4, 0xa8566c).beginPath().arc(27, 0, 4, 0.5, PI - 0.6).strokePath();
}

export function amphipod(g: G, t: number) {
  for (let i = 0; i < 4; i++) line(g, 1.2, 0xffd9b0, [[-5 + i * 3.4, 2], [-6 + i * 3.4 + sin(t * 9 + i) * 2, 8]]);
  blob(g, 0xffc48f, [[9, 1], [4, -5], [-5, -4], [-10, 3], [-4, 3], [3, 3]]);
  g.fillStyle(0x3a1a10).fillCircle(6, -1, 1);
}

export function jelly(g: G, t: number, color: number, lit = 0.5) {
  const p = 1 + sin(t * 2.4) * 0.09;
  if (lit) glow(g, 0, 0, 60, color, lit * 0.6);
  for (let i = -3; i <= 3; i++) line(g, i % 2 ? 1.4 : 2.6, color, Array.from({ length: 12 }, (_, k): P => [i * 7 * p + sin(t * 2 + k * 0.6 + i) * k * 0.9, 6 + k * (i % 2 ? 9 : 6)]), 0.65);
  blob(g, color, [[-28 * p, 8], [-24 * p, -14], [0, -27 / p], [24 * p, -14], [28 * p, 8], [14, 4], [0, 9], [-14, 4]], 0.75);
  g.fillStyle(0xffffff, 0.45).fillEllipse(-9, -12, 16, 7);
}

export function gull(g: G, x: number, y: number, look = 1) {
  at(g, x, y, 1, 0, () => {
    line(g, 2, 0xe8943a, [[-3, 0], [-3, 9]]); line(g, 2, 0xe8943a, [[4, 0], [4, 9]]);
    blob(g, 0xf4f6fa, [[14, -10], [8, 1], [-10, 2], [-24, -6], [-8, -11], [6, -14]]);
    blob(g, 0xa9b4c6, [[4, -11], [-6, -1], [-28, -6], [-10, -12]]);
    g.fillStyle(0xf4f6fa).fillCircle(11, -18, 7.5); poly(g, 0xf0a63c, [[16, -20], [27, -16], [16, -14]]);
    g.fillStyle(0x10141f).fillCircle(13, -19.5, 1.5);
  }, look < 0);
}

/** All of it, for when it is far enough away. */
function wholeWhale(g: G, t: number) {
  const w = sin(t * 1.2) * 14;
  blob(g, 0x223149, [[-640, w], [-700, -40 + w * 1.6], [-748, -58 + w * 1.8], [-716, w * 1.4], [-742, 46 + w * 1.8], [-694, 34 + w * 1.6]]);
  blob(g, 0x31445f, [[-380, -52], [-520, -26 + w * 0.4], [-660, -8 + w], [-660, 12 + w], [-520, 36 + w * 0.4], [-380, 66], [-300, 10]]);
  whale(g, t);
}

/** What a kind of animal looks like, for places that go by its name. */
export const ANIMALS: Record<Animal, (g: G, t: number) => void> = {
  sardine: (g, t) => shoal(g, t, 0, 0, 60, 260, 170, 0.5), turtle, seal, manta, swordfish, squid, whale: wholeWhale, siphonophore, gulper, atolla, tripod, seaPig, shrimp, dumbo, comb, crossota, snailfish, amphipod,
  lanternfish: (g, t) => [[0, 0], [-52, 34], [38, 48], [-14, 82], [70, 6], [-80, -20]].forEach(([x, y], i) => at(g, x!, y!, 1 - (i % 3) * 0.14, 0, () => lanternfish(g, t + i))),
  jelly: (g, t) => jelly(g, t, 0x86e0ff),
};
