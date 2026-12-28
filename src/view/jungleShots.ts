import { WORLD } from "../core/rules.ts";
import { type Face, LEVER, type Pose, SEATS, SWITCH, chair, controls, domeAir, domeGlass, headOf, pup, saucer } from "./diver.ts";
import { STAND } from "./PupView.ts";
import { drawReach } from "./figure.ts";
import { drawFitted } from "./parts.ts";
import { drawHeat } from "./reentry.ts";
import { type G, type P, at, blob, clamp, ease, glow, lerp, line, poly, rand, seg } from "./sea.ts";
import { mix } from "./tentacle.ts";
import { drawToucan, drawToucanBack, drawToucanFlight, wingsAt } from "./toucan.ts";

// The pictures of how the saucer was lost in the jungle. Each is drawn from the seconds since it began.

const { WIDTH: W, HEIGHT: H } = WORLD;
const { sin, cos, PI, min, max, abs, sqrt, floor } = Math;

/** The parts of the story in order, and how long each lasts. The last one goes on for good. */
const BEATS = [
  { id: "entry", secs: 4.4 },
  /** From inside: the pilots don't bat an eye. */
  { id: "cockpit", secs: 3.4 },
  { id: "blaze", secs: 2.4 },
  { id: "cruise", secs: 9 },
  /** Down into the clearing, and everyone gets off. */
  { id: "clearing", secs: 14.6 },
  /** They look into the jungle, until something in there catches their eye. */
  { id: "look", secs: 5 },
  /** It is a toucan. */
  { id: "toucan", secs: 4.6 },
  /** From behind the toucan: all of them watch it while their ship goes down behind them. It flies off over the quicksand, and they turn after it. */
  { id: "pov", secs: 15 },
] as const;
export type JungleBeat = (typeof BEATS)[number]["id"];

export function jungleAt(time: number) {
  let from = 0;
  for (const beat of BEATS) {
    if (time < from + beat.secs || beat === BEATS.at(-1)) return { id: beat.id, t: time - from };
    from += beat.secs;
  }
  throw new Error("There is always a last part");
}
/** When a part starts, in seconds. */
export const jungleStart = (id: JungleBeat) => BEATS.slice(0, BEATS.findIndex((b) => b.id === id)).reduce((sum, { secs }) => sum + secs, 0);

/** When things happen in a part, in seconds since it began. */
export const OPENING_AT = 5.4;
export const GROUNDED = { legs: 1.2, down: 3.6, door: 4.4, ramp: 5, out: 5.8, apart: 0.95, walk: 2.9, shut: 11.2 };
export const SEEN_AT = 3;
export const SINKING = { rim: 2.8, gone: 7, fly: 7.7, turn: 9, bubble: 11, end: 12.2 };

const smooth = (t: number) => 1 - (1 - clamp(t)) ** 2;
/** The baby gets off in the middle, with someone behind it. */
const CREW = 5, TINY = 2;
/** The one at the lever on the right, wherever they are. */
const LANKY = 1;

// ---- The way down ----

function space(g: G) {
  for (let i = 0; i < 50; i++) g.fillStyle(mix(0x070716, 0x14304a, (i / 49) ** 2)).fillRect(-30, i * 23, W + 60, 24);
  for (let i = 0; i < 120; i++) g.fillStyle(0xffffff, 0.3 + rand(i) * 0.6).fillCircle(rand(i * 3) * W, rand(i * 7) * 800, 0.7 + rand(i * 5) * 1.4);
}

/** Pieces of land on the part of the planet that shows: the angle, how far out from its middle, and how large. */
const LANDS = [[-1.98, 0.8, 0.2, 5], [-1.2, 0.84, 0.15, 9], [-0.72, 0.72, 0.2, 14], [-1.52, 0.6, 0.13, 21], [-2.5, 0.66, 0.16, 33], [-1.62, 0.93, 0.07, 40]] as const;

/** A blue world: mostly sea, with some green land and white cloud, seen from close by. */
function planet(g: G, x: number, y: number, r: number) {
  for (const [far, alpha] of [[1.1, 0.07], [1.06, 0.1], [1.03, 0.16], [1.012, 0.3]] as const) g.fillStyle(0x9fd6ff, alpha).fillCircle(x, y, r * far);
  for (let i = 0; i < 8; i++) g.fillStyle(mix(0x4fa6e4, 0x1f62ac, i / 7)).fillCircle(x, y, r * (1 - i * 0.035));
  for (const [a, d, size, seed] of LANDS) at(g, x + cos(a) * d * r, y + sin(a) * d * r, 1, a + PI / 2, () => {
    // Flatter towards the edge, where it is seen from the side
    const flat = sqrt(1 - d * d) * 0.9 + 0.08;
    const coast = (k: number) => Array.from({ length: 16 }, (_, i): P => { const b = (i / 16) * PI * 2, w = size * r * k * (0.78 + rand(seed + i) * 0.34 + 0.12 * sin(b * 2 + seed)); return [cos(b) * w, sin(b) * w * flat]; });
    blob(g, 0x7cc8e8, coast(1.1), 0.5);
    blob(g, 0x4f9a54, coast(1));
    blob(g, 0x2f7a44, coast(0.6), 0.8);
    blob(g, 0xb9b070, coast(0.22), 0.7);
  });
  for (let i = 0; i < 13; i++) {
    const a = -PI * (0.12 + rand(i * 17) * 0.76), d = 0.58 + rand(i * 13) * 0.38, wide = r * (0.1 + rand(i * 5) * 0.12);
    at(g, x + cos(a) * d * r, y + sin(a) * d * r, 1, a + PI / 2, () => { for (const [dx, dy, k] of [[0, 0, 1], [-0.5, 0.12, 0.6], [0.45, -0.1, 0.7]] as const) g.fillStyle(0xffffff, 0.6).fillEllipse(dx * wide, dy * wide * 0.3, wide * k, wide * k * 0.16); });
  }
}

