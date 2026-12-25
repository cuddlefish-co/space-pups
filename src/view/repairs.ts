import Phaser from "phaser";
import { type Pose, headOf, pup } from "./diver.ts";
import { type Reach, drawReach } from "./figure.ts";
import { STEEL } from "./saucer.ts";
import { drawTentacle, mix } from "./tentacle.ts";
import type { Vec } from "../core/types.ts";

type G = Phaser.GameObjects.Graphics;
const { sin, cos, PI, min, max, abs } = Math;
const clamp = (v: number, low = 0, high = 1) => Phaser.Math.Clamp(v, low, high);
const V = (x: number, y: number) => new Phaser.Math.Vector2(x, y);

// The camp around the crashed saucer in Baja, for the ending: the desert at any hour, the crew at work, the lamps and the tarp

/** The desert at noon, at sunset and at night. */
const HOURS = {
  noon: { top: 0xe8862c, low: 0xffe6ae, rock: 0xc4693c, far: 0xd98a4a, near: 0xe39c58, sand: 0xd08a48, light: 0xefbd78, dark: 0xa3602e },
  dusk: { top: 0x4a1f55, low: 0xe8663c, rock: 0x6b3040, far: 0x8a4440, near: 0x98503f, sand: 0x7d4238, light: 0xa85c45, dark: 0x54272a },
  night: { top: 0x0a0a24, low: 0x2f2758, rock: 0x1d1838, far: 0x2a2244, near: 0x332a4e, sand: 0x2e2545, light: 0x463a62, dark: 0x1a142c },
};
const ROUND = [HOURS.noon, HOURS.dusk, HOURS.night, HOURS.dusk, HOURS.noon] as const;
type Shade = keyof typeof HOURS.noon;

/** The colours at an hour: 0 is noon, 1 sunset, 2 night, 3 dawn and 4 noon again. */
export function coloursAt(hour: number): Record<Shade, number> {
  const i = min(3, Math.floor(hour)), t = hour - i;
  return Object.fromEntries((Object.keys(HOURS.noon) as Shade[]).map((k) => [k, mix(ROUND[i]![k], ROUND[i + 1]![k], t)])) as Record<Shade, number>;
}
/** How dark it is, from 0 to 1. */
export const darkness = (hour: number) => clamp(1.25 - abs(hour - 2) * 1.25);
/** Where the sun is. It goes down on one side and comes up on the other. */
export const sunAt = (hour: number): Vec => {
  if (hour <= 2) return { x: 420 + hour * 85, y: 330 + 600 * clamp(hour) ** 1.4 + max(0, hour - 1) * 300 };
  const up = clamp(hour - 3);
  return { x: 60 + up * 240, y: 930 - 600 * up ** 0.75 + max(0, 3 - hour) * 300 };
};

/** Light spills out of the sun in rings and slow rays. `size` is its radius. */
export function drawSun(g: G, { x, y }: Vec, size: number, time: number, strength: number) {
  const s = time / 1000;
  if (strength > 0) {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * PI * 2 + s * 0.05, long = size * (3 + 0.7 * sin(s * 1.3 + i * 2.4));
      g.fillStyle(0xfff3c4, 0.16 * strength).fillTriangle(x + cos(a - 0.1) * size, y + sin(a - 0.1) * size, x + cos(a + 0.1) * size, y + sin(a + 0.1) * size, x + cos(a) * long, y + sin(a) * long);
    }
    for (const [k, alpha] of [[3.1, 0.1], [2.3, 0.14], [1.7, 0.2], [1.3, 0.32]] as const) g.fillStyle(0xfff0b8, alpha * strength).fillCircle(x, y, size * (k + 0.05 * sin(s * 2 + k)));
  }
  g.fillStyle(mix(0xff9a4a, 0xffe27a, strength)).fillCircle(x, y, size).fillStyle(mix(0xffb45e, 0xfffbe6, strength)).fillCircle(x, y, size * 0.86);
}

function dune(g: G, color: number, x: number, y: number, w: number, h: number, lean: number) {
  const points = [V(x, 1100)];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40, u = t < lean ? t / lean : (1 - t) / (1 - lean);
    points.push(V(x + t * w, y - h * sin((u * PI) / 2) ** 1.4));
  }
  g.fillStyle(color).fillPoints([...points, V(x + w, 1100)], true);
}

