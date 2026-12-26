import Phaser from "phaser";
import type { Vec } from "../core/types.ts";
import { BASE, PUP, WORLD } from "../core/rules.ts";
import type { PupView } from "./PupView.ts";
import { drawTentacle } from "./tentacle.ts";
import { COLORS } from "./theme.ts";

type G = Phaser.GameObjects.Graphics;

/** What a launcher looks like depends on the world. They all work the same way. */
export type SlingId = "vines" | "cactuses" | "capsule" | "coral" | "neon";

/** How the launcher is right now. */
export interface Pose {
  /** Where the pup sits, or would sit. */
  at: Vec;
  /** Where the pup sits before anyone pulls. */
  rest: Vec;
  /** The way it points. */
  angle: number;
  /** From 0 to 1: how hard it is pulled. */
  effort: number;
  /** The same in pixels, which is how far the crew has backed away. */
  hauled: number;
  /** Seconds since the last launch. */
  since: number;
  loaded: boolean;
  /** Milliseconds. */
  time: number;
  crew: PupView[];
  /** The crew is off doing something else. From 0 to 1: how far what they held has dropped. */
  away?: number;
}

export interface Sling {
  /** The parts that never move. */
  stand(g: G, rest: Vec): void;
  /** Everything else, behind the pup and in front of it. */
  draw(back: G, front: G, pose: Pose): void;
}

const GROUND = WORLD.GROUND_Y;
/** How far to each side of the pup the posts stand. */
const APART = BASE.GAP + 5;
/** The rope runs down behind the mat and round this wheel, so the crew can haul along the ground. */
const WHEEL = { x: BASE.LAUNCHER.x, y: GROUND - 9, radius: 6 };
/** The pups who haul on the rope: how far back the first one stands, and the gaps between them. */
export const CREW = { count: 4, first: 74, gap: 23 };

const line = (g: G, width: number, color: number, points: Vec[]) =>
  g.lineStyle(width, color).strokePoints(points.map((p) => new Phaser.Math.Vector2(p.x, p.y)));

/** Two short tentacles that hold on to something in front. */
function hold(g: G, pup: PupView, grips: readonly [Vec, Vec]) {
  pup.hold(pup.moody ? 0 : 2);
  if (pup.moody) return;
  [-1, 1].forEach((s, i) => {
    const { x, y } = pup.torso;
    drawTentacle(g, { x: x + s * 2, y: y + 5 }, { x: x + s * 8, y: y + 10 }, grips[i]!, pup.color, 3, 2.2, false, COLORS.GLORP);
  });
}

interface Rope {
  dark: number;
  light: number;
  wheel: number;
}

/** A rope from the pouch, round the wheel, and through every pair of tentacles in the crew. */
function haulRope(g: G, { at, crew, hauled, effort, time, away }: Pose, { dark, light, wheel }: Rope) {
  const grips = crew.map((c, i) => {
    // It lies on the ground until they are back
    if (away !== undefined) return { x: WHEEL.x - CREW.first - i * CREW.gap + 4, y: GROUND - 2 - 16 * (1 - away * away) };
    const strain = Math.sin(time / 45 + i * 2) * effort * 0.8;
    c.haul(WHEEL.x - CREW.first - i * CREW.gap - hauled + strain, GROUND - PUP.RADIUS - PUP.LIFT, -0.2 * effort);
    return { x: c.torso.x + 4, y: c.torso.y + 8 };
  });
  const rope = (points: Vec[]) => {
    line(g, 3.6, dark, points);
    line(g, 2.2, light, points);
  };
  g.fillStyle(dark).fillRect(WHEEL.x - 3, WHEEL.y, 6, GROUND - WHEEL.y);
  rope([{ x: at.x, y: at.y + 11 }, { x: WHEEL.x + WHEEL.radius, y: WHEEL.y }]);
  const slack = 7 * (1 - effort);
  const [low, first, last] = [{ x: WHEEL.x, y: WHEEL.y + WHEEL.radius }, grips[0]!, grips.at(-1)!];
  rope([low, { x: (low.x + first.x) / 2, y: (low.y + first.y) / 2 + slack }, ...grips, { x: last.x - 13, y: Math.min(GROUND - 1, last.y + 6) }]);
  g.fillStyle(wheel).fillCircle(WHEEL.x, WHEEL.y, WHEEL.radius).fillStyle(dark).fillCircle(WHEEL.x, WHEEL.y, 3);
  if (away === undefined) crew.forEach((c, i) => hold(g, c, [{ x: grips[i]!.x - 3, y: grips[i]!.y }, { x: grips[i]!.x + 3, y: grips[i]!.y }]));
}