/** The saucer in burning air. `heat` goes from 0 to 1, where its steel glows nearly white. */
function burning(g: G, t: number, x: number, y: number, size: number, turn: number, way: number, heat: number, faces: Face[]) {
  glow(g, x, y, 210 * size * heat, 0xff7a2a, 0.5 * heat);
  at(g, x, y, size, 0, () => {
    drawHeat(g, t * 1000, way, heat);
    g.rotateCanvas(turn);
    saucer(g, t, { faces, look: 1, dry: true });
    // Red first, then orange, then nearly white along the edge that meets the air
    const hot = mix(0xc8281a, 0xff7a24, clamp(heat * 2 - 0.8));
    for (const [w, h, y0, k, alpha] of [[185, 36, 1, 0, 0.62], [160, 27, 6, 0.45, 0.6], [118, 32, 12, 0.9, 0.85]] as const) g.fillStyle(mix(hot, 0xfff0b8, k * seg(heat, 0.5, 1)), alpha * heat).fillEllipse(0, y0, w, h);
    g.fillStyle(hot, 0.22 * heat).slice(-6, -10, 37, PI, 0).fillPath();
  });
}

function entry(g: G, t: number) {
  space(g);
  const k = t / 4.4, near = k * k;
  planet(g, lerp(470, 360, k), lerp(1330, 1420, k), lerp(560, 940, near));
  const heat = ease(seg(t, 1.1, 4.1));
  const x = lerp(-130, 330, smooth(t / 3.6)), y = lerp(130, 520, ease(t / 4.4));
  const shake = heat * 3;
  burning(g, t, x + sin(t * 61) * shake, y + cos(t * 53) * shake, lerp(0.75, 1.35, k), 0.18, 0.95, heat, ["open", "open", "open"]);
  glare(g, seg(t, 4.15, 4.4), 0xffd9a0);
}

function blaze(g: G, t: number) {
  // Down through ever thicker air, until there is only cloud
  for (let i = 0; i < 50; i++) g.fillStyle(mix(mix(0x3a1a2a, 0xb4532a, i / 49), mix(0x86b8a0, 0xf6e6b8, i / 49), ease(t / 2.4))).fillRect(-30, i * 23, W + 60, 24);
  const cool = 1 - ease(seg(t, 1.1, 2.3));
  for (let i = 0; i < 30; i++) {
    const near = 0.5 + rand(i), p = (rand(i * 7) + t * 1.7 * near) % 1;
    const x = rand(i * 3) * 1100 - 150 - p * 500, y = 1300 - p * 1500;
    line(g, 2.4 * near, 0xfff0c8, [[x, y], [x - 60 * near, y - 170 * near]], 0.35);
  }
  burning(g, t, 300 + sin(t * 71) * 5 * cool, lerp(500, 560, t / 2.4) + cos(t * 63) * 5 * cool, 2.05, lerp(0.18, 0.02, ease(t / 2.4)), 1.2, 0.15 + 0.85 * cool, ["drip", "teeth", "open"]);
  for (let i = 0; i < 16; i++) {
    const s = seg(t, 1.2 + rand(i) * 0.8, 2.2 + rand(i) * 0.5);
    if (s) cloud(g, rand(i * 3) * W, lerp(1350, rand(i * 5) * 1000, s), 1 + rand(i * 9) * 0.7, i);
  }
  glare(g, seg(t, 1.9, 2.4), 0xfdf6dc);
}

function cloud(g: G, x: number, y: number, size: number, seed: number) {
  for (let i = 0; i < 9; i++) {
    const d = i / 8 - 0.5;
    g.fillStyle(i % 2 ? 0xfdf6dc : 0xf1ecd0, 0.85).fillCircle(x + d * 330 * size, y + (rand(seed + i) - 0.5) * 40 * size, (78 - abs(d) * 90 + rand(seed * 3 + i) * 22) * size);
  }
}

const glare = (g: G, alpha: number, color: number) => void (alpha && g.fillStyle(color, alpha).fillRect(-40, -40, W + 80, H + 80));

// ---- The pilots ----

/** Eyelids that come halfway down, level and unmoved. In the scale of `drawHead`. */
function steely(g: G) {
  for (const s of [-1, 1]) {
    poly(g, 0xaad075, [[s * 4.6, -0.6], [s * 13.6, -1.4], [s * 13, -5.4], [s * 9, -6.4], [s * 5.4, -5]]);
    line(g, 1.2, 0x3a6a2c, [[s * 4.6, -0.5], [s * 13.6, -1.3]]);
  }
}

/** Fire going by behind glass. */
function fire(g: G, t: number) {
  for (let i = 0; i < 40; i++) g.fillStyle(mix(0xffb04a, 0x8f2418, i / 39)).fillRect(-60, i * 24 - 40, W + 120, 25);
  for (const [n, color, wide, fast] of [[9, 0xf4511e, 74, 1.3], [8, 0xff9a2a, 50, 1.8], [7, 0xffe27a, 26, 2.4]] as const)
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n) * 680 - 40 + sin(t * 3 + i * 2) * 14, p = (rand(i * 7 + wide) + t * fast) % 1, y = 1000 - p * 1300, w = wide * (0.7 + 0.5 * rand(i * 3));
      blob(g, color, [[x - w, y], [x - w * 0.5, y - 190], [x + sin(t * 9 + i) * 20, y - 400], [x + w * 0.5, y - 170], [x + w, y], [x, y + 130]], 0.6);
    }
}