/** The place where the ship came down, at an hour. */
export function drawDesert(g: G, hour: number, time: number, heat: number, sun: number) {
  const c = coloursAt(hour), night = darkness(hour), s = time / 1000;
  g.fillGradientStyle(c.top, c.top, c.low, c.low, 1).fillRect(0, 0, 600, 1100);
  if (night > 0) {
    const rng = new Phaser.Math.RandomDataGenerator(["camp"]);
    for (let i = 0; i < 110; i++) {
      const twinkle = 0.7 + 0.3 * sin(s * 2 + i);
      g.fillStyle(0xffffff, night * rng.realInRange(0.3, 0.95) * twinkle).fillCircle(rng.between(0, 600), rng.between(0, 760), rng.realInRange(0.7, 2));
    }
    const y = 200 + (1 - night) * 160;
    g.fillStyle(0xffe9c8, 0.1 * night).fillCircle(150, y, 78).fillStyle(0xffe9c8, 0.95 * night).fillCircle(150, y, 48);
    g.fillStyle(0xe0c09a, 0.7 * night).fillCircle(136, y - 14, 9).fillCircle(166, y + 10, 13).fillCircle(156, y - 26, 5);
  }
  if (night < 1) drawSun(g, sunAt(hour), sun, time, clamp(heat));
  g.fillStyle(c.rock);
  for (const [x, w, h] of [[60, 130, 190], [215, 74, 120], [560, 150, 150]] as const) g.fillPoints([V(x - w / 2, 850), V(x - w * 0.4, 850 - h), V(x + w * 0.4, 850 - h), V(x + w / 2, 850)], true);
  dune(g, c.far, -160, 850, 560, 74, 0.6);
  // The air wobbles over the hot sand
  if (heat > 0) for (let i = 0; i < 7; i++) {
    const y = 700 + i * 21 + ((s * 9) % 21), alpha = 0.2 * heat * sin(((y - 700) / 147) * PI);
    if (alpha <= 0) continue;
    g.lineStyle(3, 0xfff6d8, alpha).strokePoints(Array.from({ length: 41 }, (_, k) => V(k * 15, y + sin(k * 0.8 + s * 5 + i * 1.9) * 2.6)));
  }
  dune(g, c.near, 170, 890, 620, 104, 0.35);
  // Cactuses
  g.fillStyle(mix(c.rock, mix(0x3f6a3a, 0x1c2a30, night), 0.6));
  for (const [x, y, k] of [[548, 842, 0.8], [330, 838, 0.55]] as const) {
    for (const [dx, dy, w, h] of [[-8, -92, 16, 100], [-34, -58, 32, 11], [-34, -78, 12, 30], [4, -44, 30, 11], [23, -70, 12, 36]] as const) g.fillRoundedRect(x + dx * k, y + dy * k, w * k, h * k, (min(w, h) * k) / 2);
  }
  dune(g, c.sand, -220, 965, 1000, 85, 0.35);
  g.fillStyle(c.sand).fillRect(0, 930, 600, 170);
  g.fillStyle(c.light, 0.35).fillEllipse(150, 985, 420, 16).fillEllipse(470, 1012, 330, 14).fillEllipse(220, 1065, 460, 18);
}

/** How big the crew is here. */
export const CREW = 1;
/** How long from one wipe of the brow to the next, in seconds, and when in that time the wipe comes and the goo is flicked off. */
export const SWEAT = { every: 5.4, wipe: 3.5, flick: 4.25, gone: 4.85 };

export interface Worker extends Pose {
  job: "none" | "carry" | "heave" | "wrench" | "weld" | "hammer" | "wires" | "toss" | "pull" | "fan";
  /** Seconds since its brow was last dry, or nothing while it is cool. */
  sweat: number | null;
  walking: boolean;
}

/** Whether one of the crew has both tentacles up, and so none to spare for its brow. */
export const handsFull = ({ job }: Worker) => job === "carry" || job === "heave" || job === "toss";
/** Where in the time between two wipes the last moment before one is. */
export const BEFORE_WIPE = SWEAT.wipe - 0.31;

/** A tentacle on its way to something, for `pup`. */
function reach(w: Worker, side: number, to: Vec, sag = 9): Reach {
  const { x, y, k } = headOf(w);
  return { to, side, bend: { x: (x + side * 5 * k + to.x) / 2 + side * 5 * k, y: (y + 10 * k + to.y) / 2 + sag * k } };
}

