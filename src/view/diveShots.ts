import { type Animal, BEATS, type BeatId, ON_CHART, PLAIN, SEA_LEVEL, SIGHTINGS, ZONES, chartDepth, chartY } from "../core/dive.ts";
import { WORLD } from "../core/rules.ts";
import { type Face, type Ship, beam, cabin, pup, saucer } from "./diver.ts";
import { type G, type P, at, blob, bubble, clamp, drift, ease, glow, lerp, line, poly, puffs, rand, rays, seg, stream, water, waterAt, waves } from "./sea.ts";
import { ANIMALS, dumbo, gull, seal, seaPig, shoal, shrimp, tripod, whale } from "./seaLife.ts";
import { closeUp } from "./quick.ts";
import { mix } from "./tentacle.ts";
import { trench } from "./trench.ts";

/** Puts the name of an animal under it. `size` is how large it is drawn, and `id` tells two of the same kind apart. */
export interface Tag {
  (what: Animal | "gull", x: number, y: number, size: number, alpha: number, id?: string, letters?: number): void;
  /** What the picture is zoomed in on. */
  view: { zoom: number; x: number; y: number };
  /** All the names at once, from 0 to 1. */
  fade: number;
}

// The pictures of the story of the dive. Each is drawn from the seconds since it began and how much of it is over.

const { WIDTH: W, HEIGHT: H } = WORLD;
const { sin, cos, PI, min, exp } = Math;

/** The way the saucer sinks at first: nose down and off to the side, like a dropped plate. */
export const TILT = 0.5;
const SINK = { x: cos(0.95), y: sin(0.95) };

const ship = (g: G, x: number, y: number, size: number, turn: number, t: number, how: Ship = {}) => at(g, x, y, size, turn, () => saucer(g, t, how));
const beatOf = (id: BeatId) => BEATS.find((b) => b.id === id)!;

/** Everything the saucer sinks past, each reached at its own depth. `speed` is how fast the water goes by, in pixels a second. */
function pass(g: G, id: BeatId, t: number, speed: number, tag: Tag) {
  const { from, to, secs } = beatOf(id);
  for (const { what, depth, x, y, size, turn = 0, flip, swim = 0, near = 1 } of SIGHTINGS[id] ?? []) {
    const since = t - ((depth - from) / (to - from)) * secs;
    const here = { x: x + (swim - SINK.x * speed * near) * since, y: y - SINK.y * speed * near * since };
    if (here.y < -260 || here.y > H + 260 || here.x < -420 || here.x > W + 420) continue;
    at(g, here.x, here.y, size, turn, () => ANIMALS[what](g, t + depth), flip);
    tag(what, here.x, here.y, size, 1, `${what}${depth}`);
  }
}

/** Bubbles left behind, which go straight up while the saucer goes on. */
function wake(g: G, t: number, x: number, y: number, n: number, speed: number) {
  for (let i = 0; i < n; i++) {
    const k = (t * (0.45 + rand(i) * 0.3) + rand(i * 5)) % 1;
    bubble(g, x + (rand(i * 9) - 0.5) * 130 - SINK.x * speed * k * 0.9 + sin(t * 3 + i) * 4, y - 20 - (SINK.y * speed + 90) * k, 2 + rand(i * 2) * 6, 0.8 * (1 - k));
  }
}

/** The evening sky the ship left Baja under, with the coast far off. */
function evening(g: G, sea: number) {
  for (let i = 0; i < 60; i++) g.fillStyle(mix(0x24123f, 0xe07a4a, (i / 59) ** 1.5)).fillRect(-50, Math.floor((sea * i) / 60), W + 100, Math.ceil(sea / 60) + 1);
  for (let i = 0; i < 45; i++) g.fillStyle(0xffffff, 0.2 + rand(i) * 0.4).fillCircle(rand(i * 3) * W, rand(i * 7) ** 1.4 * sea * 0.5, 0.7 + rand(i * 5) * 1.3);
  glow(g, 455, sea - 6, 190, 0xffc070, 0.5);
  g.fillStyle(0xffe0a0).fillCircle(455, sea - 6, 44);
  poly(g, 0x5a2c44, [[-20, sea + 4], [-20, sea - 58], [40, sea - 74], [90, sea - 44], [150, sea - 52], [215, sea - 18], [280, sea + 4]]);
}