/** The three of them from the front, through the dome. One is steely, one sweats and one grits its teeth. */
function cockpit(g: G, t: number) {
  const base = 846, desk = 876;
  g.save();
  // The ship shakes, and they hardly do
  const [jx, jy] = [sin(t * 67) * 3, cos(t * 59) * 4];
  g.translateCanvas(300, 570).scaleCanvas(0.98 + t * 0.025, 0.98 + t * 0.025).translateCanvas(-300, -760);
  fire(g, t);
  const flicker = 0.5 + 0.3 * sin(t * 17) + 0.2 * sin(t * 29);
  at(g, jx, jy, 1, 0, () => {
    domeAir(g, base, 900, 0.62);
    for (const x of SEATS) chair(g, x, x === 300 ? 612 : 670, 280);
  });
  // The wheel, a lever each, and one switch that is flipped, once
  const flick = seg(t, 1.5, 1.85) * (1 - seg(t, 2.2, 2.6));
  const crew: ReadonlyArray<Partial<Pose> & { hands: readonly P[] }> = [
    { eyes: "drip", hands: [[300 - LEVER, desk - 33]] },
    { eyes: "open", hat: steely, hands: [[lerp(262, 300 - SWITCH, ease(flick)), lerp(desk - 40, desk - 26, ease(flick))], [338, desk - 40]] },
    { eyes: "teeth", dry: true, body: "skirt", hands: [[300 + LEVER, desk - 33]] },
  ];
  const poses = crew.map(({ hands, ...one }, i) => {
    // Deep in their seats, so that the ends of their tentacles are down behind the desk
    const x = SEATS[i]!, size = 4.1, feet = (i === 1 ? 764 : 792) + STAND * size;
    const c = headOf({ x, feet, size });
    return { c, pose: { x, feet, size, tone: i, t, ...one }, hands: hands.map(([tx, ty]) => ({ to: { x: tx, y: ty }, side: tx < x ? -1 : 1, root: { x: tx < x ? -5 : 5, y: 15 }, bend: { x: tx + (tx < x ? -20 : 20), y: c.y + (i === 1 ? 84 : 70) }, tip: 1.7 })) };
  });
  for (const { c, pose, hands } of poses) {
    // Their hands go over the controls, and come after them
    pup(g, { ...pose, away: [hands.filter((h) => h.side < 0).length, hands.filter((h) => h.side > 0).length] });
    glow(g, c.x + 20, c.y - 10, 150, 0xff8a2a, 0.16 + 0.1 * flicker);
  }
  at(g, jx, jy, 1, 0, () => controls(g, t, desk, { flipped: t > 1.85 }));
  for (const { c, hands } of poses) for (const hand of hands) drawReach(g, { middle: c, size: 4.1 }, hand);
  at(g, jx, jy, 1, 0, () => {
    domeGlass(g, base, 912);
    // The top of the hull, as hot as the rest of it
    g.fillStyle(0x6a7099).fillEllipse(300, 1392, 2300, 1000).fillStyle(0xa9b0cf).fillEllipse(300, 1404, 2290, 1000).fillStyle(0xd6dcf2, 0.75).fillEllipse(270, 932, 640, 26);
    g.fillStyle(0xff5a24, 0.42 + 0.1 * flicker).fillEllipse(300, 1396, 2300, 1004).fillStyle(0xffc070, 0.45 + 0.15 * flicker).fillEllipse(300, 1560, 1900, 960);
    for (const x of [-20, 620]) line(g, 5, 0x8a4a5a, [[300 + (x - 300) * 0.62, 910], [x - (300 - x) * 0.1, 1300]], 0.7);
  });
  g.restore();
}

// ---- Over the trees ----

const HORIZON = 500, ROWS = 15;
/** Where the only opening is, how far off, and how wide. */
const GAP = { x: 2550, row: 8.6, wide: 158, deep: 1.75 };
const rowAt = (i: number) => { const k = i / (ROWS - 1); return { y: HORIZON + 14 + 690 * k ** 1.7, size: 0.16 + 1.5 * k ** 1.35 }; };

/** The top of a tree: a heap of leaves with light on it. */
function crown(g: G, x: number, y: number, r: number, haze: number, seed: number) {
  const tint = (c: number) => mix(c, 0xb9cf9a, haze);
  const green = [0x1f5a34, 0x2a6a38, 0x1d5240, 0x35733a][floor(rand(seed) * 4)]!;
  g.fillStyle(tint(0x103222)).fillEllipse(x, y + r * 0.35, r * 2.3, r * 1.7);
  for (let i = 0; i < 6; i++) {
    const a = PI + ((i + 0.5) / 6) * PI, d = r * (0.62 + rand(seed + i) * 0.2);
    g.fillStyle(tint(mix(green, 0x103222, 0.25))).fillCircle(x + cos(a) * d * 1.1, y + sin(a) * d * 0.62, r * 0.42);
  }
  g.fillStyle(tint(green)).fillEllipse(x, y - r * 0.12, r * 1.7, r * 1.1);
  if (r < 16) return;
  for (let i = 0; i < 7; i++) {
    const a = rand(seed * 3 + i) * PI * 2, d = rand(seed * 5 + i);
    g.fillStyle(tint(mix(green, 0xb4d860, 0.3)), 0.8).fillEllipse(x - r * 0.12 + cos(a) * d * r * 0.62, y - r * 0.28 + sin(a) * d * r * 0.3, r * 0.36, r * 0.17);
  }
}

function cruise(g: G, t: number) {
  for (let i = 0; i < 40; i++) g.fillStyle(mix(0x4f9a94, 0xf8e2a4, (i / 39) ** 1.3)).fillRect(-30, floor((i * HORIZON) / 40), W + 60, 15);
  glow(g, 440, HORIZON - 66, 230, 0xfff0b8, 0.6);
  g.fillStyle(0xfff6d4).fillCircle(440, HORIZON - 66, 40);
  // Smoothly along, and to a stop over the opening
  const stop = OPENING_AT + 1, speed = 470, slow = 2.6;
  const left = max(0, stop - t), cam = GAP.x - speed * (left > slow ? left - slow / 2 : (left * left) / (2 * slow));
  for (const [far, color, high, y] of [[0.03, 0x9cc0a0, 90, 6], [0.06, 0x7fae90, 56, 8]] as const) {
    const pts: P[] = Array.from({ length: 62 }, (_, i) => [i * 11 - 30, HORIZON + y - high * (0.5 + 0.3 * sin((i * 11 + cam * far) / 70) + 0.2 * sin((i * 11 + cam * far) / 31 + 1))]);
    poly(g, color, [...pts, [660, HORIZON + 40], [-30, HORIZON + 40]]);
  }
  for (let i = 0; i < 30; i++) g.fillStyle(mix(0x86a884, 0x123a26, min(1, i / 9))).fillRect(-30, HORIZON + i * 21, W + 60, 22);
  const landing = seg(t, stop + 0.25, 9), down = landing * landing * (3 - 2 * landing);
  const ship = { x: lerp(-160, 300, smooth(t / 2.4)), y: 330 + sin(t * 1.5) * 7 + down * 452, size: lerp(1.1, 0.62, down) };
  const gapY = rowAt(GAP.row + 0.4).y;
  const fly = () => at(g, ship.x, ship.y, ship.size, lerp(0.05, 0, ease(seg(t, stop - 2.4, stop))) + sin(t * 1.1) * 0.012, () => saucer(g, t, { look: t > OPENING_AT - 0.6 ? 0 : 1 }));
  let hole = false;
  for (let i = 0; i < ROWS; i++) {
    const { y, size } = rowAt(i), haze = 0.72 * (1 - i / (ROWS - 1)) ** 1.5;
    if (!hole && i > GAP.row) {
      hole = true;
      opening(g, 300 + (GAP.x - cam) * rowAt(GAP.row).size, gapY, rowAt(GAP.row).size);
    }
    // Once it is low enough it is behind the trees on this side
    if (i === ceilRow && down > 0.35) fly();
    const gap = 78, first = floor((cam - 340 / size) / gap) - 1, last = floor((cam + 340 / size) / gap) + 1;
    for (let n = first; n <= last; n++) {
      const seed = n * 13 + i * 97, wx = n * gap + rand(seed) * 50 + (i % 2) * 39;
      const inGap = ((wx - GAP.x) / GAP.wide) ** 2 + ((i - GAP.row) / GAP.deep) ** 2 < 1;
      if (inGap) continue;
      const tall = rand(seed * 7) > 0.93 ? 26 : 0;
      crown(g, 300 + (wx - cam) * size, y - tall * size + rand(seed + 5) * 12 * size, (54 + rand(seed + 3) * 22) * size, haze, seed);
    }
  }
  // Its shadow runs along with it
  if (down <= 0.35) {
    g.fillStyle(0x0a2418, 0.28).fillEllipse(ship.x - 30, 830, 190, 38);
    birds(g, t);
    fly();
  }
  glare(g, 1 - seg(t, 0, 0.9), 0xfdf6dc);
}
const ceilRow = 10;