/** Goo runs down a hot face until a tentacle wipes it off and flicks it away. */
function drawSweat(g: G, w: Worker, ground: number) {
  if (w.sweat === null) return;
  const now = w.sweat % SWEAT.every;
  const wiping = clamp((now - SWEAT.wipe) / (SWEAT.flick - SWEAT.wipe));
  const { x, y, k: size } = headOf(w);
  const k = size * 0.78;
  const across = 17 - 36 * Phaser.Math.Easing.Sine.InOut(wiping);
  const goo = (gx: number, gy: number, r: number) => g.fillStyle(0x3f9a1e).fillCircle(x + gx * k, y + gy * k, (r + 0.7) * k).fillStyle(0x7dee3c).fillCircle(x + gx * k, y + gy * k, r * k).fillStyle(0xffffff, 0.8).fillCircle(x + (gx - r * 0.35) * k, y + (gy - r * 0.35) * k, r * 0.28 * k);
  if (now < SWEAT.flick) {
    const amount = min(1, now / SWEAT.wipe);
    for (const [gx, late, far] of [[-11, 0, 17], [-4.5, 0.32, 7], [2.5, 0.12, 6], [8, 0.42, 9], [12.5, 0.2, 15]] as const) {
      const t = clamp((amount - late) * 1.5);
      if (!t || (wiping > 0 && gx > across)) continue;
      const top = -15 + abs(gx) * 0.35;
      g.lineStyle(3.2 * k, 0x3f9a1e, 0.9).lineBetween(x + gx * k, y + top * k, x + gx * k, y + (top + far * t) * k);
      g.lineStyle(2 * k, 0x7dee3c).lineBetween(x + gx * k, y + top * k, x + gx * k, y + (top + far * t) * k);
      goo(gx, top + far * t, 1.6 + t * 0.9);
    }
  }
  if (now > SWEAT.wipe - 0.3 && now < SWEAT.flick + 0.3) {
    // The tentacle comes up, crosses the brow, and goes down again
    const up = clamp((now - SWEAT.wipe + 0.3) / 0.3) * clamp((SWEAT.flick + 0.3 - now) / 0.3);
    const hand = { x: x + across * k, y: y + (16 - 24 * up) * k };
    drawReach(g, { middle: { x, y }, size }, { to: hand, side: 1, bend: [{ x: x + 34 * k, y: y + 12 * k }, { x: x + 26 * k + across * 0.3 * k, y: y + (6 - 16 * up) * k }], tip: 1.8 });
    if (wiping > 0.15 && now < SWEAT.flick) goo((hand.x - x) / k - 3, (hand.y - y) / k - 1, 1.4 + wiping * 2.4);
  }
  // A blob flies off and lands in the sand
  const fly = (now - SWEAT.flick) / (SWEAT.gone - SWEAT.flick);
  if (fly > 0 && fly < 1) {
    const [dx, dy] = [-19 * k - fly * 46 * size, -8 * k - sin(fly * PI) * 16 * size + (ground - y + 8 * k) * fly ** 2];
    goo(dx / k, dy / k, 3.4);
  } else if (fly >= 1) {
    const dry = 1 - (now - SWEAT.gone) / (SWEAT.every - SWEAT.gone);
    g.fillStyle(0x7dee3c, 0.85 * dry).fillEllipse(x - 19 * k - 46 * size, ground, 15 * size, 5 * size);
  }
}

const HANDLE = 0x9a6a3c;
const line = (g: G, width: number, color: number, a: Vec, b: Vec, alpha = 1) => g.lineStyle(width, color, alpha).lineBetween(a.x, a.y, b.x, b.y);