/** The water stands up on both sides of where the saucer cut in. */
function splash(g: G, u: number, x: number, sea: number) {
  if (u <= 0 || u >= 1) return;
  const high = sin(min(1, u * 1.15) * PI) * 190;
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) blob(g, 0xe6fbff, [[x + s * 12, sea + 8], [x + s * (30 + i * 20), sea - high * (0.7 - i * 0.15)], [x + s * (62 + i * 34 + u * 40), sea - high * (1 - i * 0.24)], [x + s * (70 + i * 30 + u * 30), sea - high * 0.4], [x + s * (52 + i * 24), sea + 8]], 0.34);
  for (let i = 0; i < 34; i++) {
    const s = i % 2 ? 1 : -1, k = u * (1 + rand(i));
    g.fillStyle(0xffffff, 0.8 * (1 - u)).fillCircle(x + s * (20 + rand(i * 3) * 150 * k), sea - sin(min(1, k * 0.8) * PI) * (60 + rand(i * 7) * 210), 1.5 + rand(i * 9) * 3.5);
  }
}

// ---- The edge of the trench ----

/** The corner of the plain, and when things happen there, in seconds. */
const EDGE = { x: 312, y: 600 };
export const EDGE_AT = { touch: 0.8, stop: 2.1, seen: 6.7, bump: 8.3, slide: 9.4, gone: 10.3 };
const SHIP = 1.1;

/** How far over the saucer leans on the edge, and how far it has slid off. */
function balance(t: number) {
  const { touch, stop, bump, slide } = EDGE_AT;
  if (t < touch) return { turn: TILT, over: 0 };
  if (t < stop) return { turn: lerp(TILT, 0.3, ease(seg(t, touch, stop))), over: 0 };
  // It rocks, slower and less each time, but never quite comes to rest
  const s = t - stop;
  let turn = 0.05 + 0.25 * cos(s * 2.3) * exp(-0.5 * s) + 0.034 * sin(s * 1.7) + 0.004 * sin(s * 13);
  if (t > bump) turn += 0.035 * sin((t - bump) * 16) * exp(-5 * (t - bump)) + 0.95 * seg(t, bump + 0.35, slide + 0.5) ** 2.4;
  return { turn, over: 330 * seg(t, slide, EDGE_AT.gone + 0.3) ** 2 };
}