function pouch(g: G, at: Vec, dark: number, light: number) {
  g.fillStyle(dark).fillRoundedRect(at.x - 12, at.y + 3, 24, 11, 5.5);
  g.fillStyle(light).fillRoundedRect(at.x - 10, at.y + 4, 20, 7, 3.5);
}

/** How the bands stretch from a post to the pouch. */
type Band = (g: G, from: Vec, to: Vec, pose: Pose, side: number) => void;

/** Two posts with something stretchy between them. */
function posts(colors: { dark: number; mid: number; light: number; mat: number; matDark: number; rope: number }, band: Band, trim?: (g: G, post: Vec, side: number) => void): Sling {
  const { dark, mid, light, mat, matDark, rope } = colors;
  const above = 20;
  return {
    stand(g, { x, y }) {
      const top = y - above;
      g.fillStyle(matDark).fillRoundedRect(x - BASE.GAP + 6, GROUND - 5, BASE.GAP * 2 - 12, 8, 4);
      g.fillStyle(mat).fillRoundedRect(x - BASE.GAP + 6, GROUND - 5, BASE.GAP * 2 - 12, 4, 2);
      for (const s of [-1, 1]) {
        const post = x + s * APART;
        g.lineStyle(5, dark).lineBetween(post, GROUND - 26, post + s * 15, GROUND);
        g.fillStyle(dark).fillRoundedRect(post - 5, top, 10, GROUND - top + 4, 4);
        g.fillStyle(mid).fillRoundedRect(post - 5, top, 7, GROUND - top + 4, 3);
        g.fillStyle(light).fillRoundedRect(post - 4, top + 1, 3, GROUND - top, 1.5);
        trim?.(g, { x: post, y: top }, s);
      }
    },
    draw(g, _front, pose) {
      const { at, rest } = pose;
      haulRope(g, pose, { dark, light: rope, wheel: mid });
      for (const s of [-1, 1]) band(g, { x: rest.x + s * APART, y: rest.y - above + 5 }, { x: at.x + s * 10, y: at.y + 8 }, pose, s);
      pouch(g, at, dark, mid);
    },
  };
}

/** Rubber: thinner the further it stretches. */
const rubber = (dark: number, light: number): Band => (g, from, to) => {
  const thick = Math.max(3.5, 6.5 - Math.hypot(to.x - from.x, to.y - from.y) / 22);
  g.lineStyle(thick + 1.6, dark).lineBetween(from.x, from.y, to.x, to.y);
  g.lineStyle(thick, light).lineBetween(from.x, from.y, to.x, to.y);
  g.fillStyle(light).fillCircle(from.x, from.y, 4.5);
};