/** The hole in the trees: shade under the ones behind it, and undergrowth with a bare patch at the bottom. */
function opening(g: G, x: number, y: number, size: number) {
  if (abs(x - 300) > 700) return;
  const wide = GAP.wide * size;
  const around = (seed: number, w: number, h: number, cy: number) => Array.from({ length: 13 }, (_, i): P => { const a = (i / 13) * PI * 2, k = 0.8 + rand(seed + i) * 0.4; return [x + cos(a) * w * k, y + cy + sin(a) * h * k]; });
  blob(g, 0x0c2a1e, around(3, wide * 1.35, 120 * size, 0));
  for (let i = 0; i < 11; i++) {
    const tx = x + (i / 10 - 0.5) * wide * 2;
    line(g, 7 * size, i % 2 ? 0x3a4a30 : 0x2a3a2a, [[tx, y - 90 * size], [tx + (rand(i) - 0.5) * 8, y + 20 * size]]);
  }
  blob(g, WOOD.grass, around(17, wide * 1.05, 52 * size, 42 * size));
  blob(g, WOOD.sand, around(29, wide * 0.62, 24 * size, 40 * size));
  for (let i = 0; i < 12; i++) g.fillStyle(i % 2 ? WOOD.blade : 0x3f6a34).fillEllipse(x + (rand(i) - 0.5) * wide * 1.7, y + (20 + rand(i * 3) * 48) * size, 22 * size, 9 * size);
  // Light falls in, and fades out on the way up
  for (let i = 0; i < 8; i++) poly(g, 0xfff3c0, [[x - wide * 0.55, y - (60 + i * 32) * size], [x + wide * 0.65, y - (60 + i * 32) * size], [x + wide * 0.62, y + 40 * size], [x - wide * 0.62, y + 40 * size]], 0.022);
}

function birds(g: G, t: number) {
  for (let i = 0; i < 6; i++) {
    const x = 720 - t * 85 - i * 26 + (i % 2) * 8, y = 455 - t * 9 + abs(i - 2.5) * 11, flap = sin(t * 9 + i) * 5;
    g.lineStyle(2, 0x1f3a34, 0.8).lineBetween(x - 8, y - flap, x, y).lineBetween(x, y, x + 8, y - flap);
  }
}

// ---- The clearing ----

export const WOOD = { sky: 0xd9e6a8, far: 0x7fa878, mid: 0x3f7450, near: 0x1f4a36, dark: 0x123327, grass: 0x4c7c3a, blade: 0x6a9c46, sand: 0x8b8450, light: 0xa39a62, wet: 0x716c42 };

function leaf(g: G, color: number, x: number, y: number, long: number, wide: number, angle: number, rib = 0) {
  at(g, x, y, 1, angle, () => {
    const edge = (s: number) => Array.from({ length: 11 }, (_, i): P => [(i / 10) * long, s * wide * sin(PI * (i / 10) ** 0.7)]);
    poly(g, color, [...edge(-1), ...edge(1).reverse()]);
    if (rib) line(g, max(1.5, wide * 0.07), rib, [[0, 0], [long * 0.94, 0]], 0.7);
  });
}

/** A fan of long leaves out of one place. */
function fern(g: G, t: number, x: number, y: number, size: number, color: number, seed: number) {
  for (let i = 0; i < 7; i++) leaf(g, i % 2 ? color : mix(color, 0x0a2018, 0.25), x, y, (70 + rand(seed + i) * 46) * size, 9 * size, -PI * (0.12 + (i / 6) * 0.76) + sin(t * 0.9 + i + seed) * 0.03);
}