function edge(g: G, t: number, tag: Tag) {
  const { touch, stop, seen, bump, slide, gone } = EDGE_AT;
  water(g, 4300, 6200);
  // Slowly closer while it hangs there, and back out once it goes
  const near = ease(seg(t, stop, stop + 1.4)) * (1 - ease(seg(t, slide + 0.35, gone + 0.7)));
  // For a moment there is nothing but their faces
  const faceOn = ease(seg(t, stop + 0.9, stop + 2.1)) * (1 - ease(seg(t, seen - 1.1, seen - 0.2)));
  const zoom = lerp(1, 1.95, near) + faceOn * 3.1;
  const middle = { x: lerp(lerp(W / 2, 282, near), 311, faceOn), y: lerp(lerp(H * 0.5, 545, near), 540, faceOn) };
  closeUp(zoom);
  tag.view = { zoom, ...middle };
  g.save().translateCanvas(W / 2, H * 0.5).scaleCanvas(zoom, zoom).translateCanvas(-middle.x, -middle.y);
  drift(g, t, 34, -4, -10, 0.35);
  // The far side is only just there
  poly(g, 0x0a1430, [[660, 640], [560, 655], [530, 760], [548, 900], [520, H + 80], [660, H + 80]]);
  blob(g, 0x141b3a, [[-80, EDGE.y - 26], [50, EDGE.y - 66], [170, EDGE.y - 30], [250, EDGE.y + 20], [200, H], [-80, H]]);
  const cliff = (d: number): P[] => [[-80, EDGE.y + d], [EDGE.x - 24, EDGE.y + d], [EDGE.x + 2 - d * 0.6, EDGE.y + 7 + d], [EDGE.x - 8 - d, EDGE.y + 90], [EDGE.x - 34 - d, EDGE.y + 210], [EDGE.x - 22 - d, EDGE.y + 380], [EDGE.x - 60 - d, H + 80], [-80, H + 80]];
  poly(g, 0x55587c, cliff(0));
  poly(g, 0x2b2e4e, cliff(7));
  for (let i = 0; i < 26; i++) g.fillStyle(0x3b3f63, 0.8).fillEllipse(-40 + rand(i) * 310, EDGE.y + 24 + rand(i * 3) * 420, 10 + rand(i * 5) * 26, 5 + rand(i * 5) * 9);

  at(g, 78, EDGE.y + 3, 0.9, 0, () => tripod(g, t));
  tag("tripod", 78, EDGE.y - 148, 0.9, 1);
  for (const [x, size] of [[28, 0.6], [62, 0.42]] as const) at(g, x + t * 0.8, EDGE.y + 5, size, 0, () => seaPig(g, t + x));
  tag("seaPig", 42 + t * 0.8, EDGE.y + 6, 0.6, 1);
  at(g, 490 - t * 3, 330 - t * 5, 0.85, 0.06, () => dumbo(g, t));
  tag("dumbo", 490 - t * 3, 330 - t * 5, 0.85, 1);

  const { turn, over } = balance(t);
  const down = seg(t, 0, touch), along = 1 - (1 - seg(t, touch, stop)) ** 2;
  const fall = seg(t, slide + 0.45, gone + 0.35) ** 2 * 780;
  const foot = t < touch ? { x: lerp(-190, 96, down), y: lerp(120, EDGE.y, down) } : { x: lerp(96, EDGE.x - 5, along), y: EDGE.y };
  const x = foot.x + cos(turn) * over + sin(turn) * 26.5 * SHIP, y = foot.y + sin(turn) * over - cos(turn) * 26.5 * SHIP + fall;
  // Where it skidded
  if (t > touch) line(g, 5, 0x20233f, [[84, EDGE.y + 5], [foot.x - 20, EDGE.y + 5]]);
  // Everyone holds their breath. Only their eyes move, to the little thing that comes along
  const held = t > stop + 0.5 && t < bump + 0.3;
  const faces: Face[] = t < touch ? ["gasp", "gasp", "drip"] : t < bump + 0.7 ? ["drip", "teeth", "drip"] : ["gasp", "gasp", "gasp"];
  ship(g, x, y, SHIP, turn, t, { faces, look: t < seen ? 1 : t < bump + 0.7 ? -1 : 1, still: held });
  if (t < bump) wake(g, t, x, y - 20, t < touch ? 5 : 0, 230);
  if (t > touch) puffs(g, seg(t, touch, stop + 0.9), lerp(96, foot.x, 0.7), EDGE.y + 6, 24, 130, 0x7d7ca0);

  // Bits of the edge crumble away each time it leans out
  for (let i = 0; i < 9; i++) {
    const s = t - (i < 6 ? stop + 0.1 + i * 0.75 + rand(i) * 0.3 : slide + (i - 6) * 0.12);
    if (s > 0) g.fillStyle(0x55587c).fillCircle(EDGE.x + 2 + rand(i * 3) * 9 + s * 5, EDGE.y + 12 + s * s * 105, 1.6 + rand(i * 7) * 2.4);
  }

  // It is busy with the mud, and comes along backwards in small hops
  const arrive = t - (seen - 0.9);
  if (arrive > 0) {
    const hops = min(3, arrive / 0.833), n = Math.floor(hops), hop = ease(seg(hops - n, 0.45, 1));
    const from = [118, 148, 177, 205];
    const back = t > bump ? seg(t, bump, bump + 0.35) : 0;
    const after = ease(seg(t, gone + 0.1, gone + 0.8));
    const sx = t < bump ? lerp(from[n]!, from[min(3, n + 1)]!, hop) : 205 - 29 * sin(back * PI * 0.5) + after * 96;
    const sy = EDGE.y - 7 - (t < bump ? sin(hop * PI) * 9 + (n === 2 ? hop * 7 : 0) : 7 * (1 - back) + sin(back * PI) * 8 + sin(after * PI) * 14);
    // Only after the bump does it turn round to look
    const facing = t > bump + 0.45;
    at(g, sx, sy, 0.62, t < bump ? 0.12 * sin(t * 5) : 0, () => shrimp(g, t, t > bump ? 1 - after * 0.6 : 0), !facing);
    tag("shrimp", sx, sy, 0.62, 1);
    if (t > bump && t < bump + 0.4) for (let i = 0; i < 5; i++) { const a = -2.6 + i * 0.5, r = 10 + back * 12; line(g, 1.6, 0xffe9a8, [[208 + cos(a) * r, 578 + sin(a) * r], [208 + cos(a) * (r + 6), 578 + sin(a) * (r + 6)]], 1 - back); }
  }
  g.restore();
  closeUp(1);
}

