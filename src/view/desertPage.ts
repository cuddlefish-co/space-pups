import type Phaser from "phaser";
import { combing, drawCrash, drawHardHat } from "./crash.ts";
import { pup } from "./diver.ts";
import { worlds, CRASH_WORLD } from "./library.ts";
import { drawPart } from "./parts.ts";
import { type G, type P, at, blob, clamp, glow, lerp, line, poly, rand, waves } from "./sea.ts";
import { mix } from "./tentacle.ts";
import { type Levels, Strips, type Trek, alive, between, ground, rock, shade, sky, stars, swell, wayThrough } from "./trek.ts";
import { type Rider, drawVentana, ventanaLives } from "./ventana.ts";

// The page of Baja Blastoff: from the wreck across the desert, combing it for a night, and down to the sea at La Ventana.

const { sin, cos, PI, max } = Math;
const W = 600;
const DARK = 0x1d1030, LIGHT = 0xffd9a0;
const LAND = 46;
/** The list of the pieces and the button under it are above here. */
const START = 800;
/** Where two of the crew comb the desert: the first thing on the way down from the wreck. */
const COMBERS = START + 100;
/** How far below the last card the sand meets the water. */
const SHORE = 330;

/** A cardón, the tall cactus of Baja, about 130 high. */
function cardon(g: G, x: number, y: number, size: number, color: number, seed: number) {
  const lit = mix(color, 0xffe0a0, 0.22);
  const post = (dx: number, dy: number, wide: number, tall: number) => {
    g.fillStyle(color).fillRoundedRect(x + dx * size, y + dy * size, wide * size, tall * size, (Math.min(wide, tall) * size) / 2);
    if (tall > 30) g.fillStyle(lit, 0.7).fillRoundedRect(x + (dx + wide * 0.62) * size, y + (dy + 6) * size, 2.4 * size, (tall - 14) * size, 1.2 * size);
  };
  const up = rand(seed) * 14;
  post(-9, -128, 18, 134);
  post(-38, -58 - up, 36, 12);
  post(-38, -98 - up, 13, 52);
  post(4, -44, 34, 12);
  post(26, -86, 13, 54);
  if (rand(seed * 3) < 0.4) return;
  post(6, -78 - up, 24, 10);
  post(20, -112 - up, 11, 44);
}

/** A flat-topped hill in stripes, with its foot at `y`. */
function mesa(g: G, x: number, y: number, wide: number, tall: number, color: number) {
  [0xb8604a, 0xd98a5c, 0xa04f48, 0xe0a070, 0x8f4648].forEach((stripe, i) => {
    const row = (k: number): [P, P] => [[x - wide * (0.38 + k * 0.024), y - tall * (1 - k / 5)], [x + wide * (0.38 + k * 0.024), y - tall * (1 - k / 5)]];
    const [[a, b], [c, d]] = [row(i), row(i + 1)];
    poly(g, mix(stripe, color, 0.25), [a, b, d, c]);
  });
}

/** A crested caracara, the eagle of Mexico, seen from below with its wings spread. `flap` goes from -1 to 1 as they beat. Faces right, and left when `way` is -1. */
function caracara(g: G, x: number, y: number, size: number, flap: number, way: number) {
  g.save().translateCanvas(x, y).scaleCanvas(size * way, size);
  const [brown, cream, dark] = [0x3a2a24, 0xf2ead8, 0x1c1418];
  const reach = 0.8 + 0.2 * flap;
  for (const side of [-1, 1]) {
    const at = (a: number, b: number): P => [a, b * side * reach];
    poly(g, brown, [at(6, 2), at(7, 14), at(4, 26), at(-2, 31), at(-7, 29), at(-9, 20), at(-8, 2)]);
    // Pale patches near the tips, and the long feathers at the end spread like fingers
    poly(g, cream, [at(5, 17), at(4, 24), at(-3, 26), at(-4, 19)]);
    for (const k of [0, 1, 2]) line(g, 1.6, dark, [at(-2 - k * 2.4, 29 - k * 1.5), at(-3 - k * 2.6, 34 - k * 2)]);
  }
  poly(g, cream, [[-8, -3], [-20, -5], [-20, 5], [-8, 3]]);
  g.fillStyle(dark).fillRect(-20, -5, 3, 10);
  g.fillStyle(brown).fillEllipse(-1, 0, 20, 9);
  g.fillStyle(cream).fillEllipse(8, 0, 8, 7).fillCircle(11, 0, 4);
  g.fillStyle(dark).fillCircle(11.5, 0, 2.2);
  g.fillStyle(0xff7a3a).fillCircle(13.4, 0, 1.4);
  poly(g, 0xc9d4e0, [[14.6, -1.4], [18, 0], [14.6, 1.4]]);
  g.restore();
}