/** One of the crew with whatever it is doing. `at` is the place on the ship it works on, or the thing it holds. */
export function drawWorker(g: G, w: Worker, at: Vec | undefined, time: number, ground = w.feet) {
  const s = time / 1000 + w.x;
  const now = w.sweat === null ? 0 : w.sweat % SWEAT.every;
  /** The brow comes first. */
  const wiping = w.sweat !== null && now > SWEAT.wipe - 0.3 && now < SWEAT.flick + 0.3;
  const facing = at && w.job !== "carry" ? clamp((at.x - w.x) / 40, -1, 1) * 0.8 : (w.facing ?? 0);
  const busy = wiping ? 0 : 1;
  const nod = w.job === "hammer" ? 0 : sin(s * 2.4) * 0.03 * busy;
  const strain = w.job === "heave" || w.job === "pull";
  /** What its tentacles are on. They hold tools in front of them, so those come first. */
  const reaches: Reach[] = [];
  const h = headOf(w);
  if (at) {
    const away = h.x < at.x ? -1 : 1;
    const toward = -away;
    if (w.job === "wrench") {
      const turn = sin(s * 3) * 0.38 * busy;
      const base = Math.atan2(h.y + 8 - at.y, h.x - at.x);
      const grip = { x: at.x + cos(base + turn) * 26, y: at.y + sin(base + turn) * 26 };
      line(g, 5, STEEL.dark, at, grip);
      line(g, 3.4, STEEL.light, at, grip);
      g.lineStyle(4, STEEL.light).strokeCircle(at.x, at.y, 5.4);
      reaches.push(reach(w, toward, grip));
      if (!wiping) reaches.push(reach(w, away, { x: grip.x, y: grip.y + 6 }));
    }
    if (w.job === "weld") {
      const back = { x: at.x + (h.x - at.x) * 0.6, y: at.y + (h.y + 14 - at.y) * 0.7 };
      line(g, 5.4, 0x4fb8a8, { x: (at.x + back.x) / 2, y: (at.y + back.y) / 2 }, back);
      line(g, 3, 0xd9a441, at, back);
      reaches.push(reach(w, toward, back));
      if (!wiping && s % 4 < 3) {
        g.fillStyle(0xbfeaff, 0.3 + 0.12 * sin(s * 40)).fillCircle(at.x, at.y, 17).fillStyle(0xffffff).fillCircle(at.x, at.y, 4);
        for (let i = 0; i < 9; i++) {
          const t = (s * 1.9 + i * 0.37) % 1, a = -PI * (0.1 + ((i * 0.29) % 0.8));
          g.fillStyle(0xffd46b, 1 - t).fillCircle(at.x + cos(a) * 42 * t, at.y + sin(a) * 40 * t + 44 * t * t, 1.9);
        }
      }
    }
    if (w.job === "hammer") {
      const t = (s * 1.05) % 1;
      const raised = wiping ? 0 : t < 0.6 ? Phaser.Math.Easing.Sine.InOut(t / 0.6) : t < 0.7 ? 1 : t < 0.84 ? 1 - ((t - 0.7) / 0.14) ** 2 : 0;
      // The handle turns about the shoulder, with the hand wrapped round it
      const low = Math.atan2(at.y - h.y - 8, at.x - h.x), swing = low - toward * raised * 1.9;
      const hand = { x: h.x + cos(swing) * 17, y: h.y + 8 + sin(swing) * 17 };
      const long = Math.hypot(at.x - h.x, at.y - h.y - 8);
      const end = { x: h.x + cos(swing) * long, y: h.y + 8 + sin(swing) * long };
      line(g, 3.6, HANDLE, hand, end);
      const [nx, ny] = [-sin(swing) * 7, cos(swing) * 7];
      line(g, 8.4, STEEL.dark, { x: end.x - nx, y: end.y - ny }, { x: end.x + nx, y: end.y + ny });
      line(g, 6.4, STEEL.light, { x: end.x - nx * 0.9, y: end.y - ny * 0.9 }, { x: end.x + nx * 0.9, y: end.y + ny * 0.9 });
      reaches.push(reach(w, toward, hand, 3));
      if (!wiping && t > 0.84 && t < 0.95) for (const a of [-2.7, -2.1, -0.9, -0.3]) line(g, 2, 0xffe27a, { x: at.x + cos(a) * 8, y: at.y + sin(a) * 7 }, { x: at.x + cos(a) * 17, y: at.y + sin(a) * 14 });
    }
    if (w.job === "wires") {
      for (const [i, color] of [0xff6b6b, 0x5fd0ff, 0xffe27a].entries()) {
        const end = { x: at.x + (h.x - at.x) * 0.55 + i * 3 + sin(s * 3 + i) * 2, y: at.y + 14 + i * 3 };
        drawTentacle(g, at, { x: (at.x + end.x) / 2, y: at.y + 22 + i * 4 }, end, color, 3.4, 3.4);
        if (!i) reaches.push(reach(w, toward, end, 6));
      }
    }
    if (w.job === "pull") for (const side of [-1, 1]) reaches.push(reach(w, side, { x: at.x, y: at.y + side * 3 }, 2));
  }
  if (w.job === "fan") {
    // A palm leaf, for anyone who needs some air
    const a = -PI / 2 + sin(s * 7) * 0.45 * busy, hand = { x: h.x + 17 * h.k, y: h.y + 2 };
    line(g, 2.6, HANDLE, hand, { x: hand.x + cos(a) * 14, y: hand.y + sin(a) * 14 });
    for (let i = -3; i <= 3; i++) line(g, 5, i % 2 ? 0x4f9a48 : 0x67b45a, { x: hand.x + cos(a) * 12, y: hand.y + sin(a) * 12 }, { x: hand.x + cos(a + i * 0.2) * 34, y: hand.y + sin(a + i * 0.2) * 34 });
    reaches.push(reach(w, 1, hand));
  }
  pup(g, { ...w, facing: wiping ? 0 : facing, eyes: strain ? "teeth" : (w.eyes ?? "open"), walk: w.walking ? s * 11 : 0, tip: nod, t: s, reaches, away: [0, wiping ? 1 : 0], ...(handsFull(w) ? { arms: "up" as const, up: w.job === "toss" ? 1 : 0.8 + 0.1 * sin(s * 9) } : {}) });
  drawSweat(g, w, ground);
}