// ---- The map of the whole sea ----

/** The parts of the sea floor, and where on the land their names go. */
export const LAND = [["Continental shelf", 112, 316], ["Continental slope", 118, 470], ["Continental rise", 116, 668], ["Abyssal plain", 526, 768], ["Ocean trench", 170, 905]] as const;
/** The way up, from the pups to the saucer. */
const WAY: readonly P[] = [[396, 1000], [396, 930], [398, 850], [394, 770], [384, 700], [402, 630], [424, 550], [404, 470], [420, 390], [396, 310], [424, 240], [436, 196]];

/** `stops` is how many levels there are on the way up. */
function chart(g: G, t: number, stops: number, tag: Tag) {
  const sea = SEA_LEVEL;
  for (let i = 0; i < 40; i++) g.fillStyle(mix(0x24123f, 0xc06a4a, i / 39)).fillRect(-20, i * 5, 660, 6);
  for (let i = 0; i < 100; i++) { const y = lerp(sea, H, i / 100); g.fillStyle(waterAt(chartDepth(y))).fillRect(-20, Math.floor(y), 660, 11); }
  waves(g, t, sea, 0x4cc4cc, 3, sea + 12);
  drift(g, t, 26, 0, 8, 0.25);
  // The sea floor from the side: a broad, nearly flat shelf that ends in a steep slope, a gentle rise, and a plain with a trench in it
  const plain = chartY(PLAIN);
  const land: P[] = [[-20, sea - 34], [16, sea - 16], [34, sea + 6], [40, 244], [52, 262], [90, 269], [150, 276], [200, 284], [210, 294], [216, 330], [220, 420], [224, 520], [229, 600], [238, 650], [250, 686], [264, 708], [282, 722], [300, plain], [338, plain], [346, plain + 12], [350, 830], [358, 930], [370, 1008], [396, 1032], [422, 1008], [434, 930], [442, 830], [446, plain + 12], [456, plain], [620, plain]];
  poly(g, 0x6a6d92, [...land, [640, H + 20], [-20, H + 20]]);
  poly(g, 0x2b2e4e, [...land.map(([x, y]): P => [x - (x > 180 && x < 300 ? 5 : 0) + (y > plain + 5 ? (x < 396 ? -6 : 6) : 0), y + 7]), [640, H + 20], [-20, H + 20]]);
  for (const [, metres] of ZONES) if (metres) for (let x = 200; x < 600; x += 16) if (x > 240 || metres < 3000) g.fillStyle(0xe6fbff, 0.25).fillRect(x, chartY(metres), 8, 1.5);
  for (const { what, x, y, size, turn = 0, flip } of ON_CHART) {
    at(g, x, y, size, turn, () => ANIMALS[what](g, t), flip);
    tag(what, x, y, size, 1, what, 12);
  }
  const on = seg(t, 0.5, 2.8) * stops;
  for (let i = 0; i < stops && i <= on; i++) {
    const k = stops > 1 ? (i / (stops - 1)) * (WAY.length - 1) : 0, n = min(WAY.length - 2, Math.floor(k));
    const [x, y] = [lerp(WAY[n]![0], WAY[n + 1]![0], k - n), lerp(WAY[n]![1], WAY[n + 1]![1], k - n)];
    g.fillStyle(0x0a1230, 0.7).fillCircle(x, y, 7.5).fillStyle(0xffe27a).fillCircle(x, y, 5);
  }
  glow(g, 440, sea - 10, 60, 0xffe9a8, 0.6);
  ship(g, 440, sea - 6 + sin(t * 1.6) * 3, 0.48, sin(t * 1.3) * 0.06, t, { faces: [] });
  waves(g, t + 1, sea + 5, 0x45b8c4, 3, sea + 16);
  gull(g, 437, sea - 38 + sin(t * 1.6) * 3);
  glow(g, 396, 1010, 46, 0xffe9a8, 0.3);
  [366, 381, 396, 411, 425].forEach((x, i) => pup(g, { x, feet: 1027 + (i % 2) * 3, size: 0.42, helmet: true, tone: i, baby: i === 4, arms: i === 2 ? "up" : undefined, walk: t * 4 }));
}