/** The trees that stand around the clearing, up to the light that falls in from above. `floorY` is where they come out of the ground. */
function woods(g: G, t: number, floorY: number) {
  for (let i = 0; i < 40; i++) g.fillStyle(mix(WOOD.sky, WOOD.far, (i / 39) ** 0.8)).fillRect(-40, floor((i * floorY) / 40) - 30, W + 80, floorY / 40 + 32);
  for (const [n, color, w, seed] of [[13, mix(WOOD.far, WOOD.mid, 0.4), 22, 3], [9, WOOD.mid, 36, 11], [7, WOOD.near, 52, 29]] as const) {
    const layer = [13, 9, 7].indexOf(n);
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n) * 720 - 60 + (rand(seed + i) - 0.5) * 40, wide = w * (0.7 + rand(seed * 3 + i) * 0.6);
      // Nothing stands in the middle but what is far away
      if (layer && abs(x - 300) < (layer === 1 ? 110 : 190)) continue;
      const foot = floorY + layer * 8 + 4;
      poly(g, color, [[x - wide * 0.4, -40], [x + wide * 0.4, -40], [x + wide * 0.5, foot - 90], [x + wide * 1.1, foot], [x - wide * 1.1, foot], [x - wide * 0.5, foot - 90]]);
      if (layer) line(g, 3, mix(color, 0x9ccc6a, 0.25), [[x - wide * 0.28, 0], [x - wide * 0.3, foot - 100]], 0.5);
    }
    // Leaves overhead, open in the middle, and bushes at their feet
    for (let i = 0; i < 26; i++) {
      const x = (i / 25) * 720 - 60, d = abs(x - 300) / 360;
      const low = (layer ? 60 : 130) + d ** 1.6 * (330 + layer * 50) + rand(seed + i * 3) * 40 - (1 - d) * 120;
      g.fillStyle(mix(color, 0x0f2f22, rand(i * 7) * 0.3)).fillEllipse(x, low - 210, 130, 460);
      for (let k = 0; k < 3; k++) leaf(g, color, x + (k - 1) * 22, low, 52 + rand(i + k) * 24, 11, PI / 2 + (k - 1) * 0.6 + sin(t * 0.8 + i) * 0.04);
    }
    for (let i = 0; i < 16; i++) {
      const x = (i / 15) * 680 - 40;
      g.fillStyle(mix(color, 0x0f2f22, rand(i * 5 + seed) * 0.25)).fillEllipse(x, floorY + layer * 6, 90, (layer === 0 ? 120 : 50 + abs(x - 300) * 0.32) * (0.8 + rand(i + seed) * 0.4));
    }
  }
  for (const [x, long] of [[74, 420], [132, 300], [478, 350], [536, 460]] as const) {
    const vine: P[] = Array.from({ length: 24 }, (_, i) => [x + sin(i * 0.35 + x) * 7 + sin(t * 0.7 + x) * i * 0.35, (i / 23) * long - 10]);
    line(g, 4, 0x2f6238, vine);
    for (let i = 4; i < 23; i += 3) leaf(g, 0x3f7a40, vine[i]![0], vine[i]![1], 20, 6, i % 2 ? 0.5 : PI - 0.5);
  }
  // Light from the hole in the leaves, with specks in it
  for (let i = 0; i < 4; i++) poly(g, 0xfff6c8, [[210 + i * 12, -40], [390 - i * 12, -40], [540 - i * 34, floorY + 90], [80 + i * 34, floorY + 90]], 0.055);
  for (let i = 0; i < 26; i++) g.fillStyle(0xfffbe0, 0.35 + 0.3 * sin(t * 1.3 + i * 2)).fillCircle(130 + rand(i) * 340 + sin(t * 0.4 + i) * 14, ((rand(i * 3) * floorY + t * 9) % floorY), 1.2 + rand(i * 5) * 1.4);
}

/** Half as wide and as deep as the soft ground is, by the size of the saucer. It only looks like a bare patch. */
const POOL = { wide: 112, deep: 25 };
/** Its edge, from the right and round the near side first. It is no neat shape. */
const uneven = (a: number) => 1 + 0.09 * cos(2 * a) + 0.1 * sin(3 * a + 0.5) * sin(a) + 0.07 * sin(5 * a + 2) + 0.05 * sin(9 * a);
const patch = (x: number, y: number, size: number, from: number, to: number, more = 0): P[] => Array.from({ length: 41 }, (_, i) => {
  const a = lerp(from, to, i / 40), k = uneven(a);
  return [x + cos(a) * (POOL.wide * k + more) * size, y + sin(a) * (POOL.deep * k + more * 0.5) * size];
});
/** Fallen leaves, moss and pebbles on it. Those on this side come after the ship, except where it goes in. */
function litter(g: G, x: number, y: number, size: number, near: boolean, half: number) {
  for (let i = 0; i < 34; i++) {
    const a = rand(i * 3) * PI * 2, d = sqrt(rand(i * 7)) * 0.98, [dx, dy] = [cos(a) * POOL.wide * d * size, sin(a) * POOL.deep * d * size];
    if (dy > 0 !== near || (near && (dx / (half + 7)) ** 2 + (dy / (half * 0.19 + 5)) ** 2 < 1)) continue;
    const color = [WOOD.blade, WOOD.light, 0x5f7a3a, WOOD.wet, 0x9a7a44][i % 5]!;
    at(g, x + dx, y + dy, size, (rand(i) - 0.5) * 0.8, () => g.fillStyle(color, 0.75).fillEllipse(0, 0, 8 + rand(i * 5) * 13, 2.4 + rand(i * 9) * 2.6));
  }
}
/** How wide the saucer is where the ground cuts it, at some height on it: under its middle is positive. */
const cutAt = (v: number) => v > 28 ? 0 : v > 20 ? 59 * seg(v, 28, 20) : v > 3 ? lerp(59, 92, seg(v, 20, 3)) : v > -12 ? lerp(92, 40, seg(v, 3, -12) ** 2) : v > -47 ? 37 * sqrt(max(0, 1 - ((v + 10) / 37) ** 2)) : 0;
/** Its feet are this far under its middle, by its size, and its top is this far over it. */
const FEET = 48, TOP = 48;

interface Down {
  x: number;
  /** The level of the sand under the middle of the ship, and the size of the ship. */
  y: number;
  size: number;
  /** How far over the sand its feet are, or how deep in it if negative, by its size. */
  over: number;
  turn?: number;
  legs?: number;
  door?: number;
  ramp?: number;
  aboard?: number;
}

