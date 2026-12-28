import type Phaser from "phaser";
import { type Pose, headOf, pup } from "./diver.ts";
import { type G, type P, at, blob, glow, lerp, line, poly, rand } from "./sea.ts";
import { ANIMALS } from "./seaLife.ts";
import { mix } from "./tentacle.ts";
import { label } from "./theme.ts";

// La Ventana, in the south of Baja, as it looks from the water: the beach with Baja Joe's (https://bajajoe.com), and the
// kites over the bay. The desert ends here, and the way up out of the sea does too.

const { sin, cos, PI } = Math;
const W = 600;

const TEAL = 0x3c8f8c, ORANGE = 0xf0962e, CREAM = 0xf4e3c4, THATCH = 0x9a5a38, SAND = 0xf0d4a4;
const KITES = [[0xff5a4a, 0xffe27a], [0x3fc6e0, 0xffffff], [0xffa42e, 0x7a3fc0], [0xa6ee6c, 0x1f7f6a], [0xff7ac0, 0xffffff], [0xffe27a, 0x3f7fd0], [0x7a5cff, 0xa9f0ff], [0xffffff, 0xff5a4a]] as const;

export interface Light {
  /** The colour of the light, and how much of it is on everything. */
  color: number;
  much: number;
  /** Lamps are lit. */
  lamps: boolean;
}

function palm(g: G, x: number, y: number, tall: number, lean: number, light: (c: number) => number, seed: number) {
  const trunk = Array.from({ length: 9 }, (_, i): P => [x + lean * (i / 8) ** 1.7, y - (tall * i) / 8]);
  line(g, 8, light(0x6d4630), trunk);
  line(g, 4.6, light(0x9c6c48), trunk.map(([a, b]) => [a - 1, b]));
  const [cx, cy] = trunk.at(-1)!;
  for (let i = 0; i < 9; i++) {
    const a = -PI / 2 + (i - 4) * 0.46 + (rand(seed + i) - 0.5) * 0.2, long = tall * 0.3 + 18 + rand(seed * 3 + i) * 10;
    const rib = Array.from({ length: 8 }, (_, k): P => { const u = k / 7; return [cx + cos(a) * long * u, cy + sin(a) * long * u + u * u * long * 0.62]; });
    const under = rib.map(([a, b], k): P => [a - cos(a) * 1.5, b + 9 * sin((PI * k) / 7) + 1]);
    poly(g, light(i % 2 ? 0x3f8a4a : 0x2f6f42), [...rib, ...under.reverse()]);
  }
  g.fillStyle(light(0x7a4a2c)).fillCircle(cx - 4, cy + 4, 4).fillCircle(cx + 4, cy + 5, 4);
}

/** A tall cactus in a clay pot, like the three in front of the hotel. */
function potted(g: G, x: number, y: number, tall: number, light: (c: number) => number) {
  g.fillStyle(light(0x4c7a4e)).fillRoundedRect(x - 6, y - 14 - tall, 12, tall + 6, 6).fillStyle(light(0x7aa66a)).fillRoundedRect(x - 1.4, y - 10 - tall, 2.8, tall - 4, 1.4);
  poly(g, light(0xb5613a), [[x - 11, y - 16], [x + 11, y - 16], [x + 8, y], [x - 8, y]]);
  g.fillStyle(light(0xd07f50)).fillRoundedRect(x - 12.5, y - 19, 25, 6, 2);
}

/** A kite, seen from its rider's side. */
function kite(g: G, x: number, y: number, size: number, turn: number, [color, other]: readonly [number, number]) {
  at(g, x, y, size, turn, () => {
    const rim = (a: number, r: number): P => [cos(a) * r * 1.12, sin(a) * r + 20];
    const edge = (r: number, thin: number) => Array.from({ length: 13 }, (_, i) => { const u = i / 12; return rim(PI + u * PI, r - thin * (1 - sin(u * PI))); });
    poly(g, mix(color, 0x14142e, 0.35), [...edge(33, 0), ...edge(17, -13).reverse()]);
    poly(g, color, [...edge(31.5, 0), ...edge(18.5, -11).reverse()]);
    const part = (from: number, to: number) => { const [a, b] = [edge(31.5, 0), edge(18.5, -11)]; return [...a.slice(from, to), ...b.slice(from, to).reverse()]; };
    poly(g, other, part(5, 8));
    for (const i of [2, 10]) line(g, 1.6, other, [edge(31.5, 0)[i]!, edge(18.5, -11)[i]!]);
  });
}

