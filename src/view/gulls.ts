import { type G, at, blob, line, poly } from "./sea.ts";

// The gull of Full Fathom 5000 when it flies, and from close by. Sitting still it is in seaLife.ts.

const { sin, abs } = Math;

/** In the air, or about to be. */
export function gullFlying(g: G, t: number, look = 1) {
  const f = sin(t * 17), tip = -20 * f;
  const wing = (s: number, color: number) => blob(g, color, [[s * 2 + 4, -9], [s * 12 - 2, -14 + tip * 0.45], [s * 30 - 8, -9 + tip], [s * 16 - 4, -4 + tip * 0.4], [s * 3 - 4, -3]]);
  at(g, 0, 0, 1, 0, () => {
    wing(1, 0x8f9bb0);
    line(g, 2, 0xe8943a, [[-8, 0], [-13, 5]]); line(g, 2, 0xe8943a, [[-4, 1], [-8, 7]]);
    blob(g, 0xf4f6fa, [[14, -11], [8, 0], [-10, 1], [-25, -5], [-8, -11], [6, -14]]);
    g.fillStyle(0xf4f6fa).fillCircle(12, -16, 7.5); poly(g, 0xf0a63c, [[17, -18], [28, -14], [17, -12]]);
    g.fillStyle(0x10141f).fillCircle(14, -17.5, 1.5);
    wing(-1, 0xa9b4c6);
  }, look < 0);
}

/** Its head, neck and shoulders from close by, with the middle of its head at 0,0. `cry` is how far its beak is open, and `breath` how full of air it is. */
export function gullUpClose(g: G, t: number, { look = 1, breath = 0, cry = 0, blink = false }: { look?: number; breath?: number; cry?: number; blink?: boolean } = {}) {
  const wide = 1 + breath * 0.22 + cry * 0.1, [white, shade, orange, dark] = [0xf7f9fc, 0xc9d2e0, 0xf5a93a, 0xcf7c1f];
  at(g, 0, 0, 1, 0, () => {
    // Half folded wings, which come up with its voice
    for (const s of [-1, 1]) blob(g, s < 0 ? 0xa9b4c6 : 0x93a0b6, [[s * 22, 92], [s * (44 + cry * 34), 84 - cry * 44], [s * (52 + cry * 44), 130 - cry * 40], [s * 38, 210], [s * 10, 210]]);
    blob(g, shade, [[-29 * wide, 34], [29 * wide, 34], [44 * wide, 110], [46, 210], [-46, 210], [-44 * wide, 110]]);
    blob(g, white, [[-27 * wide, 20], [27 * wide, 20], [40 * wide, 105], [40, 210], [-43, 210], [-41 * wide, 105]]);
    g.save().rotateCanvas(-0.3 * cry - 0.22 * breath);
    // The beak, which shows how far down its throat goes
    const open = cry * (0.55 + 0.05 * sin(t * 44));
    g.save().translateCanvas(20, 6).rotateCanvas(open * 0.85);
    blob(g, dark, [[-4, -3], [22, -3], [50, 1], [44, 8], [18, 11], [-4, 9]]);
    if (cry > 0.1) blob(g, 0xe2445c, [[0, -4], [18, -6], [36, -1], [20, 4], [0, 4]]);
    g.restore();
    if (cry > 0.1) blob(g, 0x3a0c24, [[10, -10], [30, -8 - open * 30], [42, 4 - open * 8], [36, 12 + open * 26], [12, 16]]);
    g.save().translateCanvas(20, 2).rotateCanvas(-open * 0.6);
    blob(g, orange, [[-6, -11], [22, -10], [50, -2], [60, 9], [48, 6], [20, 5], [-6, 5]]);
    g.fillStyle(dark).fillEllipse(17, -3, 8, 2.6);
    g.restore();
    g.fillStyle(shade).fillCircle(0, 2, 35).fillStyle(white).fillCircle(-1, 0, 34);
    // Small eyes with a flat lid: it means it
    if (blink) line(g, 4, 0x4a5266, [[3, -8], [20, -8]]);
    else {
      g.fillStyle(0xffd84a).fillCircle(12, -8, 9).lineStyle(2, 0xe8743a).strokeCircle(12, -8, 9).fillStyle(0x10141f).fillCircle(14, -8, 4.2 - cry * 1.4).fillStyle(0xffffff).fillCircle(12.5, -9.8, 1.3);
      if (!cry) poly(g, white, [[0, -20], [24, -20], [24, -11], [0, -14]]);
      line(g, 3, 0x4a5266, cry ? [[1, -22], [22, -14]] : [[2, -14], [22, -11]]);
    }
    for (const k of [-1, 0, 1]) line(g, 4, white, [[-6 + k * 6, -30], [-14 + k * 8, -44 - cry * 9 + abs(k) * 5]]);
    g.restore();
  }, look < 0);
}