/** The ground of the clearing, with the saucer over it, on it or in it. */
function ground(g: G, t: number, { x, y, size, over, turn = 0, legs = 1, door = 0, ramp = 0, aboard = 0 }: Down, horizon: number) {
  const ry = POOL.deep * size;
  g.fillStyle(WOOD.grass).fillRect(-40, horizon, W + 80, H);
  // Undergrowth right up to it, on all sides but this one
  for (const [dx, k, big] of [[-262, 0.1, 0.8], [-196, 0, 0.62], [-128, -0.05, 0.5], [128, -0.05, 0.5], [190, 0, 0.62], [258, 0.1, 0.8], [-300, 0.4, 0.95], [292, 0.38, 0.95]] as const)
    fern(g, t, x + dx, horizon + 16 + k * 190, big, mix(WOOD.mid, WOOD.near, abs(dx) / 420), abs(dx) + big);
  poly(g, mix(WOOD.sand, WOOD.grass, 0.5), patch(x, y, size, 0, PI * 2, 5));
  poly(g, WOOD.sand, patch(x, y, size, 0, PI * 2));
  litter(g, x, y, size, false, 0);
  const sinking = over < 0, v = FEET + over;
  const shipY = y - v * size;
  if (!sinking) {
    // Its shadow, smaller and darker the lower it is
    const k = 1 - clamp(over / 260);
    g.fillStyle(0x5a4426, 0.12 + 0.24 * k).fillEllipse(x, y, (90 + 90 * k) * size, (18 + 14 * k) * size);
  }
  if (v > -TOP) at(g, x, shipY, size, turn, () => {
    drawFitted(g, (id) => id === "leg", 1 - legs);
    const faces: Face[] = ["open", "open", "open"];
    saucer(g, t, { faces: faces.map((f, i) => (i < aboard ? f : null)), hatch: door });
  });
  // Everything on this side of it, up to the line where it goes in
  const half = cutAt(v) * size, dip = half * 0.19;
  const cut: P[] = Array.from({ length: 21 }, (_, i) => { const a = PI - (i / 20) * PI; return [x + cos(a) * half, y + sin(a) * dip]; });
  if (sinking) {
    poly(g, WOOD.grass, [[-40, y], ...cut, [W + 40, y], [W + 40, H + 40], [-40, H + 40]]);
    poly(g, mix(WOOD.sand, WOOD.grass, 0.5), [[x - POOL.wide * uneven(PI) * size, y], ...cut, ...patch(x, y, size, 0, PI, 5)]);
    poly(g, WOOD.sand, [[x - POOL.wide * uneven(PI) * size, y], ...cut, ...patch(x, y, size, 0, PI)]);
    if (half > 2) line(g, 2.2 * size, WOOD.wet, cut);
  }
  litter(g, x, y, size, true, half);
  // Slow rings where it goes in, and only then
  for (let i = 0; i < 3 && half; i++) {
    const k = (t * 0.2 + i / 3) % 1, r = half + 20 * size * k;
    line(g, 1.6 * size, i % 2 ? WOOD.light : WOOD.wet, Array.from({ length: 25 }, (_, n): P => { const a = (n / 24) * PI; return [x + cos(a) * r, y + sin(a) * r * 0.19]; }), 0.6 * sin(k * PI));
  }
  // Grass over the edge of it
  for (let i = 0; i < 46; i++) {
    const a = rand(i) * PI, k = uneven(a), [bx, by] = [x + cos(a) * (POOL.wide * k + 4) * size + cos(a) * rand(i * 3) * 34, y + sin(a) * (POOL.deep * k + 4) * size + rand(i * 5) * 9];
    for (const n of [-1, 0, 1]) line(g, 1.6 * size, WOOD.blade, [[bx + n * 3, by], [bx + n * 6 + sin(t + i) * 1.4, by - (9 + rand(i * 7) * 7) * size]]);
  }
  for (let i = 0; i < 70; i++) {
    const by = y + ry + 22 * size + rand(i * 11) ** 1.2 * (H - y - ry), bx = rand(i * 13) * W;
    for (const k of [-1, 1]) line(g, 2, mix(WOOD.blade, WOOD.grass, 0.35), [[bx, by], [bx + k * 5, by - 9]]);
  }
  if (ramp) {
    const [top, foot] = rampOf({ x, y, size });
    const end: P = [lerp(top[0], foot[0], ramp), lerp(top[1], foot[1], ramp)];
    poly(g, 0x6a7099, [[top[0] - 13 * size, top[1]], [top[0] + 12 * size, top[1]], [end[0] + 14 * size, end[1] + 4], [end[0] - 14 * size, end[1] + 4]]);
    poly(g, 0xa9b0cf, [[top[0] - 11 * size, top[1]], [top[0] + 10 * size, top[1]], [end[0] + 12 * size, end[1]], [end[0] - 12 * size, end[1]]]);
    for (let i = 1; i < 6; i++) { const k = i / 6, mx = lerp(top[0], end[0], k), my = lerp(top[1], end[1], k); line(g, 2, 0x6a7099, [[mx - 10.5 * size, my], [mx + 10 * size, my]]); }
  }
}
/** Both ends of the ramp, once the ship stands. */
const rampOf = ({ x, y, size }: { x: number; y: number; size: number }): [P, P] => [[x - 39.5 * size, y - (FEET - 9) * size], [x - 72 * size, y + (POOL.deep + 7) * size]];

const STANDS = { x: 356, y: 800, size: 1.55 };
/** Where each of them goes once off the ramp. */
const SPOTS: readonly P[] = [[420, 1006], [330, 990], [246, 1012], [164, 992], [92, 1014]];

function clearing(g: G, t: number) {
  const { legs, down, door, ramp, out, apart, walk, shut } = GROUNDED;
  // Closer, once it is down
  const zoom = 1 + 0.27 * ease(seg(t, down - 0.4, out + 2.4));
  g.save().translateCanvas(300, 1100).scaleCanvas(zoom, zoom).translateCanvas(lerp(-300, -290, ease(seg(t, down, out))), -1100 + 48 * (zoom - 1));
  woods(g, t, 670);
  const k = clamp(t / down), over = 480 * (1 - k) ** 2.4 + (t < down ? 4 * sin(t * 2) * (1 - k) : 0);
  const left = max(0, min(3, CREW - floor((t - out) / apart + 1)));
  ground(g, t, { ...STANDS, over, legs: ease(seg(t, legs, legs + 1.2)), door: ease(seg(t, door, door + 0.6)) * (1 - ease(seg(t, shut + 0.6, shut + 1.2))), ramp: ease(seg(t, ramp, ramp + 0.7)) * (1 - ease(seg(t, shut, shut + 0.7))), aboard: t < out ? 3 : left, turn: 0.03 * sin(t * 1.4) * (1 - k) }, 670);
  // Leaves stir under it
  const wind = seg(t, 1.6, down) * (1 - seg(t, down, down + 0.8));
  for (let i = 0; i < 18 && wind; i++) {
    const p = (rand(i) + t * 0.7) % 1, s = i % 2 ? 1 : -1;
    g.fillStyle(WOOD.light, 0.5 * wind * (1 - p)).fillCircle(STANDS.x + s * (60 + p * 210), STANDS.y + 26 - sin(p * PI) * 24, 7 + p * 14);
  }
  const [top, foot] = rampOf(STANDS);
  const people = SPOTS.map((spot, i) => {
    const s = (t - out - i * apart) / walk;
    if (s <= 0) return null;
    // Down the ramp, and then over the grass, at one steady pace
    const [a, b] = [0.4, seg(s, 0.13, 1)];
    const [x, y] = b < a ? [lerp(top[0], foot[0], b / a), lerp(top[1], foot[1], b / a)] : [lerp(foot[0], spot[0], ease((b - a) / (1 - a))), lerp(foot[1], spot[1], ease((b - a) / (1 - a)))];
    return { x, feet: y, size: lerp(0.62, 1.05, seg(y, top[1], 1000)), body: i === LANKY ? "skirt" as const : undefined, tone: i, baby: i === TINY, duck: 1 - ease(seg(b, 0.02, 0.16)), walk: b < 1 ? t * 9 + i : 0, facing: b < 1 ? Math.sign((b < a ? foot[0] : spot[0]) - x) * 0.7 : 0 };
  }).filter((p) => p !== null);
  for (const p of people.sort((a, b) => a.feet - b.feet)) {
    g.fillStyle(0x1f3a1c, 0.3).fillEllipse(p.x, p.feet, 34 * p.size, 8 * p.size);
    // The door is lower than they are, so they come out bent down
    const { duck, x, feet, ...rest } = p;
    g.save().translateCanvas(x, feet).scaleCanvas(1 - 0.12 * duck, 1 - 0.56 * duck);
    pup(g, { ...rest, x: 0, feet: 0, lean: -0.25 * duck, t });
    g.restore();
  }
  g.restore();
  fern(g, t, 14, 1110, 1.7, WOOD.near, 4);
  fern(g, t, 616, 1116, 1.6, WOOD.near, 9);
}