/** The sail on the sign, with the sun, a palm and the sea in it. */
function sail(g: G, x: number, y: number, size: number) {
  at(g, x, y, size, 0, () => {
    poly(g, 0xffffff, [[-13, 24], [15, -26], [18, -6], [9, 19], [-4, 21]]);
    poly(g, TEAL, [[-7, 17], [13.5, -18], [15, -6], [7, 16]]);
    g.fillStyle(ORANGE).fillCircle(9.6, -6, 3.8);
    line(g, 1.6, 0xffffff, [[1, 13], [3, 4]]);
    for (const [a, b] of [[-3, 4], [0, 1], [6, 1.5], [8, 5]] as const) line(g, 1.5, 0xffffff, [[3, 4], [a + 0.4, b + 0.6]]);
    line(g, 1.4, 0xffffff, [[-3.5, 13.6], [7.5, 12.6]]);
  });
}

/** The front of Baja Joe's, with the sand it stands on at `y`. It is about 300 wide. */
function hotel(g: G, x: number, y: number, light: (c: number) => number, lamps: boolean) {
  const box = (left: number, top: number, wide: number, tall: number, color: number) => g.fillStyle(light(color)).fillRect(x + left, y + top, wide, tall);
  // Rooms on two floors, with a roof to do yoga on
  box(-150, -92, 112, 92, 0xd9c19c);
  box(-150, -92, 108, 92, CREAM);
  box(-154, -97, 118, 7, 0xc9a878);
  for (const k of [0, 1, 2]) line(g, 2, light(0x8a6a50), [[x - 148 + k * 52, y - 97], [x - 148 + k * 52, y - 110]]);
  line(g, 2, light(0x8a6a50), [[x - 148, y - 109], [x - 44, y - 109]]);
  for (const [left, top] of [[-140, -80], [-104, -80], [-68, -80], [-140, -36], [-68, -36]] as const) {
    g.fillStyle(lamps ? 0xffd98a : light(0x5f8f9c)).fillRoundedRect(x + left, y + top, 22, 26, 3);
    line(g, 2, light(0x8a5a3c), [[x + left + 11, y + top], [x + left + 11, y + top + 26]]);
  }
  box(-152, -48, 114, 4, 0xa8764a);
  g.fillStyle(light(TEAL)).fillRoundedRect(x - 106, y - 36, 26, 36, 3);
  // The other wing
  box(74, -62, 78, 62, 0xd9c19c);
  box(78, -62, 74, 62, CREAM);
  box(72, -67, 84, 7, 0xc9a878);
  g.fillStyle(light(0x2f6f8a)).fillRoundedRect(x + 88, y - 50, 52, 34, 3);
  // Painted on the wall: a kite over some waves
  kite(g, x + 122, y - 38, 0.3, 0.3, [light(0xff7a4a), light(0xffe27a)]);
  for (const k of [0, 1]) line(g, 2, light(0xa9e8ff), Array.from({ length: 9 }, (_, i): P => [x + 90 + i * 6, y - 24 + k * 5 + sin(i * 1.4 + k) * 1.8]));
  // The bar in the middle, open to the beach, under its thatched roof
  box(-38, -58, 112, 58, lamps ? 0x7a4428 : 0x5c3626);
  if (lamps) glow(g, x + 18, y - 30, 70, 0xffc56a, 0.7);
  for (let i = 0; i < 9; i++) g.fillStyle([0xffe27a, 0xa6ee6c, 0xff8a5a, 0x9fe6e0][i % 4]!).fillRoundedRect(x - 26 + i * 10.6, y - 47, 5, 11, 2);
  box(-30, -36, 96, 3, 0xb07a4c);
  box(-32, -20, 100, 20, 0x8a5434);
  box(-36, -23, 108, 5, 0xc8935c);
  for (const k of [-36, 18, 70]) line(g, 5, light(0x6d4630), [[x + k, y], [x + k, y - 62]]);
  poly(g, light(mix(THATCH, 0x2a1428, 0.3)), [[x - 58, y - 54], [x - 22, y - 108], [x + 58, y - 108], [x + 94, y - 54]]);
  poly(g, light(THATCH), [[x - 56, y - 59], [x - 21, y - 108], [x + 57, y - 108], [x + 92, y - 59]]);
  for (let i = 0; i < 16; i++) { const u = i / 15; line(g, 1.4, light(0xc4824f), [[x - 18 + u * 72, y - 104], [x - 50 + u * 136, y - 61 + (i % 2) * 5]], 0.7); }
}