/** Something to stand on. */
export function drawCrate(g: G, x: number, top: number, night: number) {
  const shade = (c: number) => mix(c, 0x1a142c, night * 0.25);
  g.fillStyle(shade(0x7a4c26)).fillRect(x - 21, top, 42, 38).fillStyle(shade(0xb27a41));
  for (let i = 0; i < 3; i++) g.fillRect(x - 19, top + 2 + i * 12, 38, 10);
  g.lineStyle(4, shade(0x8f5d30)).lineBetween(x - 17, top + 4, x + 17, top + 34);
}

/** A work lamp on three legs. `up` is how far it is unfolded, from 0 to 1. */
export function drawLamp(g: G, x: number, ground: number, up: number, on: number) {
  const tall = 40 + 175 * up, top = ground - tall, toward = x < 300 ? 1 : -1;
  for (const k of [-1, 0, 1]) line(g, 4, k ? 0x59628f : STEEL.dark, { x, y: ground - 34 }, { x: x + k * 20 * (0.35 + up * 0.65), y: ground + (k ? 0 : 5) });
  line(g, 6, STEEL.dark, { x, y: ground - 30 }, { x, y: top });
  line(g, 3, STEEL.light, { x: x - 1, y: ground - 34 }, { x: x - 1, y: top });
  line(g, 5, STEEL.dark, { x: x - 22, y: top }, { x: x + 22, y: top });
  for (const k of [-1, 1]) {
    g.save().translateCanvas(x + k * 17, top - 5).rotateCanvas(toward * 0.28);
    g.fillStyle(0xd99a1e).fillRoundedRect(-14, -15, 28, 25, 4).fillStyle(mix(0x4a4560, 0xfffbe0, on)).fillRoundedRect(-11, -12, 22, 19, 2);
    g.lineStyle(1.2, 0x7a5418, 0.8).lineBetween(-11, -5, 11, -5).lineBetween(-11, 1, 11, 1);
    g.restore();
  }
}
/** What the lamp lights up, for a picture that adds to what is under it. */
export function drawBeam(g: G, x: number, ground: number, on: number, time: number) {
  const top = ground - 220, toward = x < 300 ? 1 : -1, s = time / 1000;
  for (const [wide, alpha] of [[1, 0.05], [0.72, 0.05]] as const) {
    g.fillStyle(0xffe9a8, alpha * on).fillPoints([V(x - 16, top), V(x + 16, top - 4), V(x + toward * 400 * wide + toward * 20, ground - 170 * wide), V(x + toward * 330 * wide, ground + 20), V(x + toward * 10, ground + 30)], true);
  }
  for (const r of [70, 44, 26]) g.fillStyle(0xfff0c0, 0.13 * on).fillCircle(x, top - 6, r);
  g.fillStyle(0xffe0a0, 0.06 * on).fillEllipse(x + toward * 170, ground + 6, 460, 70);
  // Moths
  for (let i = 0; i < 4; i++) {
    const a = s * (2.2 + i * 0.5) + i * 2;
    g.fillStyle(0xfff6dc, 0.85 * on).fillEllipse(x + cos(a) * (30 + i * 7) + sin(s * 7 + i) * 5, top + sin(a * 1.4) * 24, 3 + 2 * abs(sin(s * 24 + i)), 2.6);
  }
}

/** Where the poles of the tarp stand, and how high it hangs. */
export const TARP = { left: 24, right: 576, top: 590, ground: 948 };
const BLUE = { light: 0x5f9fe8, mid: 0x3f7fd0, dark: 0x2a5796 };