/** A crested caracara sitting up straight, with its feet at `y`. */
function perched(g: G, x: number, y: number, size: number, way: number) {
  g.save().translateCanvas(x, y).scaleCanvas(size * way, size);
  const [brown, cream, dark] = [0x3a2a24, 0xf2ead8, 0x1c1418];
  line(g, 1.6, 0xffc531, [[-2, 0], [-2, -5]]);
  line(g, 1.6, 0xffc531, [[2, 0], [2, -5]]);
  poly(g, cream, [[-5, -7], [-8, 1], [-4, 2], [-1, -5]]);
  poly(g, dark, [[-8, 1], [-8.4, 3], [-4.2, 4], [-4, 2]]);
  g.fillStyle(brown).fillEllipse(-1, -13, 12, 18);
  g.fillStyle(cream).fillEllipse(1, -19, 9, 9);
  for (const k of [0, 1, 2]) line(g, 0.8, brown, [[-2.5, -21 + k * 2.4], [4, -20 + k * 2.4]], 0.7);
  g.fillStyle(cream).fillCircle(2, -25, 4);
  g.fillStyle(dark).slice(1.5, -25.5, 4.3, PI, 0).fillPath();
  g.fillStyle(0xff7a3a).fillCircle(4, -24.5, 1.7);
  poly(g, 0xc9d4e0, [[5, -25.8], [8.6, -23.8], [5, -22.6]]);
  g.restore();
}

/** Cinderblocks between two corners, laid in rows that are each half a block along from the one under them. The rows count from `top`, so a piece drawn again lines up. */
function cinderblocks(g: G, left: number, top: number, right: number, bottom: number, from = left, to = right, below = top) {
  const [wide, tall] = [24, 12];
  [from, to] = [Math.max(from, left), Math.min(to, right)];
  g.fillStyle(0x5d5a66).fillRect(from, below, to - from, bottom - below);
  for (let row = 0, y = top; y < bottom; row++, y += tall) {
    if (y + tall <= below) continue;
    for (let x = left - (row % 2 ? wide / 2 : 0); x < right; x += wide) {
      const [a, b] = [Math.max(x + 1, from), Math.min(x + wide - 1, to)];
      if (b <= a) continue;
      const [high, low] = [Math.max(y + 1, below), Math.min(y + tall - 1, bottom)];
      if (low > high) g.fillStyle(mix(0x9a96a2, 0x7f7b8a, rand(row * 13 + x * 0.7))).fillRect(a, high, b - a, low - high);
    }
  }
}

/** Oilcloth over something, bright and covered in flowers. */
function oilcloth(g: G, x: number, y: number, wide: number, tall: number, base = 0x2fb6c4) {
  g.fillStyle(base).fillRect(x, y, wide, tall);
  for (let row = 0; row * 9 < tall + 4; row++) {
    for (let col = 0; col * 12 < wide + 6; col++) {
      const [fx, fy] = [x + col * 12 + (row % 2) * 6 + 3, y + row * 9 + 3];
      if (fx > x + wide - 1 || fy > y + tall - 1) continue;
      const petals = [0xff5a7a, 0xffe27a, 0xff8a3a, 0xffffff][(row * 3 + col) % 4]!;
      g.fillStyle(0x3f9a4a).fillEllipse(fx + 2.4, fy + 1.6, 4, 2);
      g.fillStyle(petals).fillCircle(fx, fy, 1.9).fillStyle(0xe2445c).fillCircle(fx, fy, 0.8);
    }
  }
}