/** Where the sign is, from the middle of the hotel. */
const SIGN = { x: 18, y: -83 };

/**
 * The beach, with the water's edge at `y`. In a `bay` it bends away to the right, under mountains and beside open water.
 * Otherwise it goes all the way across. Gives the words on it, to be moved along with it.
 */
export function drawVentana(scene: Phaser.Scene, g: G, y: number, { color, much, lamps }: Light, bay: boolean): Phaser.GameObjects.Text {
  const light = (c: number) => mix(c, color, much);
  const back = y - 74;
  if (bay) {
    // Far mountains inland, and the island out in the bay
    const peaks = (seed: number, high: number, right: number): P[] => [[-20, back + 8], ...Array.from({ length: 24 }, (_, i): P => { const u = i / 23; return [u * right, back - high * (1 - u) ** 0.5 * (0.62 + 0.38 * sin(i * 0.9 + seed)) + rand(seed + i) * 8]; }), [right, back + 8]];
    poly(g, light(0x8a6a9a), peaks(1, 118, 520));
    poly(g, light(0x6a4f78), peaks(4, 82, 440));
    poly(g, light(0x7a5f8c), [[452, back + 10], [476, back - 8], [500, back - 13], [520, back - 26], [548, back - 19], [566, back - 24], [590, back - 8], [620, back + 10]]);
    for (let i = 0; i < 9; i++) g.fillStyle(light(mix(0x7fc4c8, 0x3fa8b8, i / 8))).fillRect(0, back + 6 + i * 9, W, 10);
    for (let i = 0; i < 16; i++) g.fillStyle(0xffe9c0, 0.4).fillRect(430 + rand(i) * 150, back + 12 + i * 4, 14 + rand(i * 3) * 30, 1.4);
  }
  // Bushes and small white houses behind the beach
  const town = (u: number) => (bay ? 1 - u * 0.75 : 1);
  for (let i = 0; i < (bay ? 30 : 38); i++) {
    const u = rand(i * 3.7), x = u * (bay ? 450 : 640) - 10, s = town(u), by = back + 14 - rand(i * 5) * 26 * s + (bay ? u * 4 : 0);
    if (i % 4 === 0) {
      g.fillStyle(light(0xe8dcc8)).fillRect(x, by - 15 * s, 28 * s, 15 * s).fillStyle(light(0xb98f70)).fillRect(x - 1, by - 17 * s, 30 * s, 3 * s);
      g.fillStyle(lamps ? 0xffd98a : light(0x5f8f9c)).fillRect(x + 6 * s, by - 10 * s, 6 * s, 6 * s);
    } else g.fillStyle(light(i % 2 ? 0x5f7a48 : 0x49663f)).fillEllipse(x, by, (24 + rand(i) * 26) * s, (14 + rand(i * 7) * 12) * s);
  }
  const edge: P[] = bay
    ? [[-20, back], [330, back + 2], [450, back + 8], [506, back + 15], [470, back + 22], [410, back + 34], [372, back + 52], [350, y + 4], [-20, y + 4]]
    : [[-20, back], ...Array.from({ length: 17 }, (_, i): P => [i * 40 - 20, back + sin(i) * 3]), [640, y + 4], [-20, y + 4]];
  poly(g, light(mix(SAND, 0xffffff, 0.3)), edge);
  poly(g, light(SAND), edge.map(([a, b]): P => [a - (bay ? 5 : 0), b + 5]));
  const wet = bay ? 346 : 640;
  poly(g, light(0xc79f74), [[-20, y - 13], ...Array.from({ length: 17 }, (_, i): P => [(i / 16) * (wet + 20) - 20, y - 11 + sin(i * 0.8) * 3]), [wet, y + 4], [-20, y + 4]]);
  for (let i = 0; i < 26; i++) g.fillStyle(light(0xcfa878), 0.8).fillEllipse(rand(i) * (bay ? 330 : 590), y - 22 - rand(i * 3) * 30, 7, 2);

  const [hx, hy] = [bay ? 168 : 172, back + 26];
  palm(g, hx - 160, hy - 2, 132, -12, light, 1);
  palm(g, hx - 24, hy - 40, 108, 16, light, 2);
  hotel(g, hx, hy, light, lamps);
  palm(g, hx + 166, hy + 6, 118, 20, light, 3);
  if (!bay) palm(g, hx + 200, hy + 2, 88, 16, light, 4);
  for (const [i, tall] of [30, 38, 26].entries()) potted(g, hx - 128 + i * 24, hy + 9, tall, light);
  // Its sign, and its flag on the beach. In Baja the sign has only the sail on it, and no name
  const half = bay ? 62 : 22;
  g.fillStyle(light(0x24504c)).fillRoundedRect(hx + SIGN.x - half, hy + SIGN.y - 17, half * 2, 36, 7).fillStyle(TEAL).fillRoundedRect(hx + SIGN.x - half + 2, hy + SIGN.y - 16, half * 2 - 4, 32, 6);
  sail(g, hx + SIGN.x + (bay ? -44 : 0), hy + SIGN.y, 0.58);
  // Red chairs in the sun
  for (const dx of [-60, -22, 98]) {
    const [cx, cy] = [hx + dx, hy + 24];
    line(g, 5.4, light(0x8f2438), [[cx - 15, cy - 13], [cx - 4, cy], [cx + 19, cy]]);
    line(g, 3.4, light(0xe2445c), [[cx - 15, cy - 14], [cx - 4, cy - 1], [cx + 19, cy - 1]]);
    for (const k of [-2, 16]) line(g, 2, light(0x6d4630), [[cx + k, cy], [cx + k, cy + 6]]);
  }
  // Boards against the wall, and two kites waiting for the wind
  for (let i = 0; i < 4; i++) {
    g.save().translateCanvas(hx + 92 + i * 13, hy - 12).rotateCanvas(0.12);
    g.fillStyle(light(0x2b2450)).fillRoundedRect(-5.5, -23, 11, 38, 5.5).fillStyle(KITES[i]![0]).fillRoundedRect(-4.2, -21.5, 8.4, 35, 4.2).fillStyle(KITES[i]![1]).fillRect(-4.2, -7, 8.4, 6);
    g.restore();
  }
  // In Baja it lies up the beach, away from the water
  kite(g, hx + 42, hy + (bay ? 32 : 12), 0.62, 0.1, KITES[4]!);
  return label(scene, hx + SIGN.x + 13, 0, bay ? "BAJA JOE'S" : "", 14, "#ffffff", false).setDepth(-8.5).setData("y", hy + SIGN.y);
}