/** The two poles with their ropes. `up` is how far they have been raised. */
export function drawPoles(g: G, up: number) {
  if (!up) return;
  const { left, right, top, ground } = TARP;
  for (const [x, side] of [[left, -1], [right, 1]] as const) {
    const a = (1 - up) * side * -1.35, tip = { x: x + sin(a) * (ground - top), y: ground - cos(a) * (ground - top) };
    line(g, 8, 0x7a4c26, { x, y: ground }, tip);
    line(g, 4, 0xb27a41, { x: x - 1, y: ground }, { x: tip.x - 1, y: tip.y });
    if (up === 1) line(g, 2, 0xe8d8b0, tip, { x: x + side * 46, y: ground + 10 });
    g.fillStyle(0x54272a, 0.4).fillEllipse(x, ground, 30, 9);
  }
}
/** The big blue tarp. `out` is how much of it is pulled across, and `gone` how far the wind has it. */
export function drawTarp(g: G, out: number, gone: number, time: number) {
  if (!out || gone >= 1) return;
  const { left, right, top } = TARP, s = time / 1000, wide = (right - left) * out, flap = 1 + gone * 5;
  g.save().translateCanvas(gone * 760, -260 * gone ** 1.6 + 90 * sin(gone * PI)).rotateCanvas(gone * 0.5);
  const edge = (t: number, back: number) => V(left + wide * t + back * 26 * (1 - 2 * t * out), top + sin(t * PI) * 26 * out - back * 34 + sin(t * 13 - s * 5 + back) * 3.4 * flap);
  const n = 28, along = Array.from({ length: n + 1 }, (_, i) => i / n);
  g.fillStyle(BLUE.mid).fillPoints([...along.map((t) => edge(t, 1)), ...along.map((t) => edge(1 - t, 0))], true);
  // Folds, where the light catches it
  for (let i = 1; i < 8; i++) {
    const [p, q] = [edge(i / 8, 0.95), edge(i / 8, 0.05)];
    g.lineStyle(i % 2 ? 9 : 4, i % 2 ? BLUE.light : BLUE.dark, 0.35).lineBetween(p.x, p.y, q.x, q.y);
  }
  // The front edge hangs down a little
  const hem = (t: number) => { const p = edge(t, 0); return V(p.x, p.y + 15 + sin(t * 21 - s * 6) * 3 * flap); };
  g.fillStyle(BLUE.dark).fillPoints([...along.map((t) => edge(t, 0)), ...along.map((t) => hem(1 - t))], true);
  for (let i = 0; i <= 10; i++) { const p = edge(i / 10, 0); g.fillStyle(0xe8d8b0).fillCircle(p.x, p.y + 6, 2.6); }
  // A patch, since it is an old one
  const p = edge(0.3, 0.5);
  g.fillStyle(0xd9a441).fillRoundedRect(p.x - 13, p.y - 8, 28, 16, 2).lineStyle(1.4, 0x7a5418).strokeRoundedRect(p.x - 11, p.y - 6, 24, 12, 1);
  // What is still rolled up
  if (out < 1) { const r = edge(1, 0.5); g.fillStyle(BLUE.dark).fillRoundedRect(r.x - 11, r.y - 26, 22, 62, 10).fillStyle(BLUE.light).fillRoundedRect(r.x - 7, r.y - 24, 7, 58, 4); }
  g.restore();
}
/** The shade under it. */
export function drawShade(g: G, out: number, gone: number) {
  const dim = 0.3 * (1 - clamp(gone * 2.5));
  if (!out || !dim) return;
  const { left, right, top, ground } = TARP, x = left + (right - left) * out;
  g.fillStyle(0x3a2348, dim * 0.75).fillPoints([V(left, top + 12), V(x, top + 12), V(x + 6, ground + 26), V(left - 6, ground + 26)], true);
  g.fillStyle(0x3a2348, dim).fillEllipse((left + x) / 2, ground + 26, x - left + 30, 58);
}

/** The roll of tarp, carried between two of the crew. */
export function drawRoll(g: G, a: Vec, b: Vec) {
  line(g, 22, BLUE.dark, a, b);
  line(g, 15, BLUE.mid, { x: a.x, y: a.y - 2 }, { x: b.x, y: b.y - 2 });
  line(g, 4, BLUE.light, { x: a.x, y: a.y - 6 }, { x: b.x, y: b.y - 6 });
  for (const t of [0.25, 0.75]) line(g, 5, 0xe8d8b0, { x: a.x + (b.x - a.x) * t, y: a.y - 11 }, { x: a.x + (b.x - a.x) * t, y: a.y + 11 });
}