/** The clearing once the ship is gone, with nothing to see but a bare patch. Also what is behind the levels of Goo Jungle. */
export function emptyClearing(g: G, t: number, { x, y, size }: Pick<Down, "x" | "y" | "size">, horizon: number) {
  woods(g, t, horizon);
  ground(g, t, { x, y, size, over: -FEET - TOP }, horizon);
}

/** Where they stand from the edge of the trees, and how large they are from there. */
const LOOKING: readonly P[] = [[300, 1002], [196, 990], [404, 1006], [100, 1004], [500, 990]];
const SIZE = 2.05;
/** When each turns round. */
const TURNS = [0, 0.32, 1.15, 0.75, 0.5];
const BEHIND = { x: 300, y: 742, size: 1.42 };

/** All of them in a row, on their feet. What each does is up to `how`. */
function row(g: G, t: number, size: number, how: (i: number, x: number) => Partial<Pose>, place = (p: P): P => p) {
  for (const i of [3, 4, 1, 2, 0]) {
    const [x, feet] = place(LOOKING[i]!);
    g.fillStyle(0x1f3a1c, 0.35).fillEllipse(x, feet, 34 * size, 8 * size);
    pup(g, { x, feet, size, tone: i, baby: i === TINY, t, body: i === LANKY ? "skirt" : undefined, lean: sin(t * 0.9 + i * 2) * 0.012, ...how(i, x) });
  }
}

/** Leaves at the edges of the picture, close by and dark. */
const FRAME = [[-20, 120, 260, 44, 0.5, 0], [-30, 330, 210, 36, 0.25, 1], [620, 90, 270, 46, 2.62, 2], [630, 330, 220, 38, 2.9, 3], [-30, 1060, 90, 24, -0.5, 4], [630, 1060, 90, 24, PI + 0.5, 5], [-10, 1110, 250, 46, -0.42, 6], [610, 1112, 250, 46, PI + 0.4, 7], [180, 1130, 170, 34, -1.1, 8], [430, 1132, 170, 34, -2, 9], [300, 1140, 110, 28, -1.5, 10], [120, -30, 230, 38, 1.25, 11], [480, -30, 210, 38, 1.9, 12]] as const;
function thicket(g: G, t: number, which = (_k: number) => true) {
  for (const [x, y, long, wide, angle, k] of FRAME) if (which(k)) leaf(g, k % 2 ? 0x0e2a1f : 0x123527, x, y, long, wide, angle + sin(t * 0.7 + k) * 0.03, 0x1f4d38);
}

function looking(g: G, t: number) {
  const zoom = 1.12 + 0.03 * ease(t / 5);
  g.save().translateCanvas(300, 900).scaleCanvas(zoom, zoom).translateCanvas(-300, -890);
  woods(g, t, 640);
  ground(g, t, { ...BEHIND, over: 0 }, 640);
  // All of them look one way, and then the other, and then all at the same thing
  row(g, t, SIZE, (i) => {
    let facing = 0;
    for (const [when, way] of [[0.6, -1], [1.8, 1], [SEEN_AT, 0]] as const) facing = lerp(facing, way, ease(seg(t, when + i * 0.07, when + 0.45 + i * 0.07)));
    return { facing };
  });
  g.restore();
  thicket(g, t);
}

/** High in the leaves, with the light behind it. */
function toucan(g: G, t: number) {
  for (let i = 0; i < 40; i++) g.fillStyle(mix(0xcfe09a, 0x2c5f40, (i / 39) ** 0.7)).fillRect(-40, i * 29 - 30, W + 80, 30);
  for (let i = 0; i < 18; i++) g.fillStyle([0x4f8a50, 0x86b468, 0x2f6844, 0xd8e8a0][i % 4]!, 0.28).fillCircle(rand(i * 3) * W, rand(i * 7) * H, 34 + rand(i * 5) * 70);
  const zoom = 1 + 0.05 * (t / 4.6), y = 720;
  g.save().translateCanvas(300, 560).scaleCanvas(zoom, zoom).translateCanvas(-300, -560);
  for (let i = 0; i < 9; i++) leaf(g, i % 2 ? 0x2f6a3e : 0x3d7f48, i * 80 - 30, y - 10, 130 + rand(i) * 50, 26, -PI / 2 + (rand(i * 3) - 0.5) * 1.5 + sin(t * 0.8 + i) * 0.03, 0x5a9a58);
  const bark = (up: number): P[] => Array.from({ length: 15 }, (_, i): P => [i * 52 - 60, y + up + sin(i * 0.9) * 5 - (i - 7) * 1.6]);
  at(g, 330, y - 34, 1.45, 0, () => drawToucan(g, t, () => {
    g.save().scaleCanvas(1 / 1.45, 1 / 1.45).translateCanvas(-330, 34 - y);
    poly(g, 0x3d2f22, [...bark(-35), ...bark(31).reverse()]);
    poly(g, 0x6b523a, [...bark(-31), ...bark(16).reverse()]);
    for (const [x, up, long] of [[30, -14, 60], [150, 2, 80], [470, -16, 50], [560, -4, 44]] as const) line(g, 4, 0x856848, [[x, y + up], [x + long, y + up - 2]], 0.8);
    g.restore();
  }));
  g.restore();
  thicket(g, t, (k) => k > 5);
}