export interface Rider {
  /** How far from the shore, where it goes to and fro, and how large it is. */
  y: number;
  from: number;
  to: number;
  size: number;
  /** How high up its kite is, on a rope of this length. */
  high: number;
  secs: number;
  late: number;
  baby?: boolean;
}

/** A place on a kite drawn by `kite`, from where it is in the kite's own drawing. */
function onKite(x: number, y: number, size: number, turn: number, [a, b]: P): P {
  return [x + (a * cos(turn) - b * sin(turn)) * size, y + (a * sin(turn) + b * cos(turn)) * size];
}

/**
 * The four lines from the bar up to a kite. The two from the middle of the bar fly the front of the kite, and each splits in two
 * just under it, to two places on its leading edge. The two from the ends of the bar go to its wingtips, to steer it.
 */
function lines(g: G, bar: P, size: number, kx: number, ky: number, kiteSize: number, turn: number) {
  const along = (u: number): P => [bar[0] + u * 9 * size, bar[1] + u * 2 * size];
  const on = (p: P) => onKite(kx, ky, kiteSize, turn, p);
  /** A point on the inside of the arc of the kite, from one tip (0) to the other (1). */
  const inside = (u: number): P => { const a = PI + u * PI, r = 18.5 + 11 * (1 - sin(u * PI)); return [cos(a) * r * 1.12, sin(a) * r + 20]; };
  for (const side of [-1, 1]) {
    line(g, 0.9, 0xffffff, [along(side * 0.85), on([side * 35, 19])], 0.6);
    const ends = (side < 0 ? [0.3, 0.42] : [0.58, 0.7]).map((u) => on(inside(u)));
    const mid: P = [(ends[0]![0] + ends[1]![0]) / 2, (ends[0]![1] + ends[1]![1]) / 2];
    const from = along(side * 0.12);
    const split: P = [lerp(from[0], mid[0], 0.86), lerp(from[1], mid[1], 0.86)];
    line(g, 0.9, 0xffffff, [from, split], 0.6);
    for (const end of ends) line(g, 0.7, 0xffffff, [split, end], 0.6);
  }
}