/** Something that grows: it sags until it is pulled tight, and has leaves on it. */
const growing = (dark: number, light: number, leaf: number): Band => (g, from, to, { effort, time }, side) => {
  const sag = 9 * (1 - effort);
  const on = (t: number, twist = 0): Vec => ({
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t + Math.sin(Math.PI * t) * sag + Math.sin(t * 15 + twist) * 1.9,
  });
  const strand = (twist: number) => Array.from({ length: 13 }, (_, i) => on(i / 12, twist));
  line(g, 3.4, dark, strand(Math.PI));
  line(g, 2.8, light, strand(0));
  for (const [i, t] of [0.16, 0.4, 0.64, 0.86].entries()) {
    const p = on(t);
    const up = i % 2 ? -1 : 1;
    const sway = Math.sin(time / 500 + i + side) * 1.2;
    g.fillStyle(leaf).fillTriangle(p.x - 2.5, p.y, p.x + 2.5, p.y, p.x + side * 3 + sway, p.y + up * 9);
  }
  // Wound round the top of the post, with an end that hangs down
  for (const [i, color] of [dark, light, dark].entries()) g.fillStyle(color).fillRoundedRect(from.x - 7, from.y - 5 + i * 4, 14, 3.6, 1.8);
  const end = { x: from.x + side * 8 + Math.sin(time / 700 + side) * 1.5, y: from.y + 24 };
  line(g, 2.4, light, [{ x: from.x + side * 5, y: from.y + 4 }, { x: from.x + side * 9, y: from.y + 14 }, end]);
  g.fillStyle(leaf).fillTriangle(end.x - 3, end.y - 3, end.x + 3, end.y - 3, end.x, end.y + 7);
};

const CACTUS = { dark: 0x2f6b3c, mid: 0x4c9a50, light: 0x86c76a, flower: 0xff7fb0, tall: 96 };

/** Two tall cactuses, bent over by a rope tied to their tops until they spring back. */
const cactuses: Sling = {
  stand(g, { x }) {
    for (const s of [-1, 1]) {
      const foot = x + s * APART;
      g.fillStyle(0x54272a).fillEllipse(foot, GROUND + 1, 40, 11).fillStyle(0x935142).fillEllipse(foot, GROUND - 1, 32, 7);
      g.fillStyle(0xb8764a).fillCircle(foot + s * 15, GROUND - 3, 4).fillCircle(foot - s * 13, GROUND - 2, 3);
    }
  },
  draw(g, _front, pose) {
    const { at, rest } = pose;
    haulRope(g, pose, { dark: 0x6d4729, light: 0xe6cf9f, wheel: 0x9a6b43 });
    // The pup's seat hangs from the tops, so wherever it goes they go too.
    const pulled = { x: at.x - rest.x, y: at.y - rest.y };
    const bent = Math.hypot(pulled.x, pulled.y);
    for (const s of [-1, 1]) {
      const foot = { x: rest.x + s * APART, y: GROUND };
      const top = { x: foot.x + pulled.x * 0.95 - s * bent * 0.75, y: GROUND - CACTUS.tall + Math.max(-6, pulled.y * 0.6 + bent * 0.45) };
      const bend = { x: foot.x + s * (3 + bent * 0.35), y: GROUND - CACTUS.tall * 0.62 };
      const on = (t: number): Vec => ({
        x: (1 - t) ** 2 * foot.x + 2 * (1 - t) * t * bend.x + t * t * top.x,
        y: (1 - t) ** 2 * foot.y + 2 * (1 - t) * t * bend.y + t * t * top.y,
      });
      // The rope to the seat, tied below the top
      const [knot, seat] = [on(0.88), { x: at.x + s * 10, y: at.y + 8 }];
      line(g, 3.6, 0x6d4729, [knot, seat]);
      line(g, 2.2, 0xe6cf9f, [knot, seat]);
      // A stubby arm on the outside
      const joint = on(0.42);
      const elbow = { x: joint.x + s * 15, y: joint.y - 1 };
      const tip = { x: elbow.x + s * 1 - s * bent * 0.12, y: elbow.y - 19 };
      for (const [w, color] of [[10, CACTUS.dark], [7.4, CACTUS.mid]] as const) {
        line(g, w, color, [joint, elbow, tip]);
        g.fillStyle(color).fillCircle(elbow.x, elbow.y, w / 2).fillCircle(tip.x, tip.y, w / 2);
      }
      const trunk = Array.from({ length: 17 }, (_, i) => on(i / 16));
      for (const [w, color] of [[17, CACTUS.dark], [14, CACTUS.mid]] as const) {
        line(g, w, color, trunk);
        g.fillStyle(color);
        for (const p of trunk.slice(1)) g.fillCircle(p.x, p.y, w / 2);
      }
      // Ribs, which show the bend
      for (const [off, color] of [[-3.4, CACTUS.light], [1.2, CACTUS.dark], [4.6, CACTUS.dark]] as const) line(g, 1.2, color, trunk.map((p) => ({ x: p.x + off, y: p.y })));
      for (const t of [0.15, 0.32, 0.5, 0.67, 0.82]) {
        const p = on(t);
        g.fillStyle(0xf6f0c8).fillCircle(p.x - 1, p.y, 0.9).fillCircle(p.x + 3, p.y - 5, 0.9);
      }
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        g.fillStyle(CACTUS.flower).fillCircle(top.x + Math.cos(a) * 3.6, top.y - 7 + Math.sin(a) * 3, 2.6);
      }
      g.fillStyle(0xffe27a).fillCircle(top.x, top.y - 7, 2);
      line(g, 3, 0xe6cf9f, [{ x: knot.x - 8, y: knot.y }, { x: knot.x + 8, y: knot.y }]);
    }
    pouch(g, at, 0x6d4729, 0xc49262);
  },
};

