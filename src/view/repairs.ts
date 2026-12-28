import Phaser from "phaser";
import { type Pose, headOf, pup } from "./diver.ts";
import { type Reach, drawReach } from "./figure.ts";
import { STEEL } from "./saucer.ts";
import { drawHardHat } from "./crash.ts";
import { mix } from "./tentacle.ts";
import { COLORS } from "./theme.ts";
import type { PartId } from "../core/parts.ts";
import type { Vec } from "../core/types.ts";

type G = Phaser.GameObjects.Graphics;
const { sin, cos, PI, min, max, abs } = Math;
const clamp = (v: number, low = 0, high = 1) => Phaser.Math.Clamp(v, low, high);
const V = (x: number, y: number) => new Phaser.Math.Vector2(x, y);

// The camp around the crashed saucer in Baja, for the ending: the desert at any hour, the crew at work and the lamps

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

/** Seconds it takes to mop a brow: up, across, and down again. */
export const MOP = { up: 0.3, across: 1.05, all: 1.35 };

/** A tentacle that has hold of something: where its end is, what it goes round on the way, and the side of the body it comes from. */
export type Hold = Pick<Reach, "to" | "bend" | "side">;

export interface Worker extends Pose {
  job: "none" | "wrench" | "weld" | "hammer" | "plan";
  /** Seconds since it began to mop its brow, or nothing while it doesn't. */
  mop: number | null;
  walking: boolean;
  hard: boolean;
  /** What two of its tentacles have hold of, in front of everything. */
  holds: () => readonly Hold[];
  /** Its teeth are gritted. */
  strains: boolean;
}

/** A tentacle on its way to something, for `pup`. */
function reach(w: Worker, side: number, to: Vec, sag = 9): Reach {
  const { x, y, k } = headOf(w);
  return { to, side, bend: { x: (x + side * 5 * k + to.x) / 2 + side * 5 * k, y: (y + 10 * k + to.y) / 2 + sag * k } };
}

/** Half the width of each piece, and how far its top is above its middle. They all stand 20 below it. */
const BULK: Record<PartId, readonly [half: number, top: number]> = {
  engine: [17, 18], dome: [23, 6], leg: [11, 18], wheel: [19, 17], tank: [15, 18], fin: [16, 14], seat: [17, 18], battery: [19, 14], light: [17, 12], snacks: [18, 21],
};
/** How far below its middle a piece ends. */
export const FOOT = 20;

/** Where a piece is that one of the crew carries in front of it, on one side. */
export const inArms = (w: Worker, side: number, id: PartId, scale: number): Vec => {
  const { x, y, k } = headOf(w);
  return { x: x + side * (9 * k + BULK[id][0] * scale), y: y + 3 * k };
};
/** One tentacle goes under the piece and the other over it, and both curl round its far side. */
export function hug(side: number, id: PartId, at: Vec, scale: number): Hold[] {
  const [half, top] = BULK[id].map((n) => n * scale) as [number, number], foot = FOOT * scale;
  return [
    { side, to: { x: at.x + side * (half - 5), y: at.y - top * 0.25 }, bend: [{ x: at.x - side * half * 0.7, y: at.y - top - 13 }, { x: at.x + side * (half + 7), y: at.y - top - 7 }] },
    { side, to: { x: at.x + side * (half - 3), y: at.y + foot * 0.3 }, bend: [{ x: at.x - side * half * 0.8, y: at.y + foot + 11 }, { x: at.x + side * (half + 10), y: at.y + foot + 9 }] },
  ];
}
/** Where a piece is that one of the crew carries over its head. */
export const overhead = (w: Worker, scale: number): Vec => {
  const { x, y, k } = headOf(w);
  return { x, y: y - 17 * k - FOOT * scale };
};
/** A tentacle on either side of a piece, with its end curled over the edge. */
export function lift(id: PartId, at: Vec, scale: number): Hold[] {
  const half = BULK[id][0] * scale, foot = FOOT * scale;
  return [-1, 1].map((side) => ({ side, to: { x: at.x + side * (half - 6), y: at.y + foot * 0.35 }, bend: [{ x: at.x + side * (half + 7), y: at.y + foot + 24 }, { x: at.x + side * (half + 9), y: at.y + foot * 0.3 }] }));
}

const HANDLE = 0x9a6a3c;
const line = (g: G, width: number, color: number, a: Vec, b: Vec, alpha = 1) => g.lineStyle(width, color, alpha).lineBetween(a.x, a.y, b.x, b.y);