/** A harness round the waist of a rider, and the loop from the middle of its bar hooked on to the front of it. */
function harness(g: G, pose: Pose, bar: P, way: number) {
  const { x, y, k } = headOf(pose);
  const turn = (pose.lean ?? 0) * 0.5;
  const at = (a: number, b: number): P => [x + (a * cos(turn) - b * sin(turn)) * k, y + (a * sin(turn) + b * cos(turn)) * k];
  const hook = at(way * 9, 13);
  line(g, 1.4 * k, 0x2b2450, [[bar[0], bar[1]], hook], 0.9);
  poly(g, 0x2b2450, [at(-12, 9.5), at(12, 9.5), at(11.5, 16.5), at(-11.5, 16.5)]);
  poly(g, 0xffa42e, [at(-11.5, 11.8), at(11.5, 11.8), at(11.2, 13.6), at(-11.2, 13.6)]);
  g.fillStyle(0xd9dbe8).fillCircle(hook[0], hook[1], 2.2 * k).fillStyle(0x2b2450).fillCircle(hook[0], hook[1], 1 * k);
}

/** On a board behind a kite, from one side to the other and back, sometimes off the water. */
function rides(g: G, t: number, sea: number, { y, from, to, size, high, secs, late, baby }: Rider, i: number) {
  const u = ((t + late) / secs) % 2, way = u < 1 ? 1 : -1, k = u < 1 ? u : 2 - u;
  const x = lerp(from, to, k), turn = 1 - Math.min(1, Math.min(k, 1 - k) * 9);
  // One jump each way
  const j = Math.max(0, 1 - Math.abs(k - 0.55) * 7), up = sin((j * PI) / 2) * 46 * size;
  const feet = sea + y - up + sin(t * 2.2 + i) * 2 * size;
  const lean = -way * (0.55 - turn * 0.5);
  const pose: Pose = { x, feet, size: size * 1.1, lean, facing: way * 0.7, tone: i % 4, baby, t };
  const head = headOf(pose), bar: P = [head.x + way * 21 * size, head.y + 2 * size];
  const [kx, ky] = [x + way * (44 + turn * -30) * size, sea + y - high - up * 0.5 + sin(t * 0.9 + i) * 7];
  if (!up) {
    g.fillStyle(0xffffff, 0.75).fillEllipse(x - way * 6 * size, feet + 5 * size, 50 * size, 6 * size);
    for (let n = 0; n < 6; n++) { const f = (t * 1.7 + n / 6) % 1; g.fillStyle(0xffffff, 0.8 * (1 - f)).fillCircle(x - way * (16 + f * 34) * size, feet + 2 * size - sin(f * PI) * 15 * size, (3.4 - f * 2) * size); }
  }
  lines(g, bar, size, kx, ky, 0.92 * size, way * 0.34);
  g.save().translateCanvas(x, feet + 1.5 * size).rotateCanvas(-way * 0.12 - (up ? way * 0.2 : 0)).scaleCanvas(size, size);
  g.fillStyle(0x2b2450).fillRoundedRect(-27, -3, 54, 7, 3.5).fillStyle(KITES[i % 8]![0]).fillRoundedRect(-25, -2.4, 50, 4.4, 2.2);
  g.restore();
  pup(g, { ...pose, hold: bar });
  harness(g, pose, bar, way);
  line(g, 4.2 * size, 0x2b2450, [[bar[0] - 9 * size, bar[1] - 2 * size], [bar[0] + 9 * size, bar[1] + 2 * size]]);
  kite(g, kx, ky, 0.92 * size, way * 0.34, KITES[i % 8]!);
}