/** A white plastic chair, seen from the side, with its feet at `y`. `way` is the way it faces. */
function chair(g: G, x: number, y: number, way: number, color = 0xf4f1ea) {
  const dark = mix(color, DARK, 0.35);
  const pt = (dx: number, dy: number): P => [x + dx * way, y + dy];
  // Splayed legs, the seat, and a back that leans out a little
  line(g, 2.4, dark, [pt(-8, 0), pt(-6, -13)]);
  line(g, 2.4, dark, [pt(9, 0), pt(7, -13)]);
  line(g, 2.6, color, [pt(-9, 0), pt(-7, -13)]);
  line(g, 2.6, color, [pt(8, 0), pt(6, -13)]);
  poly(g, color, [pt(-9, -15), pt(9, -15), pt(8, -12), pt(-8, -12)]);
  poly(g, color, [pt(-9, -15), pt(-12, -31), pt(-8, -32), pt(-6, -15)]);
  line(g, 1.2, dark, [pt(-8, -12), pt(8, -12)], 0.7);
}

/** A table with oilcloth over it, with its feet at `y`. */
function table(g: G, x: number, y: number) {
  line(g, 2.6, 0x8a8aa0, [[x - 12, y], [x - 10, y - 18]]);
  line(g, 2.6, 0x8a8aa0, [[x + 12, y], [x + 10, y - 18]]);
  poly(g, mix(0xff5a7a, DARK, 0.3), [[x - 21, y - 21], [x + 21, y - 21], [x + 23, y - 9], [x - 23, y - 9]]);
  oilcloth(g, x - 21, y - 21, 42, 11, 0xff5a7a);
  // Its hem
  line(g, 1.6, 0xffe27a, [[x - 23, y - 9], [x + 23, y - 9]]);
}

/** The counter of the stand, between `from` and `to`: oilcloth on top and cinderblocks under it. It goes in front of whoever is serving. */
function counter(g: G, x: number, y: number, from: number, to: number) {
  cinderblocks(g, x - 74, y - 96, x + 74, y - 2, from, to, y - 30);
  oilcloth(g, from, y - 39, to - from, 10, 0x2fb6c4);
  g.fillStyle(0x1f7f8a).fillRect(from, y - 30, to - from, 2);
}

/** Where the floor is beside the stand, by the edge of the road. */
const curb = (sy: number, x: number) => sy + 14 - (x + 10) * 0.0968;

/** Tacos all night, with one of the crew behind the counter. A cinderblock stand, with tables and plastic chairs out front. */
function stand(g: G, x: number, y: number) {
  glow(g, x, y - 60, 150, 0xffc56a, 0.45);
  shade(g, x + 40, y, 280, DARK);
  cinderblocks(g, x - 74, y - 96, x + 74, y - 2);
  // The window they serve from, lit up inside
  g.fillStyle(0x4a4450).fillRect(x - 62, y - 82, 124, 44).fillStyle(0xffe6a8).fillRect(x - 60, y - 80, 120, 40);
  counter(g, x, y, x - 80, x + 80);
  for (let i = 0; i < 8; i++) g.fillStyle(i % 2 ? 0xfff1d6 : 0xe2445c).fillRect(x - 84 + i * 21, y - 116, 21, 22).fillCircle(x - 73.5 + i * 21, y - 94, 10.5);
  // Out front: a table under oilcloth, with chairs round it
  const tx = x + 136;
  chair(g, tx - 30, curb(y, tx - 30), 1);
  table(g, tx, curb(y, tx) - 2);
  chair(g, tx + 31, curb(y, tx + 31), -1, 0xe2445c);
  chair(g, x - 96, curb(y, x - 96) - 2, 1, 0xe2445c);
}