const HULL = { light: 0xeef2ff, mid: 0xb9c3e0, dark: 0x66709a, deep: 0x2b2f56, stripe: 0xe2445c, glow: 0x5fe0ff, hot: 0xffc84a };
/** Where the crew works: at a lever, at the desk in twos, and on the radio. */
const STATIONS = [WHEEL.x - 80, WHEEL.x - 108, WHEEL.x - 131, WHEEL.x - 160];
const DESK = { x: WHEEL.x - 119, y: GROUND - 19 };

/** A capsule on a magnetic rail. The rings along it charge up as it is pulled back, and its doors open as it fires. */
const capsule: Sling = {
  stand(g, { x }) {
    // The pad, with its warning stripes
    g.fillStyle(HULL.dark).fillRoundedRect(x - 56, GROUND - 7, 112, 11, 4).fillStyle(HULL.mid).fillRoundedRect(x - 56, GROUND - 7, 112, 5, 2.5);
    for (let i = 0; i < 9; i++) g.fillStyle(i % 2 ? HULL.deep : HULL.hot).fillRect(x - 45 + i * 10, GROUND - 2, 10, 4);
    // The desk, and the cable from it to the pad
    line(g, 4, HULL.deep, [{ x: DESK.x + 20, y: GROUND - 3 }, { x: x - 52, y: GROUND - 3 }]);
    line(g, 1.6, HULL.glow, [{ x: DESK.x + 20, y: GROUND - 3 }, { x: x - 52, y: GROUND - 3 }]);
  },
  draw(g, front, pose) {
    const { at, rest, angle, effort, since, loaded, time, crew, away } = pose;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    /** A place on the rail: so far along it, and so far to one side. */
    const on = (along: number, across = 0): Vec => ({ x: rest.x + cos * along - sin * across, y: rest.y + sin * along + cos * across });
    const kick = Math.max(0, 1 - since * 3.5) * Math.cos(since * 40);

    // Legs up to the pivot
    for (const s of [-1, 1]) {
      line(g, 8, HULL.dark, [{ x: rest.x + s * 40, y: GROUND - 6 }, { x: rest.x + s * 17, y: rest.y + 21 }]);
      line(g, 3, HULL.mid, [{ x: rest.x + s * 39, y: GROUND - 8 }, { x: rest.x + s * 16, y: rest.y + 20 }]);
    }
    g.fillStyle(HULL.dark).fillRoundedRect(rest.x - 23, rest.y + 17, 46, 11, 5).fillStyle(HULL.mid).fillRoundedRect(rest.x - 23, rest.y + 17, 46, 5, 2.5);
    for (let i = 0; i < 5; i++) g.fillStyle(effort > i / 5 + 0.02 ? (i > 3 ? HULL.stripe : HULL.hot) : HULL.deep).fillCircle(rest.x - 14 + i * 7, rest.y + 25, 2);

    // Rails either side of the capsule, joined by rings that light up one by one
    for (const s of [-1, 1]) {
      const [low, high] = [on(-34 + kick * 3, s * 18), on(42 + kick * 3, s * 18)];
      line(g, 6, HULL.dark, [low, high]);
      line(g, 2.6, HULL.light, [low, high]);
      g.fillStyle(HULL.stripe).fillCircle(high.x, high.y, 3.6).fillCircle(low.x, low.y, 3.6);
    }
    for (let i = 0; i < 4; i++) {
      const lit = effort > (i + 0.5) / 4 || (since < 0.35 && since * 12 > i);
      const along = -26 + i * 21;
      const ring = [-1, -0.5, 0, 0.5, 1].map((t) => on(along - 5 * (1 - t * t), t * 18));
      if (lit) g.lineStyle(9, HULL.glow, 0.22 + 0.1 * Math.sin(time / 50 + i)).strokePoints(ring.map((p) => new Phaser.Math.Vector2(p.x, p.y)));
      line(g, 3, lit ? 0xd4f9ff : 0x3f5f94, ring);
    }
    // The piston that draws it back
    const tail = { x: at.x - cos * 17, y: at.y - sin * 17 };
    line(g, 5, HULL.mid, [on(-36), tail]);
    line(g, 2, HULL.light, [on(-36), tail]);

    // The capsule: the back half behind the pup, and two doors that swing open
    const inside = (along: number, across: number): Vec => ({ x: at.x + cos * along - sin * across, y: at.y + sin * along + cos * across });
    const shape = (points: Array<[number, number]>) => points.map(([a, b]) => { const p = inside(a, b); return new Phaser.Math.Vector2(p.x, p.y); });
    g.fillStyle(HULL.dark).fillPoints(shape([[-18, -9], [-18, 9], [-10, 14], [6, 14], [6, -14], [-10, -14]]), true);
    g.fillStyle(HULL.deep).fillPoints(shape([[-12, -10], [-12, 10], [8, 12], [8, -12]]), true);
    const open = loaded ? 0 : Math.min(1, since * 9);
    for (const s of [-1, 1]) {
      const out = s * (13 + open * 7);
      g.fillStyle(HULL.light).fillPoints(shape([[-15, s * 8], [-10, out], [9, out], [17 - open * 6, s * (7 + open * 15)], [9, s * 10], [-9, s * 9]]), true);
      g.fillStyle(HULL.stripe).fillPoints(shape([[-7, out + s], [-3, out + s], [-3, s * 9.5], [-7, s * 9.5]]), true);
    }
    if (loaded) {
      // Glass over the nose
      const nose = shape([[8, -12], [14, -9], [19, -4], [20.5, 0], [19, 4], [14, 9], [8, 12]]);
      front.fillStyle(0xbfeaff, 0.22).fillPoints(nose, true).lineStyle(1.8, HULL.light, 0.9).strokePoints(nose);
    }
    // Steam as it goes
    if (since < 0.7) {
      for (let i = 0; i < 7; i++) {
        const s = i % 2 ? 1 : -1;
        const p = on(-30 - i * 2, s * (10 + since * (50 + i * 14)));
        g.fillStyle(0xe8f2ff, 0.42 * (1 - since / 0.7)).fillCircle(p.x, Math.min(GROUND - 8, p.y), 5 + since * 16);
      }
    }

    // The crew stays at its posts instead of hauling
    const here = away === undefined;
    if (here) crew.forEach((c, i) => c.haul(STATIONS[i]!, GROUND - PUP.RADIUS - PUP.LIFT, i ? 0 : -0.16 * effort));
    const lever = { x: STATIONS[0]! + 15 - effort * 9, y: GROUND - 27 + effort * 5 };
    const box = STATIONS[0]! + 15;
    line(g, 3, HULL.mid, [{ x: box, y: GROUND - 9 }, lever]);
    g.fillStyle(HULL.stripe).fillCircle(lever.x, lever.y, 3.6);
    g.fillStyle(HULL.dark).fillRoundedRect(box - 7, GROUND - 11, 14, 12, 3).fillStyle(effort > 0.95 ? HULL.stripe : HULL.hot).fillCircle(box, GROUND - 6, 2);
    if (here) hold(g, crew[0]!, [lever, { x: lever.x, y: lever.y + 4 }]);
    // The desk with its screens
    g.fillStyle(HULL.dark).fillRoundedRect(DESK.x - 23, DESK.y + 4, 46, 16, 3).fillStyle(HULL.mid).fillRoundedRect(DESK.x - 26, DESK.y, 52, 6, 3);
    for (const [i, x] of [DESK.x - 19, DESK.x + 3].entries()) {
      g.fillStyle(HULL.deep).fillRoundedRect(x, DESK.y + 7, 16, 10, 2);
      for (let k = 0; k < 5; k++) {
        const high = i ? 1 + 6 * Math.max(0, Math.min(1, effort * 5 - k)) : 3 + 2.6 * Math.sin(time / 260 + k * 1.3);
        g.fillStyle(i ? HULL.hot : 0x8dff9a).fillRect(x + 1.8 + k * 2.6, DESK.y + 15.5 - high, 1.8, high);
      }
    }
    if (here) for (const [i, c] of [crew[1]!, crew[2]!].entries()) {
      const tap = (n: number) => Math.max(0, Math.sin(time / 130 + i * 2 + n * 2.4)) * 2.5;
      hold(g, c, [{ x: c.torso.x - 6, y: DESK.y - tap(0) }, { x: c.torso.x + 6, y: DESK.y - tap(1) }]);
    }
    // The last one listens on the radio
    const { x, y } = here ? crew[3]!.torso : { x: STATIONS[3]!, y: 0 };
    g.fillStyle(HULL.dark).fillRoundedRect(x - 21, GROUND - 13, 11, 13, 2).lineStyle(1.5, HULL.mid).lineBetween(x - 13, GROUND - 13, x - 13, GROUND - 31);
    g.fillStyle(Math.sin(time / 300) > 0 ? HULL.stripe : HULL.dark).fillCircle(x - 13, GROUND - 32, 2).fillStyle(0x8dff9a).fillCircle(x - 16, GROUND - 8, 2);
    if (here) hold(g, crew[3]!, [{ x: x - 11, y: y + 7 }, { x: x + 5, y: y + 12 }]);

  },
};