/** What moves there: kites far and near, flags, the hot water that comes up in the sand round the bay, and rays that jump. */
export function ventanaLives(g: G, t: number, y: number, riders: readonly Rider[], bay: boolean) {
  const back = y - 74, hx = bay ? 168 : 172, hy = back + 26;
  // A string of small flags over the bar
  const cord = (u: number): P => [hx - 46 + u * 200, hy - 66 + sin(u * PI) * 16 - u * 6];
  line(g, 1.2, 0xffffff, Array.from({ length: 13 }, (_, i) => cord(i / 12)), 0.7);
  for (let i = 0; i < 12; i++) { const [a, b] = cord((i + 0.5) / 12); poly(g, KITES[i % 6]![0], [[a - 4.5, b], [a + 4.5, b], [a + sin(t * 4 + i) * 2.4, b + 9]]); }
  // The tall flag on the sand
  const fx = hx - 132, fy = hy + 36, wind = (k: number) => sin(t * 3.4 - k * 2.2) * 3 * k;
  line(g, 2.6, 0xe8eaf6, [[fx, fy], [fx, fy - 74]]);
  poly(g, TEAL, [...Array.from({ length: 8 }, (_, i): P => [fx + 1, fy - 74 + i * 8.4]), ...Array.from({ length: 8 }, (_, i): P => { const u = 1 - i / 7; return [fx + 8 + sin(u * PI * 0.86 + 0.42) * 17 + wind(u + 0.3), fy - 74 + u * 58]; })]);
  g.fillStyle(ORANGE).fillCircle(fx + 13 + wind(0.6), fy - 52, 4.4);
  line(g, 2, 0xffffff, Array.from({ length: 6 }, (_, i): P => [fx + 6 + i * 2.8 + wind(0.8), fy - 40 + sin(i * 1.3) * 1.6]));
  // Two of them have dug a hole to sit in where the water is hot, round the bay
  const [px, py] = [306, y - 14];
  if (bay) blob(g, 0xb98a5c, [[px - 38, py], [px - 20, py - 9], [px + 20, py - 9], [px + 38, py], [px + 20, py + 9], [px - 20, py + 9]]);
  if (bay) {
    for (const s of [-1, 1]) pup(g, { x: px + s * 15, feet: py + 13, size: 0.72, tone: s + 1, facing: -s * 0.5, eyes: "open", t });
    poly(g, 0x8fdcd8, [[px - 33, py + 1], [px + 33, py + 1], [px + 20, py + 8], [px - 20, py + 8]]);
    poly(g, 0xd9b27e, [[px - 39, py + 5], [px - 24, py + 7], [px + 24, py + 7], [px + 39, py + 5], [px + 24, py + 17], [px - 24, py + 17]]);
    for (let i = 0; i < 5; i++) { const u = (t * 0.22 + i / 5) % 1; g.fillStyle(0xffffff, 0.26 * sin(u * PI)).fillCircle(px - 22 + i * 11 + sin(t + i) * 4, py - 6 - u * 42, 4 + u * 8); }
  }
  // A ray clears the water every so often
  const leap = ((t + 3) % 9) / 1.5;
  if (leap < 1) {
    const [rx, ry] = [(bay ? 380 : 470) + leap * 60, y + (bay ? 6 : 96) - sin(leap * PI) * 58];
    at(g, rx, ry, 0.34, lerp(-0.7, 0.8, leap), () => ANIMALS.manta(g, t * 3));
  }
  riders.forEach((one, i) => rides(g, t, y, one, i));
}

/** Kites a long way off, too small to see who holds them. */
export function farKites(g: G, t: number, y: number, left: number, right: number, count: number) {
  for (let i = 0; i < count; i++) {
    const x = lerp(left, right, (i + 0.5) / count) + sin(t * (0.12 + rand(i) * 0.1) + i * 2) * 34, high = 34 + rand(i * 3) * 92, size = 0.2 + rand(i * 5) * 0.16;
    const way = cos(t * (0.12 + rand(i) * 0.1) + i * 2) > 0 ? 1 : -1;
    line(g, 0.8, 0xffffff, [[x - way * 12, y - 2], [x, y - high]], 0.35);
    g.fillStyle(0x2b2450).fillEllipse(x - way * 12, y - 4, 3, 7);
    g.fillStyle(0xffffff, 0.8).fillRect(x - way * 12 - 6, y - 1, 12, 1.6);
    kite(g, x, y - high, size, sin(t * 0.7 + i) * 0.2 + way * 0.2, KITES[i % 8]!);
  }
}