/** How far its feet are over the ground, or how deep in it. By the time we look again it has begun. */
const depth = (t: number) => {
  const { rim, gone } = SINKING;
  return -6 - 34 * seg(t, 0, rim) - 60 * ease(seg(t, rim - 0.7, gone));
};
/** Where the toucan is after it leaves its branch in front of us, and how large: down over the quicksand, and up into the light. */
const FLIGHT = [[478, 372, 0.62], [430, 440, 0.6], [318, 566, 0.4], [196, 474, 0.24], [250, 300, 0.12], [300, 130, 0.04]] as const;
const LONG = 4;
function flightAt(s: number) {
  const k = clamp(s / LONG) * (FLIGHT.length - 1), i = min(FLIGHT.length - 2, floor(k)), u = k - i;
  const [a, b, c, d] = [i - 1, i, i + 1, i + 2].map((n) => FLIGHT[max(0, min(FLIGHT.length - 1, n))]!) as [typeof FLIGHT[number], typeof FLIGHT[number], typeof FLIGHT[number], typeof FLIGHT[number]];
  const on = (j: 0 | 1 | 2) => 0.5 * (2 * b[j] + (c[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * u ** 3);
  return { x: on(0), y: on(1), size: max(0.03, on(2)) };
}
/** The clearing from behind the toucan, a little higher up and further back. */
const BELOW = { x: 300, y: 690, size: 1.36 };

function pov(g: G, t: number) {
  const { gone, fly, turn, bubble } = SINKING;
  // Closer, for the two that turn to each other
  const zoom = 1.02 + 0.05 * ease(t / 12) + 0.2 * ease(seg(t, bubble + 0.7, bubble + 2.6));
  g.save().translateCanvas(300, 760).scaleCanvas(zoom, zoom).translateCanvas(-300, -760);
  woods(g, t, 580);
  ground(g, t, { ...BELOW, over: depth(t), turn: 0.07 * ease(seg(t, 1, 6)) }, 580);
  // The last of its air
  for (const [when, dx, r] of [[gone - 0.5, 12, 9], [gone + 0.1, -16, 7], [bubble, 0, 15]] as const) {
    const s = t - when;
    if (s > 0 && s < 0.7) g.fillStyle(WOOD.light).fillEllipse(BELOW.x + dx, BELOW.y - r * 0.4 * ease(s / 0.7), r * 2 * ease(s / 0.5), r * 1.7 * ease(s / 0.5)).fillStyle(0xffffff, 0.5).fillCircle(BELOW.x + dx - r * 0.35, BELOW.y - r * 0.8 * ease(s / 0.7), r * 0.2);
    if (s >= 0.7 && s < 1.7) g.lineStyle(2.4, WOOD.wet, 1.7 - s).strokeEllipse(BELOW.x + dx, BELOW.y, r * 2 + (s - 0.7) * 90, (r * 2 + (s - 0.7) * 90) * 0.24);
  }
  const flown = t - fly, bird = flightAt(flown);
  // Its shadow goes over the empty quicksand
  const over = seg(flown, 0.8, 1.5) * (1 - seg(flown, 1.9, 2.5));
  if (over) g.fillStyle(0x2a2414, 0.3 * over).fillEllipse(bird.x, BELOW.y + 4, 90, 15);
  row(g, t, 1.72, (i, x) => {
    // They don't take their eyes off it, and turn after it
    const u = t - turn - TURNS[i]!, way = x < 300 ? 1 : -1;
    const facing = u > 0 ? way * 1.5 * ease(u / 0.24) : max(-1.1, min(1.1, (bird.x - x) / 260));
    // Two of them turn to each other once it has sunk in, and it shows
    const glance = i < 2 ? seg(t, bubble + 1 + i * 0.25, bubble + 1.25 + i * 0.25) : 0;
    const eyes = glance ? "teeth" : u > 0.24 ? "back" : "open";
    return { eyes, facing: glance ? (i ? 0.9 : -0.9) : facing, walk: u > 0 && u < 0.5 ? t * 12 : 0 };
  }, ([x, y]) => [300 + (x - 300) * 0.88, y - 74]);
  g.restore();
  thicket(g, t, (k) => k !== 2 && k !== 3 && k !== 12);
  // Its branch gives a little when it leaves
  const spring = flown > 0 ? sin(flown * 14) * 0.03 * max(0, 1 - flown / 1.4) : 0;
  at(g, 660, 420, 1, spring, () => {
    for (const [x, long, angle] of [[-60, 90, -2.2], [-215, 70, -2.6], [-250, 74, 2.7], [-110, 80, 2.1]] as const) leaf(g, 0x1d4a34, x, -4, long, 17, angle + sin(t * 0.9 + x) * 0.04, 0x3a7a50);
    poly(g, 0x3d2f22, [[0, -20], [-265, -6], [-272, 0], [-265, 6], [0, 26]]);
    poly(g, 0x5a4531, [[0, -15], [-262, -3], [-262, 1], [0, 8]]);
    if (flown < 0) at(g, -182, -12, 0.62, 0, () => drawToucanBack(g, t, ease(seg(flown, -0.35, -0.08)) * (1 - 0.8 * ease(seg(flown, -0.08, 0)))));
  });
  if (flown >= 0 && flown < LONG) at(g, bird.x, bird.y, bird.size, -0.0012 * (478 - bird.x) * (1 - clamp(flown / LONG)), () => drawToucanFlight(g, wingsAt(flown), flown < 2.2 ? -0.5 : 0.5));
}

export const JUNGLE_SHOTS: Record<JungleBeat, (g: G, t: number) => void> = { entry, cockpit, blaze, cruise, clearing, look: looking, toucan, pov };