/** One of the crew with whatever it is doing. `at` is the place on the ship it works on. */
export function drawWorker(g: G, w: Worker, at: Vec | undefined, time: number) {
  const s = time / 1000 + w.x;
  /** The brow comes first. */
  const mopping = w.mop !== null && w.mop < MOP.all;
  const facing = at && w.job !== "none" ? clamp((at.x - w.x) / 40, -1, 1) * 0.8 : (w.facing ?? 0);
  const busy = mopping ? 0 : 1;
  const nod = w.job === "hammer" ? 0 : sin(s * 2.4) * 0.03 * busy;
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
      if (!mopping) reaches.push(reach(w, away, { x: grip.x, y: grip.y + 6 }));
    }
    if (w.job === "weld") {
      const back = { x: at.x + (h.x - at.x) * 0.6, y: at.y + (h.y + 14 - at.y) * 0.7 };
      line(g, 5.4, 0x4fb8a8, { x: (at.x + back.x) / 2, y: (at.y + back.y) / 2 }, back);
      line(g, 3, 0xd9a441, at, back);
      reaches.push(reach(w, toward, back));
      if (!mopping && s % 4 < 3) {
        g.fillStyle(0xbfeaff, 0.3 + 0.12 * sin(s * 40)).fillCircle(at.x, at.y, 17).fillStyle(0xffffff).fillCircle(at.x, at.y, 4);
        for (let i = 0; i < 9; i++) {
          const t = (s * 1.9 + i * 0.37) % 1, a = -PI * (0.1 + ((i * 0.29) % 0.8));
          g.fillStyle(0xffd46b, 1 - t).fillCircle(at.x + cos(a) * 42 * t, at.y + sin(a) * 40 * t + 44 * t * t, 1.9);
        }
      }
    }
    if (w.job === "hammer") {
      const t = (s * 1.05) % 1;
      const raised = mopping ? 0 : t < 0.6 ? Phaser.Math.Easing.Sine.InOut(t / 0.6) : t < 0.7 ? 1 : t < 0.84 ? 1 - ((t - 0.7) / 0.14) ** 2 : 0;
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
      if (!mopping && t > 0.84 && t < 0.95) for (const a of [-2.7, -2.1, -0.9, -0.3]) line(g, 2, 0xffe27a, { x: at.x + cos(a) * 8, y: at.y + sin(a) * 7 }, { x: at.x + cos(a) * 17, y: at.y + sin(a) * 14 });
    }
  }
  /** Those that come in front of everything it holds. */
  const front: Reach[] = [...w.holds()];
  const plan = { x: h.x, y: h.y + 31 * h.k };
  if (w.job === "plan") for (const side of [-1, 1]) if (!mopping || side < 0) front.push({ side, to: { x: plan.x + side * 23 * h.k, y: plan.y + 3 }, bend: { x: h.x + side * 27 * h.k, y: h.y + 14 * h.k } });
  /** How far the hat is pushed up, and how far across the brow the tentacle has got. */
  const up = mopping ? clamp(w.mop! / MOP.up) * clamp((MOP.all - w.mop!) / (MOP.all - MOP.across)) : 0;
  if (mopping) {
    const across = 17 - 34 * Phaser.Math.Easing.Sine.InOut(clamp((w.mop! - MOP.up) / (MOP.across - MOP.up))), k = h.k * 0.78;
    const hand = { x: h.x + across * k, y: h.y + (20 - 30 * up) * k };
    front.push({ to: hand, side: 1, bend: [{ x: h.x + 34 * k, y: h.y + 12 * k }, { x: h.x + 26 * k + across * 0.3 * k, y: h.y + (6 - 20 * up) * k }], tip: 2 });
  }
  const left = front.filter(({ side }) => side < 0).length;
  const hat = w.hard && ((on: G) => {
    on.save().translateCanvas(-3 * up, -4 * up).rotateCanvas(-0.26 * up);
    drawHardHat(on);
    on.restore();
  });
  pup(g, { ...w, facing: mopping ? 0 : facing, eyes: w.strains ? "teeth" : (w.eyes ?? "open"), dry: true, ...(hat && { hat }), walk: w.walking || w.arms ? s * 11 : 0, tip: nod + (w.tip ?? 0), t: s, reaches, away: [left, front.length - left] });
  if (w.job === "plan") {
    // The saucer in white on blue, from the side and from above
    const [wide, tall] = [50 * h.k, 33 * h.k];
    g.fillStyle(0x2a5796).fillRoundedRect(plan.x - wide / 2 - 1, plan.y - tall / 2 - 1, wide + 2, tall + 2, 3).fillStyle(0x3f7fd0).fillRoundedRect(plan.x - wide / 2, plan.y - tall / 2, wide, tall, 2);
    for (const [color, less] of [[0xe4f1ff, 0], [0x3f7fd0, 3]] as const) g.fillStyle(color).slice(plan.x - 4, plan.y + 1, 8.6 * h.k - less / 2, PI, 0).fillPath().fillEllipse(plan.x - 4, plan.y + 3, 32 * h.k - less, 10 * h.k - less, 48);
    g.lineStyle(1.2, 0xe4f1ff, 0.7).strokeCircle(plan.x + 17 * h.k, plan.y - 9 * h.k, 4 * h.k).lineBetween(plan.x + 12 * h.k, plan.y + 11 * h.k, plan.x + 21 * h.k, plan.y + 11 * h.k);
  }
  return () => { for (const r of front) drawReach(g, { middle: h, size: h.k, tips: COLORS.PUPS[(w.tone ?? 0) % 4]! }, r); };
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