export const SLINGS: Record<SlingId, Sling> = {
  vines: posts({ dark: 0x5b3c22, mid: 0x8a6038, light: 0xb58a52, mat: 0x74b84a, matDark: 0x35591a, rope: 0xa9c468 }, growing(0x3f7a2c, 0x7fbf45, 0x9ad650)),
  cactuses,
  capsule,
  coral: posts({ dark: 0x9c4560, mid: 0xe07a8c, light: 0xffb3b0, mat: 0x35c79a, matDark: 0x115c58, rope: 0x7fd8b0 }, growing(0x14615a, 0x2fa585, 0x4cc79c), (g, { x, y }, s) => {
    // Knobbly branches
    for (const [dx, dy, r] of [[-4, 0, 5], [4, -1, 4.5], [s * 8, 22, 4.5], [s * 11, 17, 4], [-s * 7, 34, 4]] as const) g.fillStyle(0xe07a8c).fillCircle(x + dx, y + dy, r).fillStyle(0xffb3b0).fillCircle(x + dx - 1, y + dy - 1.4, r * 0.45);
  }),
  neon: posts({ dark: 0x2a1a5e, mid: 0xff5ad0, light: 0xffc0f0, mat: 0x3df0e0, matDark: 0x17606a, rope: 0x3df0e0 }, rubber(0x17606a, 0x3df0e0)),
};