export type Shot = (g: G, t: number, u: number, stops: number, tag: Tag) => void;
export const SHOTS: Record<BeatId, Shot> = {
  slice(g, t, u, _stops, tag) {
    const sea = 520, hit = seg(u, 0.42, 1.05);
    evening(g, sea);
    waves(g, t, sea - 4, 0xb8607a, 4);
    waves(g, t + 2, sea + 14, 0x5c4a7a, 5);
    waves(g, t, sea + 34, 0x2f7a94, 6);
    for (let i = 0; i < 34; i++) g.fillStyle(mix(0x3aa0b4, 0x0d5a86, i / 33)).fillRect(-20, sea + 52 + i * 16, 660, 17);
    const k = seg(u, 0, 0.45), sunk = ease(seg(u, 0.42, 1)) * 0.95 + 0.05;
    const under = u >= 0.45;
    const [x, y] = under ? [lerp(300, 300 + 330 * SINK.x, sunk), lerp(sea, sea + 380 * SINK.y, sunk)] : [lerp(-120, 300, k), lerp(90, sea, k * k)];
    if (under) for (let i = 0; i < 26; i++) {
      const q = rand(i);
      bubble(g, lerp(300, x, q) + (rand(i * 3) - 0.5) * 130, lerp(sea + 66, y, q) + (rand(i * 11) - 0.7) * 60 * q, 3 + rand(i * 5) * 9, 0.8);
    }
    ship(g, x, y, 0.95, TILT, t, { faces: ["gasp", "gasp", "drip"] });
    if (under) splash(g, hit, 300, sea + 14);
    // A gull on a buoy sees all of it
    const by = sea + 22 + sin(t * 1.6) * 5 - sin(clamp(hit * 2) * PI) * 16;
    g.fillStyle(0xe2574f).fillRoundedRect(84, by - 34, 36, 50, 8).fillStyle(0xf4f6fa).fillRect(84, by - 18, 36, 11);
    gull(g, 101, by - 43, u < 0.3 ? -1 : 1);
    waves(g, t, sea + 34, 0x2f7a94, 6, sea + 54);
    tag("gull", 101, by - 90, 1, 1);
  },
  sunlit(g, t, u, _stops, tag) {
    water(g, u * 40, 130 + u * 70);
    // The surface is still in sight at first
    rays(g, t, 0.042, -60 - u * 160);
    drift(g, t, 26, -SINK.x * 130, -SINK.y * 130, 0.3);
    pass(g, "sunlit", t, 130, tag);
    const [x, y] = [lerp(190, 300, ease(u)), lerp(270, 500, ease(u))];
    wake(g, t, x, y, 20, 230);
    ship(g, x, y, 1.25, TILT + sin(t * 1.4) * 0.04, t, { faces: ["open", "gasp", "open"], look: 1 });
  },
  seal(g, t, u, _stops, tag) {
    water(g, 15, 170);
    rays(g, t, 0.04, -80);
    drift(g, t, 24, -60, -90, 0.35);
    shoal(g, t, 300, 420, 46, 300, 300, 0.74);
    stream(g, t, 500, 800, 9, 500, 160, 9);
    // It comes for a look, nose to the glass, and is off again
    const come = ease(seg(u, 0, 0.36)), go = ease(seg(u, 0.86, 1.1));
    at(g, lerp(690, 318, come) - go * 420, 430 + sin(t * 2) * 8 - go * 160, 3.1, 0.05 + sin(t * 1.3) * 0.05 + go * 0.4, () => seal(g, t), true);
    tag("seal", lerp(690, 318, come) - go * 420, 236 - go * 160, 1, 1);
    tag("sardine", 150, 250, 0, 1);
    cabin(g, t, 0.13, [{ eyes: "back" }, { eyes: "back", arms: "press" }, { eyes: "back" }]);
  },
  twilight(g, t, u, _stops, tag) {
    const deep = lerp(34, 600, u);
    water(g, deep, deep + 260);
    rays(g, t, 0.03 * (1 - seg(u, 0, 0.6)), -200);
    drift(g, t, 40, -SINK.x * 230, -SINK.y * 230, 0.32);
    // Something very large comes up beside them
    const big = ease(seg(u, 0.66, 1.04));
    if (big) at(g, lerp(-330, 90, big), lerp(1240, 800, big), 0.95, -0.12, () => whale(g, t, 0.9));
    if (big) tag("whale", lerp(-330, 90, big) + 60, lerp(1240, 800, big), 0.95, 1);
    pass(g, "twilight", t, 210, tag);
    const [x, y] = [lerp(250, 330, ease(u)), lerp(380, 520, ease(u))];
    at(g, x, y, 1.05, -0.62, () => beam(g, 760, 220, 0.12 * seg(u, 0.3, 0.6)));
    wake(g, t, x, y, 12, 230);
    ship(g, x, y, 1.05, TILT + sin(t * 1.4) * 0.05, t, { faces: u > 0.86 ? ["gasp", "drip", "gasp"] : ["open", "open", "gasp"], look: u > 0.8 ? -1 : 1 });
  },
  whale(g, t, u, _stops, tag) {
    // Its side goes by first, and then its eye
    const up = (1 - ease(seg(u, 0, 0.34))) * 1150;
    g.fillStyle(0x31445f).fillRect(-50, -20, W + 100, H + 40);
    for (let i = 0; i < 9; i++) {
      const y = 40 + ((i * 130 + up) % 1170);
      line(g, 7, 0x263750, Array.from({ length: 14 }, (_, k): P => [k * 50 - 20, y + sin(k * 0.6 + i) * 22]), 0.8);
    }
    const look = sin(t * 1.4 - 1) * 26, shut = sin(seg(u, 0.72, 0.86) * PI);
    if (up < 900) at(g, 0, up, 1, 0, () => {
      blob(g, 0x223149, [[30, 410], [160, 250], [330, 215], [500, 290], [575, 430], [470, 560], [300, 600], [120, 540]]);
      blob(g, 0xe9eee0, [[85, 415], [190, 300], [330, 270], [470, 330], [530, 425], [440, 515], [300, 545], [160, 505]]);
      const x = 305 + look;
      g.fillStyle(0x6a4a2a).fillCircle(x, 408, 118).fillStyle(0x8a6636).fillCircle(x, 408, 96).fillStyle(0x0a0a10).fillCircle(x, 408, 62).fillStyle(0xffffff).fillEllipse(x - 43, 360, 50, 38).fillCircle(x + 40, 450, 11);
      // The saucer, small, in the shine of its eye
      ship(g, x, 418, 0.36, TILT, t);
      if (shut > 0.02) blob(g, 0x2b3c56, [[60, 400], [190, 230], [330, 200], [500, 250], [550, 420], [470, 300 + 280 * shut], [300, 290 + 290 * shut], [130, 300 + 260 * shut]]);
    });
    drift(g, t, 30, -50, up > 1 ? -240 : -60, 0.4);
    tag("whale", 300, 610 + up, 0, 1);
    cabin(g, t, 0.13, [{ eyes: "back" }, { eyes: "back" }, u > 0.4 ? { eyes: "teeth", facing: -1 } : { eyes: "back" }]);
  },
  midnight(g, t, u, _stops, tag) {
    const deep = lerp(620, 4400, u);
    water(g, deep, deep + 900);
    drift(g, t, 44, -SINK.x * 260, -SINK.y * 260, 0.4);
    const k = ease(seg(u, 0, 0.6));
    const [x, y, size] = [lerp(470, 300, k), lerp(720, 470, k), lerp(0.66, 1, k)];
    if (t < 4.2) {
      const [wx, wy] = [190 - t * 60 - t * t * 16, 560 - t * 110 - t * t * 26];
      at(g, wx, wy, 1.35, 0.06, () => whale(g, t, 0.9));
      tag("whale", wx, wy, 1.35, 1);
    }
    pass(g, "midnight", t, 250, tag);
    at(g, x, y, size, -0.62, () => beam(g, 900, 250, 0.13));
    wake(g, t, x, y, 5, 230);
    ship(g, x, y, size, TILT + sin(t * 1.4) * 0.05, t, { faces: u < 0.3 ? ["gasp", "gasp", "drip"] : ["open", "drip", "open"], look: u < 0.35 ? -1 : 1 });
  },
  edge: (g, t, _u, _stops, tag) => edge(g, t, tag),
  trench: (g, t, _u, _stops, tag) => trench(g, t, tag),
  // The same view goes on, so that nothing jumps when it lands
  floor: (g, t, _u, _stops, tag) => trench(g, beatOf("trench").secs + t, tag),
  chart(g, t, _u, stops, tag) {
    chart(g, t, stops, tag);
    // Out of the dark
    if (t < 0.7) g.fillStyle(0x000000, 1 - t / 0.7).fillRect(-20, -20, W + 40, H + 40);
  },
};