export function drawDesertPage(scene: Phaser.Scene, { gap, count, next }: Levels): Trek {
  const last = (count - 1) * gap;
  const below = 560;
  const sea = last + SHORE;
  const along = (part: number) => lerp(START, last, part);
  const colors: Array<readonly [number, number]> = [[LAND, 0x8a4a3c], [250, 0x6e3630], [START, 0x5e3238], [along(0.2), 0x44305c], [along(0.55), 0x35305f], [along(0.76), 0x6a4468], [along(0.92), 0xc87a58], [last + 60, 0xe3ab78], [sea, 0xecc490]];
  const base = (y: number) => between(colors, y);
  const water: Array<readonly [number, number]> = [[sea, 0x7fd8d0], [sea + 60, 0x35a9b4], [last + below + 120, 0x1d6f92]];

  const strips = new Strips(scene);
  const above = strips.add(-520, LAND + 60);
  sky(above, [[-520, 0x24123f], [-160, 0x3a1d52], [LAND + 20, 0xd2694a]]);
  stars(above, -520, LAND, 90, 160);
  glow(above, 262, -14, 90, 0xffd9a0, 0.45);
  above.fillStyle(0xffe3b8).fillCircle(262, -14, 40);
  for (const [x, wide, tall] of [[52, 120, 96], [204, 74, 60], [560, 150, 74]] as const) poly(above, 0x6b3040, [[x - wide / 2, LAND + 16], [x - wide * 0.4, LAND + 16 - tall], [x + wide * 0.4, LAND + 16 - tall], [x + wide / 2, LAND + 16]]);

  const [lake, road, hills] = [along(0.42), along(0.62), along(0.84)];
  // They comb the desert first, just below the wreck
  const here = COMBERS;
  const way = wayThrough([[150, START], [170, along(0.2)], [140, lake], [176, road - 130], [220, road + 60], [190, hills - 180], [236, hills], [150, last + 50]]);
  const combed = (g: G, from: number, to: number) => {
    if (to <= from) return;
    for (let i = 0; i < 9; i++) {
      const points: P[] = [];
      for (let y = from; ; y = Math.min(to, y + 12)) {
        points.push([way(y) + (i - 4) * 10, y]);
        if (y >= to) break;
      }
      line(g, 2.4, 0x2a1428, points, 0.45);
      line(g, 1.2, LIGHT, points.map(([x, y]) => [x + 2.2, y]), 0.35);
    }
  };

  const rows = Math.round((last + 70 - LAND) / 118);
  const each = (last + 70 - LAND) / rows;
  for (let i = 0; i <= rows; i++) {
    const y = LAND + i * each;
    const g = strips.add(y - 170, y + 250);
    const color = i % 2 ? base(y) : mix(base(y), DARK, 0.1);
    const edge = swell(y, i ? 22 : 6, i * 2.3);
    ground(g, edge, y + 240, color, mix(color, LIGHT, 0.3));
    for (let k = 0; k < 4; k++) {
      const [x, wide] = [rand(i * 9 + k * 5) * W, 60 + rand(i + k * 3) * 90];
      for (const down of [0, 7, 14]) line(g, 1.6, mix(color, DARK, 0.2), Array.from({ length: 9 }, (_, m): P => [x + (m / 8 - 0.5) * wide, edge(x) + 34 + k * 24 + down + sin(m * 0.9 + k) * 3]), 0.6);
    }
    combed(g, max(START - 40, y + 14), Math.min(here, y + each + 14));
    if (y < START - 40) {
      if (i > 2 && i % 2) cardon(g, 566, edge(566) + 24, 0.55, 0x4d2a33, i);
    if (i === 5) perched(g, 566, edge(566) + 24 - 128 * 0.55, 0.75, -1);
      continue;
    }
    if (i % 2) rock(g, 20 + rand(i * 3) * 270, edge(100) + 60, 9 + rand(i) * 12, mix(color, DARK, 0.2), i);
    const cactus = mix(0x2f4a44, color, 0.12);
    const part = (y - START) / (last - START);
    if (part > 0.04 && part < 0.32) for (const [k, spot] of [26, 84, 246, 306].entries()) {
      if (rand(i * 5 + k) < 0.3) continue;
      const x = spot + (rand(i * 7 + k) - 0.5) * 34;
      shade(g, x, edge(x) + 24, 60, DARK);
      const size = 0.55 + rand(i * 3 + k) * 0.5;
      cardon(g, x, edge(x) + 22, size, cactus, i * 5 + k);
      // Now and then a caracara keeps watch from the top
      if (rand(i * 11 + k * 7) < 0.2) perched(g, x, edge(x) + 22 - 128 * size, 0.7 + size * 0.4, rand(i + k) < 0.5 ? 1 : -1);
    } else if (i % 3 === 1 && part < 0.95) cardon(g, i % 2 ? 24 : 304, edge(i % 2 ? 24 : 304) + 24, 0.6, cactus, i);
  }

  // A dry lake, cracked all over, with the moon in the last of its water
  const g1 = strips.add(lake - 100, lake + 100);
  g1.fillStyle(0x9d93b8).fillEllipse(230, lake, 620, 176).fillStyle(0xb8aed0).fillEllipse(230, lake + 4, 596, 160);
  for (let i = 0; i < 46; i++) {
    const [a, far, r] = [rand(i) * PI * 2, Math.sqrt(rand(i * 3)), 16 + rand(i * 5) * 16];
    const [x, y] = [230 + cos(a) * far * 270, lake + 4 + sin(a) * far * 68];
    line(g1, 1.6, 0x7f7499, Array.from({ length: 7 }, (_, m): P => [x + cos((m / 6) * PI * 2 + i) * r, y + sin((m / 6) * PI * 2 + i) * r * 0.4]), 0.8);
  }
  g1.fillStyle(0x24305c).fillEllipse(128, lake + 8, 172, 44);
  glow(g1, 128, lake + 8, 34, 0xffe9c8, 0.5);
  g1.fillStyle(0xffe9c8).fillEllipse(128, lake + 8, 42, 15);
  // The road to the coast, and the stand beside it
  const g2 = strips.add(road - 220, road + 110);
  for (const [up, color, tall] of [[-6, 0x5c4a78, 76], [0, 0x2b2444, 64]] as const) poly(g2, color, [[-10, road + up + 20], [610, road + up - 40], [610, road + up - 40 + tall], [-10, road + up + 20 + tall]]);
  for (let i = 0; i < 9; i++) {
    const x = i * 74 - 10, dash = (dx: number, dy: number): P => [x + dx, road + 49 + dy - (x + dx) * 0.098];
    poly(g2, 0xffd46b, [dash(0, 0), dash(40, 0), dash(40, 5), dash(0, 5)]);
  }
  const [sx, sy] = [112, road - 4];
  stand(g2, sx, sy);
  // Striped hills in the first light
  const g3 = strips.add(hills - 330, hills + 80);
  mesa(g3, 90, hills - 150, 210, 120, base(hills - 150));
  mesa(g3, 262, hills - 118, 120, 78, base(hills - 120));
  mesa(g3, 96, hills + 30, 250, 128, base(hills));

  // A few of the pieces that aren't found yet lie half buried in the sand, small, next to their levels
  const entries = worlds().find(({ id }) => id === CRASH_WORLD)?.entries ?? [];
  const clear = [[lake, 130], [road - 20, 150], [hills - 60, 150], [COMBERS, 120]] as const;
  let shown = 0;
  entries.forEach(({ file }, i) => {
    const part = file.goals.find((goal) => goal.part)?.part, y = i * gap + 6;
    if (!part || i <= next + 1 || y < START + 40 || clear.some(([place, room]) => Math.abs(place - y) < room)) return;
    if (shown++ % 3) return;
    const g = strips.add(y - 40, y + 40), x = i % 2 ? 60 + rand(i) * 40 : 220 + rand(i) * 44, sand = base(y);
    g.fillStyle(mix(sand, DARK, 0.35)).fillEllipse(x, y + 14, 50, 14);
    at(g, x, y, 0.7, (rand(i * 3) - 0.5) * 1.2, () => drawPart(g, part));
    g.fillStyle(mix(sand, LIGHT, 0.12)).fillEllipse(x, y + 18, 48, 12);
  });

  // The coast
  const coast = strips.add(last + 40, last + below + 130);
  const sign = drawVentana(scene, coast, sea, { color: 0xff9a6a, much: 0.12, lamps: false }, false);
  sky(coast, water.map(([y, c]) => [y, c] as const));

  // The wreck, where they start
  const wreck = strips.add(-60, 262);
  const place = (g: G, draw: () => void) => {
    g.save().translateCanvas(14, 156 - 945 * 1.24).scaleCanvas(1.24, 1.24);
    draw();
    g.restore();
  };
  let crash!: ReturnType<typeof drawCrash>;
  place(wreck, () => (crash = drawCrash(wreck, false)));

  const riders: Rider[] = [
    { y: 128, from: 540, to: 130, size: 1.05, high: 352, secs: 11, late: 7, baby: true },
    { y: 156, from: 90, to: 520, size: 1.25, high: 420, secs: 12, late: 15 },
  ];
  const live = alive(scene, (g, t, seen) => {
    if (seen(-60, 262)) place(g, () => crash(g, t * 1000));
    // Fireflies come out at night
    for (let i = 0; i < 54; i++) {
      const y = lerp(along(0.1), along(0.58), rand(i * 3)) + sin(t * 0.7 + i) * 8;
      if (seen(y, y)) glow(g, rand(i) * 320 + sin(t * 0.5 + i * 2) * 10, y, 7, 0xffe27a, 0.75 * clamp(0.5 + sin(t * 1.7 + i * 1.3)));
    }
    // Caracaras ride the warm air over the desert, in slow circles, now and then with a few beats of their wings
    for (const [i, cx, cy, r, size] of [[0, 150, -300, 70, 0.8], [1, 420, 120, 90, 0.7], [2, 200, along(0.12), 110, 0.75], [3, 430, along(0.3), 80, 0.65], [4, 160, along(0.5), 120, 0.8], [5, 380, along(0.72), 100, 0.7], [6, 240, along(0.9), 90, 0.75]] as const) {
      const a = t * (0.16 + rand(i) * 0.08) * (i % 2 ? -1 : 1) + i * 2.1, y = cy + sin(a) * r * 0.3;
      if (!seen(y - 40, y + 40)) continue;
      const beat = (t + i * 3) % 7 < 1.2 ? sin(t * 9) : 0.35 + sin(t * 0.8 + i) * 0.1;
      caracara(g, cx + cos(a) * r, y, size, beat, -sin(a) * (i % 2 ? -1 : 1) > 0 ? 1 : -1);
    }
    if (seen(sy - 150, sy + 20)) {
      pup(g, { x: sx - 24, feet: sy - 20, size: 1, tone: 1, facing: sin(t * 0.8), t, hat: drawHardHat, arms: "hail", side: 1, walk: t * 2 });
      counter(g, sx, sy, sx - 60, sx + 24);
      for (let i = 0; i < 9; i++) {
        const [x, y] = [sx - 88 + i * 22, sy - 124 + sin((i / 8) * PI) * 12];
        glow(g, x, y, 10, 0xffe27a, 0.6 + 0.4 * sin(t * 2 + i * 1.9));
        g.fillStyle(0xfff3b0).fillCircle(x, y, 3);
      }
    }
    if (seen(here - 70, here + 20)) {
      // At night they work by the light of a lamp on the comb
      const dark = clamp((here - along(0.08)) / 150) * clamp((along(0.8) - here) / 150);
      if (dark) glow(g, way(here), here - 20, 150, 0xffd98a, 0.32 * dark);
      // They go to and fro as they do behind the wreck, but not as far
      const u = (t / 17) % 2, off = ((u < 1 ? u : 2 - u) - 0.5) * 128 * 0.62;
      g.save().translateCanvas(way(here), here).scaleCanvas(1.62, 1.62).translateCanvas(-154 - off, -866);
      combing(g, t);
      g.restore();
    }
    if (seen(last + 40, last + below + 100)) {
      for (let i = 0; i < 3; i++) {
        const edge = sea - 7 + i * 5 + sin(t * 0.8) * 5;
        waves(g, t * 0.6 + i, edge, [0xffffff, 0xa9ece4, 0x7fd8d0][i]!, 2.4, edge + 9);
      }
      for (let i = 0; i < 26; i++) {
        const [x, y] = [rand(i) * W + sin(t * 0.4 + i) * 12, sea + 24 + rand(i * 3) * 250];
        line(g, 2, 0xe6fffb, [[x, y], [x + 8, y - 2], [x + 16, y]], 0.35 + 0.25 * sin(t * 1.4 + i));
      }
      // A whale says hello
      const dive = clamp(sin(t * 0.5) * 2 + 0.6);
      if (dive > 0) at(g, 74, sea + 214 + (1 - dive) * 34, 0.95, sin(t * 0.7) * 0.08, () => blob(g, 0x223149, [[-10, 14], [-7, -18], [-40, -44], [-16, -42], [0, -30], [18, -44], [40, -42], [8, -16], [12, 14]]));
      g.fillStyle(between(water, sea + 240)).fillEllipse(74, sea + 246, 96, 40).fillStyle(0xe8fbff, 0.7 * dive).fillEllipse(74, sea + 227, 58, 6);
      ventanaLives(g, t, sea, riders, false);
    }
  });

  return {
    below, panel: 268, opening: 708, ending: { x: 300, y: last + below - 30 },
    move(top) {
      strips.move(top);
      live(top);
      const y = sign.getData("y") as number;
      sign.setY(top + y).setVisible(top + y > 100 && top + y < 1130);
      const color = (y: number) => (y < LAND ? 0x3a1d52 : y > sea ? between(water, y) : base(y));
      return [color(156 - top), color(1100 - top)];
    },
  };
}
