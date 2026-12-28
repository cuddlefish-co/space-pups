import { WORLD } from "../core/rules.ts";
import { type Face, type Pose, LEVER, SEATS, SWITCH, chair, controls, domeAir, domeGlass, headOf, pup, saucer } from "./diver.ts";
import { type Reach, HEAD, drawReach } from "./figure.ts";
import { STAND } from "./PupView.ts";
import { gullFlying, gullUpClose } from "./gulls.ts";
import { closeUp } from "./quick.ts";
import { drawCabin, drawGlass, drawHull, LIGHTS, STEEL } from "./saucer.ts";
import { type G, type P, at, blob, clamp, ease, glow, lerp, line, poly, rand, rays, seg, stream, waterAt, waves } from "./sea.ts";
import { gull } from "./seaLife.ts";
import { mix } from "./tentacle.ts";

// The pictures of how Full Fathom 5000 ends. Each is drawn from the seconds since it began.

const { WIDTH: W, HEIGHT: H } = WORLD;
const { sin, cos, PI, max, min, exp, floor, abs, sqrt } = Math;

/** The parts of the story in order, and how long each lasts. The last one goes on for good. */
const BEATS = [
  /** One view from the first bubbles until the lid is shut: they come up, climb in and bail. */
  { id: "surface", secs: 18.2 },
  /** From inside: the engine won't start. */
  { id: "crank", secs: 6.2 },
  /** From outside: it nearly does. */
  { id: "sputter", secs: 2.8 },
  /** From inside: a good thump does it. */
  { id: "thump", secs: 3.1 },
  { id: "lift", secs: 4 },
  /** From inside: they are not alone. */
  { id: "cry", secs: 5.2 },
  { id: "away", secs: 5 },
] as const;
export type SurfaceBeat = (typeof BEATS)[number]["id"];

export function surfaceAt(time: number) {
  let from = 0;
  for (const beat of BEATS) {
    if (time < from + beat.secs || beat === BEATS.at(-1)) return { id: beat.id, t: time - from };
    from += beat.secs;
  }
  throw new Error("There is always a last part");
}
/** When a part starts, in seconds. */
export const surfaceStart = (id: SurfaceBeat) => BEATS.slice(0, BEATS.findIndex((b) => b.id === id)).reduce((sum, { secs }) => sum + secs, 0);

/** When things happen in a part, in seconds since it began. */
export const UP = {
  /** When each of them breaks the surface. The last is the smallest, and comes up fastest. */
  pops: [2.3, 2.75, 3.15, 3.6, 4.5],
  /** The first one climbs on to the rim, and pushes the lid open. */
  climb: 5.5, open: 6.2, board: 7.1, apart: 0.5,
  bail: 9.7, done: 15.4,
  /** The gull makes up its mind while nobody is looking, just before the lid comes down. */
  sneak: 16.3, shut: 16.7, closed: 17.3,
} as const;
/** When water goes over the side: who throws it, and when for the first time. */
export const TOSS = { every: 1.15, first: [0.55, 0.95, 1.3] } as const;
export const CRANK = { flip: 0.9, dead: 2.2, again: 2.8, squirt: 3.6, dry: 4.4, peek: 4.7, hide: 5.7 } as const;
export const SPUTTER = { up: 0.3, plop: 1.75 } as const;
export const THUMP = { hit: 1.1 } as const;
export const LIFTED = { off: 1 } as const;
export const CRY = { rise: 0.6, up: 1.4, out: 1.9, end: 3.4 } as const;
export const AWAY = { calm: 1.9, gone: 4.4 } as const;

/** The smallest of the five. */
const TINY = 4;
const loud = (t: number, from: number, to: number, soft = 0.12) => ease(seg(t, from, from + soft)) * (1 - ease(seg(t, to - soft, to)));

// ---- The sea in the morning ----

const SEA = 560;
const SKY = { top: 0x2f86c6, middle: 0xa9dcec, low: 0xffe9c4 };

function sky(g: G, horizon: number, sunX = 120) {
  const from = min(-40, horizon - 1700);
  const n = 120;
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1);
    g.fillStyle(k < 0.78 ? mix(SKY.top, SKY.middle, k / 0.78) : mix(SKY.middle, SKY.low, (k - 0.78) / 0.22)).fillRect(-60, from + floor(((horizon - from) * i) / n), W + 120, (horizon - from) / n + 2);
  }
  glow(g, sunX, horizon - 96, 230, 0xfff2c0, 0.6);
  g.fillStyle(0xfffbe6).fillCircle(sunX, horizon - 96, 36);
}

function cloud(g: G, x: number, y: number, size: number, seed: number) {
  for (let i = 0; i < 7; i++) {
    const d = i / 6 - 0.5;
    g.fillStyle(i % 2 ? 0xffffff : 0xf3f1ea, 0.75).fillEllipse(x + d * 210 * size, y - (1 - abs(d) * 2) * 16 * size + (rand(seed + i) - 0.5) * 10 * size, (86 - abs(d) * 60) * size, (44 - abs(d) * 34 + rand(seed * 3 + i) * 10) * size);
  }
}
const CLOUDS = [[110, 330, 0.7], [470, 250, 1], [250, 130, 0.8], [560, 40, 0.7], [60, -60, 1], [380, -160, 0.9]] as const;

/** Sky, clouds, the far coast and the sea up to the row of waves that everything floats in. */
function outside(g: G, t: number, sea: number) {
  sky(g, sea);
  CLOUDS.forEach(([x, y, size], i) => cloud(g, x - t * 3, y + sea - SEA, size, i * 9));
  poly(g, 0x8aa7b8, [[330, sea - 26], [380, sea - 60], [430, sea - 46], [480, sea - 74], [540, sea - 52], [650, sea - 66], [650, sea], [300, sea]]);
  waves(g, t + 4, sea - 26, 0x7cc9d2, 2, sea + 30);
  waves(g, t + 2, sea - 13, 0x5fbdca, 3, sea + 30);
}
/** The water under the surface, behind whoever is in it. */
function below(g: G, sea: number, deep: number) {
  for (let i = 0; i < 60; i++) g.fillStyle(waterAt(4 + 150 * (i / 59) ** 1.1)).fillRect(-60, floor(sea + (i * deep) / 60), W + 120, deep / 60 + 2);
}
/** The same in front of them, thin enough to see them through it. */
function front(g: G, t: number, sea: number, deep: number) {
  waves(g, t, sea, 0x3fb2c4, 4, sea + deep);
}
const over = (g: G, t: number, sea: number, deep: number) => {
  const top = Array.from({ length: 41 }, (_, i): P => [i * 16 - 20, sea + sin(i * 0.55 + t * 1.6) * 4 + sin(i * 0.23 - t) * 2.4]);
  poly(g, 0x2fa3bb, [...top, [640, sea + deep], [-20, sea + deep]], 0.42);
  line(g, 3, 0xd8f8f6, top, 0.75);
};

/** Water thrown up where something goes in or comes out. */
function spray(g: G, u: number, x: number, y: number, wide: number, high: number, n = 18) {
  if (u <= 0 || u >= 1) return;
  for (let i = 0; i < n; i++) {
    const s = (i + 0.5) / n * 2 - 1, k = clamp(u * (1 + rand(i) * 0.5));
    g.fillStyle(i % 3 ? 0xffffff : 0xbdeff2, 0.85 * (1 - k)).fillCircle(x + s * wide * (0.35 + k * 0.8), y - sin(k * PI) * high * (0.4 + 0.6 * rand(i * 7)) * (1.15 - abs(s) * 0.6), 2 + rand(i * 3) * 4);
  }
}

/** A bucketful on its way from one place to another. */
function gush(g: G, u: number, [x0, y0]: P, [x1, y1]: P, high: number, size: number) {
  if (u <= 0 || u >= 1.25) return;
  for (let i = 0; i < 16; i++) {
    const k = u * 1.15 - i * 0.017 - rand(i) * 0.05;
    if (k <= 0 || k >= 1) continue;
    g.fillStyle(i % 4 ? 0x8fdfe8 : 0xffffff, 0.9).fillCircle(lerp(x0, x1, k) + (rand(i * 3) - 0.5) * size * 2.6 * k, lerp(y0, y1, k * k * 0.6 + k * 0.4) - sin(k * PI) * high + (rand(i * 5) - 0.5) * size * 2, size * (1 - i * 0.04) * (0.6 + rand(i * 9) * 0.6));
  }
}

// ---- The saucer, with a lid that opens ----

/** The dome lies on the hull between these, in the saucer's own scale. */
const DOME = { x: -6, y: -10, r: 37 };
const HINGE: P = [DOME.x + DOME.r, DOME.y];
const OPEN = 1.75;
/** The edge of the lid that comes up. */
const edgeOf = (lid: number): P => [HINGE[0] - 74 * cos(lid * OPEN), HINGE[1] - 74 * sin(lid * OPEN)];

interface Afloat { lid: number; /** How high the water stands inside of the dome, from 0 to 1. */ full: number; /** Whoever is in it, drawn between the back and the front of the hull. */ inside?: () => void; fish?: boolean }

function openSaucer(g: G, t: number, { lid, full, inside, fish }: Afloat) {
  const { x, y, r } = DOME;
  if (lid < 0.03) drawCabin(g);
  else g.fillStyle(0x3b2a55).fillEllipse(x, y - 3, r * 2, 13);
  const lidded = (draw: () => void) => {
    g.save().translateCanvas(...HINGE).rotateCanvas(lid * OPEN).translateCanvas(-HINGE[0], -HINGE[1]);
    draw();
    g.restore();
  };
  if (lid >= 0.03) lidded(() => drawGlass(g, 0.3));
  if (full > 0) {
    const h = full * r, half = (d: number) => sqrt(max(0, r * r - d * d)) - 1.5, n = 14;
    const top = Array.from({ length: n + 1 }, (_, i): P => { const px = x + lerp(-1, 1, i / n) * half(h); return [px, y - h + sin(i * 0.8 + t * 3) * 1.1]; });
    const side = (s: number) => Array.from({ length: 7 }, (_, i): P => { const d = h * (1 - i / 6); return [x + s * half(d), y - d]; });
    poly(g, 0x4cc4cc, [...top, ...side(1), ...side(-1).reverse()], 0.85);
    line(g, 1.2, 0xe6fbff, top, 0.9);
  }
  if (fish) {
    const a = t * 1.3, way = cos(a) > 0;
    at(g, x + sin(a) * 19, y - 8 + sin(t * 2.3) * 2, 0.34, 0, () => littleFish(g, t), !way);
  }
  inside?.();
  if (lid < 0.03) drawGlass(g, 0.12);
  drawHull(g);
  g.lineStyle(1.3, STEEL.dark, 0.9).strokeRoundedRect(-52, -4, 25, 13, 3);
  LIGHTS.forEach((lx) => g.fillStyle(0x3f5a55).fillCircle(lx, 4, 3));
}

function littleFish(g: G, t: number) {
  const w = sin(t * 14) * 4;
  poly(g, 0xe8812c, [[-14, 0], [-28, -10 + w], [-26, 10 + w]]);
  blob(g, 0xffa53c, [[18, 0], [6, -11], [-10, -7], [-17, 0], [-10, 7], [6, 10]]);
  g.fillStyle(0xffffff).fillCircle(9, -2.5, 3.6).fillStyle(0x10141f).fillCircle(10, -2.5, 2);
}

/** A tin bucket around its middle. */
function bucket(g: G, x: number, y: number, size: number, turn: number, full: boolean) {
  at(g, x, y, size, turn, () => {
    g.lineStyle(1.4, 0x5a6088).beginPath().arc(0, -8, 9, PI, 0).strokePath();
    poly(g, 0x8a90b4, [[-10, -8], [10, -8], [7.4, 10], [-7.4, 10]]);
    poly(g, 0xd6dcf2, [[-7.6, -7], [-3, -7], [-3, 9], [-5.4, 9]]);
    g.fillStyle(full ? 0x4cc4cc : 0x4a4f74).fillEllipse(0, -8, 20, 5.5);
  });
}
/** A helmet makes a good bowl the other way up. */
function bowl(g: G, x: number, y: number, r: number, turn: number, full: boolean) {
  at(g, x, y, r / 10, turn, () => {
    if (full) g.fillStyle(0x4cc4cc, 0.9).slice(0, 0, 8.6, 0.15, PI - 0.15).fillPath();
    g.fillStyle(0xd8fffb, 0.3).slice(0, 0, 10, -0.3, PI + 0.3).fillPath();
    g.lineStyle(1.5, 0xe8fffc, 0.9).beginPath().arc(0, 0, 10, -0.3, PI + 0.3).strokePath();
    line(g, 2.2, 0xa9b0cf, [[-9.8, -3], [9.8, -3]]);
  });
}

// ---- Up, in and out with the water ----

/** Where they float, from the one next to the saucer. */
const FLOAT = [[222, 0], [163, 4], [104, 0], [46, 6], [192, 30]] as const;
const SHIP = { x: 416, size: 1.62 };
/** The size of one of them in the water, and once it is in the saucer, whose own scale that is. */
const SWIM = 1.12, SEATED = 0.37 / HEAD;

const bobbing = (t: number) => ({ y: sin(t * 1.5) * 3.5, turn: sin(t * 1.15) * 0.035 });

/** Where the saucer is, which lies lower the more water there is in it. */
function hullAt(t: number) {
  const { bail, done, climb } = UP;
  const wet = 1 - ease(seg(t, bail, done)), { y, turn } = bobbing(t);
  // It dips each time somebody lands on it
  let dip = t > climb ? 5 * sin(min(PI, (t - climb - 0.4) * 6)) * (t > climb + 0.4 ? 1 : 0) : 0;
  for (let i = 1; i < 5; i++) { const s = t - boardAt(i) - 0.42; if (s > 0 && s < 0.6) dip += 6 * sin((s / 0.6) * PI); }
  return { x: SHIP.x, y: SEA + lerp(-13, 6, wet) + y + dip, turn: turn + 0.09 * wet, size: SHIP.size };
}
const boardAt = (i: number) => (i ? UP.board + (i - 1) * UP.apart : UP.climb);

/** From the scale of the saucer to the screen. */
const onHull = (hull: ReturnType<typeof hullAt>, [x, y]: P): P => [hull.x + (cos(hull.turn) * x - sin(hull.turn) * y) * hull.size, hull.y + (sin(hull.turn) * x + cos(hull.turn) * y) * hull.size];

/** Whoever is in the open hull: across, how high the head comes, and what it bails with. */
const BAILERS = [{ x: -28, tool: "bucket" }, { x: -6, tool: "mouth" }, { x: 17, tool: "bowl" }] as const;
const RIM: P = [-66, -11];

function surface(g: G, t: number) {
  const { pops, climb, open, bail, done, sneak, shut, closed } = UP;
  // Up along with them, and then nearer to the saucer
  const under = 1 - ease(seg(t, 0.5, 3)), near = ease(seg(t, bail - 1.3, bail + 0.3));
  const zoom = lerp(1.06, 1.62, near), hull = hullAt(t);
  const look = { x: lerp(300, SHIP.x - 16, near), y: lerp(SEA - 10 + under * 560, SEA - 30, near) };
  closeUp(zoom);
  g.save().translateCanvas(W / 2, H * 0.5).scaleCanvas(zoom, zoom).translateCanvas(-clamp((look.x - W / 2 / zoom) / 1000) * 1000 - W / 2 / zoom, -look.y);
  outside(g, t, SEA);
  const deep = 1300;
  front(g, t, SEA, 30);
  below(g, SEA + 6, deep);
  if (under > 0) rays(g, t, 0.05 * under, SEA + 4);
  if (t < 6) stream(g, t, 170, SEA + 620, 22, 620, 260, 8);

  const lid = ease(seg(t, open, open + 0.7)) * (1 - ease(seg(t, shut, closed)));
  const full = 0.62 * (1 - ease(seg(t, open + 0.12, open + 0.75)));
  const swimmers: Array<() => void> = [];
  const aboard: number[] = [];
  let onRim: (() => void) | null = null;
  for (let i = 0; i < 5; i++) {
    const [x, low] = FLOAT[i]!, pop = pops[i]!, go = boardAt(i), s = t - pop;
    const baby = i === TINY, k = baby ? 0.74 : 1;
    const base = { size: SWIM, helmet: true, baby, tone: i, t: t + i, hang: true };
    if (t < go) {
      // Shoots up out of the water, and bobs until it is still
      const speed = baby ? 250 : 185, high = baby ? 140 : 44;
      const y = s < 0 ? -s * speed : -high * sin(min(PI, s * (baby ? 4.6 : 6))) + (s > (baby ? 0.68 : 0.52) ? 13 * sin((s - 0.5) * 5) * exp(-1.6 * (s - 0.5)) : 0) + 3 * sin(t * 1.7 + i) * seg(s, 1, 2);
      const head = SEA + low - 12 + y;
      const eyes: Face = s > 0 && s < 0.9 ? "gasp" : "open";
      swimmers.push(() => pup(g, { ...base, x: x + sin(t * 1.2 + i * 2) * 4, feet: head + STAND * SWIM * k, eyes, facing: s < 0 ? 0 : s < 1.1 ? 0 : 0.9, walk: t * (s < 0 ? 11 : 5) + i, lean: sin(t * 1.4 + i) * 0.05, ...(s > 0.15 && s < 1.2 && { arms: "up" as const, up: loud(s, 0.15, 1.2, 0.25) }) }));
      swimmers.push(() => spray(g, s / 0.7, x, SEA + low, baby ? 58 : 38, baby ? 120 : 62));
      if (baby) swimmers.push(() => spray(g, (s - 0.68) / 0.6, x, SEA + low, 50, 66));
      continue;
    }
    // Out of the water on to the rim, and in through the top
    const a = (t - go) / 0.42, first = i === 0;
    const rim = onHull(hull, RIM), stay = first ? (open + 0.85 - go) / 0.42 : 1.12, b = (t - go) / 0.42 - stay;
    if (b >= 1) { aboard.push(i); continue; }
    const into = onHull(hull, [-14, 8]);
    const hop = clamp(a), jump = clamp(b);
    const x1 = b > 0 ? lerp(rim[0], into[0], jump) : lerp(x, rim[0], hop);
    const floor0 = SEA + low + 20, feet = b > 0 ? lerp(rim[1], into[1], jump * jump) - sin(jump * PI) * 46 : lerp(floor0, rim[1], hop) - sin(hop * PI) * 44;
    const one: Pose = { ...base, x: x1, feet, size: lerp(SWIM, SEATED * hull.size, ease(jump)), hang: hop < 1 || b > 0, facing: 0.9, walk: t * 9 };
    if (hop >= 1 && b <= 0) {
      if (first) {
        // It pushes the lid up until it stays open by itself
        const push = seg(t, open - 0.25, open);
        const e = onHull(hull, edgeOf(min(lid, 0.5)));
        Object.assign(one, { hang: false, walk: 0, lean: 0.12 * push, eyes: lid < 0.6 && push ? "teeth" : "open", dry: true, hold: push && lid < 0.3 ? e : undefined, ...(lid > 0.6 && { arms: "up" as const }) });
      } else Object.assign(one, { hang: false, walk: 0 });
    }
    onRim = () => { pup(g, one); if (a < 1.6) spray(g, a / 1.6, x, SEA + low, 34, 50); };
  }

  swimmers.forEach((draw) => draw());
  if (t > climb) for (let i = 1; i < 5; i++) spray(g, (t - boardAt(i)) / 0.6, FLOAT[i]![0], SEA + FLOAT[i]![1], 34, 50);

  const bailing = t > bail && t < done + 0.4;
  const spill = seg(t, open + 0.1, open + 1);
  at(g, hull.x, hull.y, hull.size, hull.turn, () => {
    gullOnBoard(g, t, false);
    openSaucer(g, t, {
      lid, full, fish: t < open + 0.2,
      inside: () => {
        if (t > sneak + 0.35) gullOnBoard(g, t, true);
        if (!aboard.length) return;
        if (t > bail - 0.35) crew(g, t);
        else aboard.filter((i) => i !== TINY).slice(0, 3).forEach((i, n) => pup(g, { x: [-28, 17, -6][n]!, feet: -26 + sin(t * 3 + n) + STAND * SEATED, size: SEATED, tone: i, t: t + i, helmet: true, facing: -0.8 }));
      },
    });
    // What was in it runs out over the sides
    if (spill > 0 && spill < 1) for (const s of [-1, 1]) for (let i = 0; i < 26; i++) {
      const p = (rand(i) + t * 2.3) % 1, out = s * (26 + p * (56 + rand(i * 3) * 22));
      g.fillStyle(i % 4 ? 0x7fdbe4 : 0xffffff, 0.85 * sin(spill * PI)).fillEllipse(DOME.x + out, -16 + p * p * 34 + rand(i * 7) * 6, 9 - p * 3, 5);
    }
    const f = seg(t, open + 0.2, open + 1.1);
    if (f > 0 && f < 1) at(g, lerp(-20, -150, f), -20 - sin(f * PI) * 46 + f * 34, 0.34, -0.8 + f * -1.4, () => littleFish(g, t * 2), true);
    if (bailing) {
      const s = t - bail;
      // Off to the left, spat out in the middle, and to the front on the right
      const goes = [[[-52, -46], [-122, 16], 26, 3.6], [[-13, -35], [-96, 14], 40, 1.9], [[36, -36], [84, 34], 20, 3.2]] as const;
      goes.forEach(([from, to, high, size], i) => {
        for (let n = 0; n < 6; n++) {
          const at0 = TOSS.first[i]! + n * TOSS.every;
          if (at0 > done - bail) break;
          const u = (s - at0) / 0.55;
          gush(g, u, from, to, high, size);
          spray(g, (u - 1) / 0.8, to[0], to[1], 15, 18, 10);
        }
      });
    }
  });
  // On its way in at the end
  if (t < climb - 0.01 || onRim) onRim?.();
  if (t > bail - 1 && t < done + 1.2) tiny(g, t, hull);
  over(g, t, SEA + 7, deep);
  if (f0(t)) spray(g, (t - open - 1.1) / 0.6, onHull(hull, [-150, 14])[0], SEA + 8, 20, 30, 10);
  // One feather is left
  if (t > closed - 0.45) {
    const s = t - closed + 0.45, [x, y] = onHull(hull, [-34, -50]);
    at(g, x + sin(s * 3.4) * 13 - s * 8, y + s * 17, 0.8, 0.5 + sin(s * 3.4 + 0.8) * 0.5, () => { blob(g, 0xf4f6fa, [[-9, 0], [0, -3.4], [10, -1], [2, 3]]); line(g, 0.9, 0xa9b4c6, [[-12, 0.6], [8, -0.6]]); });
  }
  g.restore();
  closeUp(1);
}
const f0 = (t: number) => t > UP.open + 1.1 && t < UP.open + 1.7;

/** The baby has a cup and stands on the rim, where most of the water comes by. Until it is time to go in. */
function tiny(g: G, t: number, hull: ReturnType<typeof hullAt>) {
  const { bail, done } = UP;
  if (t < boardAt(TINY) + 0.95) return;
  const s = t - bail, out = seg(t, bail - 0.45, bail - 0.1), back = seg(t, done + 0.3, done + 0.7);
  if (!out || back >= 1) return;
  // The third bucket is meant for the sea
  const wet = s - TOSS.first[0] - TOSS.every * 2 - 0.2, soaked = wet > 0 && wet < 1.3;
  const from: P = [-20, 4], x = lerp(from[0], -72, ease(out)) + 52 * ease(back), y = lerp(4, -9, out) - sin(out * PI) * 26 + 14 * back - sin(back * PI) * 24;
  const p = ((s / 0.9) % 1 + 1) % 1, dip = sin(p * PI * 2), [cx, cy]: P = [x - 11 - 3 * dip, y - 14 - 4 * dip];
  at(g, hull.x, hull.y, hull.size, hull.turn, () => {
    pup(g, { x: x + (soaked ? sin(t * 40) * 0.8 * (1 - wet / 1.3) : 0), feet: y, size: SEATED * 1.25, baby: true, tone: TINY, t, facing: soaked ? 0 : -0.9, eyes: soaked ? "brace" : "open", dry: true, hang: (out < 1 || back > 0), reaches: back ? [] : [{ to: { x: cx, y: cy }, side: -1, bend: { x: x - 8, y: y - 6 } }] });
    if (!back) {
      bucket(g, cx, cy, 0.3, -1.2 * max(0, dip), dip < 0.5);
      if (dip > 0.4) for (let i = 0; i < 3; i++) g.fillStyle(0x8fdfe8, 0.9).fillCircle(cx - 4 - i * 2 - p * 6, cy + 2 + i * 3 + p * 8, 1);
    }
    if (soaked) for (let i = 0; i < 9; i++) { const q = (wet * 1.6 + rand(i)) % 1; g.fillStyle(0x8fdfe8, 0.9 * (1 - q)).fillCircle(x + (rand(i * 3) - 0.5) * (22 + q * 26), y - 24 + q * 24, 1.8); }
  });
}

/** The three in the open hull. Behind its front, so that only what is above the rim shows. */
function crew(g: G, t: number) {
  const s = t - UP.bail, over = s > UP.done - UP.bail;
  const away = t > UP.sneak - 0.5;
  BAILERS.forEach(({ x, tool }, i) => {
    // Down to scoop, up, and out it goes
    const p = ((((s - TOSS.first[i]!) / TOSS.every) % 1) + 1) % 1, up = over ? 0.4 : p < 0.12 ? 1 : p < 0.4 ? 1 - ease((p - 0.12) / 0.28) : p < 0.62 ? 0 : ease((p - 0.62) / 0.3);
    const throwing = !over && (p > 0.95 || p < 0.16), busy = s > -0.1 && !over;
    const side = i === 0 ? -1 : 1, y = -24 - (tool === "mouth" ? up * 13 - 5 : up * 5);
    const tone = [0, 1, 3][i]!;
    const base: Pose = { x, feet: y + STAND * SEATED, size: SEATED, tone, t: t + i, dry: true, facing: over ? (away ? -0.9 : [0.8, -0.6, -0.8][i]!) : tool === "mouth" ? -0.8 : side * (up > 0.5 ? 0.9 : 0.2) };
    if (tool === "mouth" || !busy) {
      if (tool === "mouth" && up < 0.12 && busy) return;
      pup(g, { ...base, eyes: tool === "mouth" && throwing ? "gasp" : "open", helmet: false });
      return;
    }
    const reach: P = [x + side * lerp(7, 21, up), lerp(-9, -46, up)];
    const tilt = side * (throwing ? 1.5 : 0.1 * up);
    const hands: Reach[] = [-1, 1].map((k) => ({ to: { x: reach[0] + k * 3, y: reach[1] + 5 }, side, root: { x: k * 4, y: 12 }, bend: { x: x + side * 14 + k * 2, y: y + 10 }, tip: 1.5 }));
    pup(g, { ...base, eyes: up > 0.2 && up < 0.95 ? "teeth" : "open", reaches: hands });
    if (tool === "bucket") bucket(g, reach[0], reach[1], 0.85, tilt, !throwing && p > 0.4);
    else bowl(g, reach[0], reach[1], 9.5, tilt, !throwing && p > 0.4);
  });
}

/** The gull on the dome, on the lid once that is open, and on its way in. In the scale of the saucer. */
function gullOnBoard(g: G, t: number, inside: boolean) {
  const { open, shut, sneak, pops } = UP;
  const size = 0.82, top: P = [DOME.x + 1, DOME.y - DOME.r - 9 * size], perch: P = [edgeOf(1)[0], edgeOf(1)[1] - 9 * size];
  if (t < open + 0.12) {
    const s = t - pops[TINY]! - 0.05, jump = s > 0 && s < 0.4 ? sin((s / 0.4) * PI) * 9 : 0;
    const sees = t > pops[0]!, look = sees && !(t > 4 && t < 4.5) ? -1 : 1;
    at(g, top[0], top[1] - jump, size, 0, () => (jump ? gullFlying(g, t, look) : gull(g, 0, 0, look)));
  } else if (t < open + 1.15) {
    // Shooed off, and back on the first thing that looks like a perch
    const k = ease(seg(t, open + 0.12, open + 1.15));
    at(g, lerp(top[0], perch[0], k), lerp(top[1], perch[1], k) - sin(k * PI) * 44, size, 0, () => gullFlying(g, t, 1));
  } else if (t < sneak) {
    // It follows the water, and looks both ways before it moves
    const s = t - UP.bail, look = t > UP.done ? (sin((t - UP.done) * 7) > 0 ? 1 : -1) : sin(s * 2.7) > -0.5 ? -1 : 1;
    at(g, perch[0], perch[1], size, 0, () => gull(g, 0, 0, look));
  } else if (t < shut + 0.3) {
    const k = seg(t, sneak, shut + 0.2), late = k > 0.5;
    if (late !== inside) return;
    const x = lerp(perch[0], 4, ease(k)), y = lerp(perch[1], -2, k * k) - sin(k * PI) * 12;
    at(g, x, y, size * lerp(1, 0.85, k), -0.1, () => (k < 0.7 ? gullFlying(g, t, -1) : gull(g, 0, 0, -1)));
  }
}

// ---- Inside ----

interface Inside {
  /** How the ship leans, and how hard it shakes. */
  turn?: number;
  shake?: number;
  /** Whether the lights on the desk are on, and the switch is up. */
  power: boolean;
  flipped: boolean;
  crew: ReadonlyArray<Partial<Pose> & { hands: ReadonlyArray<P | null>; up?: number }>;
  /** Drawn behind the pups, in front of their chairs. */
  behind?: () => void;
  /** Drawn over the pups and the desk. */
  over?: () => void;
  /** What is in the middle of the picture, and how near that is. */
  look?: { x: number; y: number; zoom: number };
  /** Whatever is outside. */
  view: () => void;
}
const DESK = 876, BASE = 846;

/** The three of them from the front through the dome, in the same places and with the same controls as always. */
function inside(g: G, t: number, { turn = 0, shake = 0, power, flipped, crew, behind, over, view, look = { x: 300, y: 760, zoom: 0.98 } }: Inside) {
  closeUp(look.zoom * 3);
  g.save().translateCanvas(300, 560).scaleCanvas(look.zoom, look.zoom).translateCanvas(-look.x, -look.y);
  view();
  const [jx, jy] = [sin(t * 67) * 3 * shake, cos(t * 59) * 4 * shake];
  g.translateCanvas(300 + jx, 1100 + jy).rotateCanvas(turn).translateCanvas(-300, -1100);
  domeAir(g, BASE, 900, 0.34);
  for (const x of SEATS) chair(g, x, x === 300 ? 612 : 670, 280);
  behind?.();
  const poses = crew.map(({ hands, ...one }, i) => {
    const x = SEATS[i]!, size = 4.1, feet = (i === 1 ? 764 : 792) + STAND * size + (one.feet ?? 0);
    const c = headOf({ x, feet, size, lean: one.lean });
    const held = hands.flatMap((hand) => (hand ? [{ to: { x: hand[0], y: hand[1] }, side: hand[0] < x ? -1 : 1, root: { x: hand[0] < x ? -5 : 5, y: 15 }, bend: { x: hand[0] + (hand[0] < x ? -20 : 20), y: c.y + (i === 1 ? 84 : 70) }, tip: 1.7 }] : []));
    return { c, held, pose: { ...one, x, feet, size, tone: i, t } };
  });
  for (const { pose, held } of poses) pup(g, { ...pose, away: [held.filter((h) => h.side < 0).length, held.filter((h) => h.side > 0).length] });
  controls(g, power ? t : 0, DESK, { flipped, dead: !power });
  for (const { c, held } of poses) for (const hand of held) drawReach(g, { middle: c, size: 4.1 }, hand);
  over?.();
  domeGlass(g, BASE, 912);
  g.fillStyle(0x6a7099).fillEllipse(300, 1392, 2300, 1000).fillStyle(0xa9b0cf).fillEllipse(300, 1404, 2290, 1000).fillStyle(0xd6dcf2, 0.75).fillEllipse(270, 932, 640, 26);
  for (const x of [-20, 620]) line(g, 5, 0x6a7099, [[300 + (x - 300) * 0.62, 910], [x - (300 - x) * 0.1, 1300]], 0.8);
  g.restore();
  closeUp(1);
}
/** Where their hands usually are: a lever, the switch and the wheel, and the other lever. */
const LEFT: P = [300 - LEVER, DESK - 33], RIGHT: P = [300 + LEVER, DESK - 33], WHEEL: P = [338, DESK - 40], REST: P = [262, DESK - 40], TOGGLE: P = [300 - SWITCH, DESK - 26];
const reachFor = (k: number): P => [lerp(REST[0], TOGGLE[0], k), lerp(REST[1], TOGGLE[1], k)];

const atSea = (g: G, t: number) => () => {
  const sea = 770 + sin(t * 1.5) * 10;
  outside(g, t, sea);
  waves(g, t, sea, 0x3fb2c4, 5, sea + 60);
  for (let i = 0; i < 30; i++) g.fillStyle(mix(0x3fb2c4, 0x146a96, i / 29)).fillRect(-60, sea + 12 + i * 18, W + 120, 19);
};
/** Water still runs off the glass. */
function drops(g: G, t: number, n: number) {
  for (let i = 0; i < n; i++) {
    const p = (t * 0.5 + rand(i)) % 1, x = 90 + rand(i * 3) * 420, top = BASE - sqrt(max(0, 284 ** 2 - (x - 300) ** 2));
    g.fillStyle(0xd8f8f6, 0.8).fillEllipse(x, top + p * p * 260, 4, 9);
  }
}

/** The gull between two of the chairs, `up` out of its hiding place. */
function stowaway(g: G, t: number, up: number, how: Parameters<typeof gullUpClose>[2] = {}) {
  if (up > 0.01) at(g, 222, lerp(860, 662, up), 1, 0, () => gullUpClose(g, t, how));
}

function crank(g: G, t: number) {
  const { flip, dead, again, squirt, dry, peek, hide } = CRANK;
  const tries = [[flip, dead], [again, squirt + 0.15]] as const;
  const going = tries.some(([a, b]) => t > a + 0.2 && t < b);
  const reach = max(loud(t, flip - 0.35, flip + 0.4, 0.3), loud(t, again - 0.35, again + 0.4, 0.3));
  const wet = t > squirt && t < dry + 0.25;
  // They look at each other, and just miss it
  const glance = t > peek + 0.7 ? ease(seg(t, peek + 0.7, peek + 1)) : 0;
  const sad: Face = t > dead && t < again ? "drip" : "open";
  inside(g, t, {
    turn: sin(t * 1.15) * 0.022, shake: going ? 0.7 + 0.5 * sin(t * 9) : 0,
    // Now and then a light comes on, and goes out again
    power: going && sin(t * 23) > -0.2, flipped: tries.some(([a, b]) => t > a && t < b + 0.1),
    crew: [
      { hands: [LEFT], eyes: going ? "teeth" : t > squirt ? "gasp" : sad, facing: t > squirt ? 0.9 : t > dead && t < again ? 0.7 : 0 },
      { hands: [reachFor(ease(reach)), WHEEL], eyes: wet ? "brace" : t > dry ? "drip" : t > dead && t < again ? "teeth" : "open", dry: wet, facing: t > dry ? lerp(0, -0.9, glance) : 0, lean: wet ? sin(t * 40) * 0.02 : 0, tip: wet ? -0.08 : 0 },
      { hands: [RIGHT], body: "skirt", eyes: going ? "teeth" : t > squirt ? "drip" : sad, facing: t > squirt ? -0.9 : t > dead && t < again ? -0.7 : 0 },
    ],
    view: atSea(g, t),
    behind: () => stowaway(g, t, 0.42 * loud(t, peek, hide, 0.35), { look: t < peek + 0.55 ? 1 : -1 }),
    over: () => {
      drops(g, t, 6);
      // What was left in the pipes comes out at the wheel
      const jet = loud(t, squirt, dry, 0.1);
      if (jet) {
        line(g, 26 * jet, 0x7fdbe4, [[300, DESK - 34], [298, lerp(DESK - 34, 780, jet)]], 0.85);
        line(g, 10 * jet, 0xffffff, [[296, DESK - 34], [294, lerp(DESK - 34, 780, jet)]], 0.8);
        for (let i = 0; i < 30; i++) {
          const p = (rand(i) + t * 2.4) % 1, a = -PI * (0.03 + 0.94 * rand(i * 3));
          g.fillStyle(i % 3 ? 0x8fdfe8 : 0xffffff, 0.9 * (1 - p)).fillCircle(299 + cos(a) * p * 150, 778 + sin(a) * p * 110 + p * p * 90, 4 + rand(i * 5) * 7);
        }
      }
      // It drips off its chin after that
      if (t > dry) for (let i = 0; i < 4; i++) { const p = (t * 1.3 + i * 0.27) % 1; g.fillStyle(0x8fdfe8, 0.9 * (1 - p)).fillEllipse(270 + i * 20, 800 + p * p * 60, 6, 10); }
    },
  });
}

function thump(g: G, t: number) {
  const { hit } = THUMP, on = t > hit + 0.06;
  // One tentacle goes up high, and comes down on the desk
  const raise = ease(seg(t, 0.25, hit - 0.15)), slam = seg(t, hit - 0.1, hit) ** 2;
  const fist: P = [lerp(LEFT[0], 178, raise), lerp(lerp(DESK - 33, 690, raise), DESK + 4, slam)];
  const cheer = loud(t, hit + 0.5, 3.4, 0.25);
  inside(g, t, {
    turn: sin(t * 1.15 + 2) * 0.022 * (1 - seg(t, hit, hit + 1)), shake: (t > hit && t < hit + 0.25 ? 2.4 : 0) + (on ? 0.35 : 0), power: on, flipped: on,
    crew: [
      { hands: [t < hit + 0.45 ? fist : LEFT], eyes: t < hit + 0.15 ? "teeth" : "open", dry: true, facing: t < hit ? 0.4 : 0.6 * (1 - cheer), lean: 0.05 * slam * (1 - seg(t, hit, hit + 0.4)) },
      { hands: [cheer ? null : REST, WHEEL], eyes: t > hit && t < hit + 0.45 ? "gasp" : t < hit ? "drip" : "open", facing: t < hit + 0.4 ? -0.8 : 0, ...(cheer && { arms: "hail" as const, side: -1 }) },
      { hands: [RIGHT], body: "skirt", eyes: t > hit && t < hit + 0.45 ? "gasp" : t < hit ? "drip" : "open", facing: t < hit + 0.4 ? -0.9 : 0 },
    ],
    view: atSea(g, t + 9),
    over: () => {
      drops(g, t, 4);
      const k = seg(t, hit, hit + 0.35);
      if (k > 0 && k < 1) for (let i = 0; i < 7; i++) { const a = -PI * (0.08 + i * 0.14), r = 26 + k * 34; line(g, 6 * (1 - k), 0xffe9a8, [[178 + cos(a) * r, DESK + sin(a) * r], [178 + cos(a) * (r + 24), DESK + sin(a) * (r + 24)]]); }
    },
  });
}

function cry(g: G, t: number) {
  const { rise, up, out, end } = CRY;
  const howl = loud(t, out, end, 0.1), scared = t > out + 0.06, s = t - out - 0.06;
  // A leap out of their seats, and a long way down again
  const leap = scared ? sin(min(PI, s * 5)) * 24 + 5 * howl * abs(sin(t * 31)) : 0;
  const stiff = scared ? 1 : 0;
  const near = ease(seg(t, out - 0.55, out + 0.1)) * (1 - 0.6 * ease(seg(t, end + 0.3, end + 1)));
  const eyes = (calm: Face, after: Face): Face => (!scared ? calm : t < end + 0.5 ? "gasp" : after);
  const hands = (rest: P, high: P): P => [lerp(rest[0], high[0], stiff * (1 - ease(seg(t, end + 0.5, end + 1)))), lerp(rest[1], high[1], stiff * (1 - ease(seg(t, end + 0.5, end + 1))))];
  const horizon = 800 + t * 34;
  inside(g, t, {
    turn: scared ? sin(s * 9) * 0.07 * exp(-0.9 * s) : sin(t * 1.4) * 0.012, shake: 0.12 + howl * 0.8, power: true, flipped: true,
    look: { x: lerp(300, 262, near), y: lerp(760, 716, near), zoom: lerp(0.98, 1.42, near) },
    crew: [
      { hands: [hands(LEFT, [66, 700])], feet: -leap, eyes: eyes("open", "drip"), facing: scared && t > end ? 0.9 : 0, tip: scared ? -0.12 * howl : 0 },
      { hands: [hands(REST, [226, 806]), hands(WHEEL, [384, 716])], feet: -leap * 1.1, eyes: eyes("open", "teeth"), facing: t > end ? -0.9 : 0, lean: scared ? 0.1 * howl : 0 },
      { hands: [hands(RIGHT, [534, 700])], body: "skirt", feet: -leap * 0.9, eyes: eyes("open", "drip"), facing: scared && t > end ? -0.9 : 0, tip: scared ? 0.12 * howl : 0 },
    ],
    view: () => {
      outside(g, t, horizon);
      waves(g, t, horizon, 0x3fb2c4, 1.5, horizon + 40);
      g.fillStyle(0x2f9cb8).fillRect(-60, horizon + 8, W + 120, 900);
      for (let i = 0; i < 9; i++) cloud(g, rand(i * 3) * 700 - 50, ((rand(i * 7) * 1500 + t * 190) % 1500) - 200, 0.7 + rand(i) * 0.5, i);
    },
    behind: () => {
      if (howl) for (let i = 0; i < 15; i++) {
        const a = -PI * 1.12 + (i / 14) * PI * 1.24, r = 92 + 12 * sin(t * 38 + i * 2);
        line(g, 7, i % 2 ? 0xffffff : 0xffe27a, [[236 + cos(a) * r, 640 + sin(a) * r], [236 + cos(a) * (r + 34 + (i % 3) * 16), 640 + sin(a) * (r + 34 + (i % 3) * 16)]], 0.95 * howl);
      }
      stowaway(g, t, ease(seg(t, rise, up)) + 0.26 * howl, { look: 1, breath: ease(seg(t, out - 0.45, out - 0.05)) * (1 - howl), cry: howl, blink: t > end + 0.6 && t < end + 0.75 });
    },
  });
}

// ---- Off the water, and home ----

/** Water that is pushed away under the saucer, in rings that run outwards. */
function rings(g: G, t: number, x: number, sea: number, strength: number) {
  if (strength <= 0) return;
  for (let i = 0; i < 4; i++) {
    const k = (t * 0.9 + i / 4) % 1;
    g.lineStyle(5 * (1 - k) + 1, 0xe6fbff, 0.8 * strength * (1 - k)).strokeEllipse(x, sea + 22, 120 + k * 420, 16 + k * 52);
  }
  for (let i = 0; i < 40; i++) {
    const k = (t * (0.9 + rand(i) * 0.6) + rand(i * 3)) % 1, s = i % 2 ? 1 : -1;
    g.fillStyle(0xffffff, 0.75 * strength * (1 - k)).fillCircle(x + s * (50 + k * (90 + rand(i * 5) * 130)), sea + 16 - sin(k * PI) * (24 + rand(i * 7) * 54) * strength, 2 + rand(i * 9) * 5);
  }
}

function sputter(g: G, t: number) {
  const { up, plop } = SPUTTER;
  const k = seg(t, up, plop - 0.3), fall = seg(t, plop - 0.3, plop) ** 2;
  const s = t - plop, high = 78 * ease(k) * (1 - fall), cough = t > up && t < plop - 0.25;
  const y = SEA - 14 - high + (s > 0 ? 24 * sin(s * 7) * exp(-3 * s) : 0) + (s < 0 && t < up ? sin(t * 1.5) * 3 : 0);
  const turn = (cough ? sin(t * 29) * 0.05 + sin(t * 7) * 0.08 : 0) + (s > 0 ? 0.16 * sin(s * 6) * exp(-2.4 * s) : -0.12 * fall);
  g.save().translateCanvas(W / 2, H / 2).scaleCanvas(1.25, 1.25).translateCanvas(-W / 2, -SEA + 30);
  outside(g, t, SEA);
  front(g, t, SEA, 30);
  below(g, SEA + 6, 900);
  if (cough) stream(g, t, 300, SEA + 90, 16, 90, 120, 9);
  // It coughs out what it can
  for (let i = 0; i < 9; i++) {
    const p = (t - up - i * 0.13) / 0.8;
    if (p > 0 && p < 1) g.fillStyle(0x5a5470, 0.6 * (1 - p)).fillCircle(300 + (i % 2 ? 1 : -1) * (70 + p * 70) + sin(i * 5) * 12, SEA - high * 0.7 - 6 - p * 46, 9 + p * 20);
  }
  at(g, 300, y, 1.7, turn, () => {
    saucer(g, cough ? t * 6 : 0, { faces: s > 0 ? ["gasp", "drip", "gasp"] : cough ? ["teeth", "gasp", "teeth"] : ["open", "open", "open"], dry: true, still: false });
  });
  for (let i = 0; high > 12 && i < 9; i++) { const p = (t * 1.7 + rand(i)) % 1; g.fillStyle(0xbdeff2, 0.9).fillEllipse(300 + (i / 8 - 0.5) * 220, y + 26 + p * p * max(10, high), 5, 11); }
  spray(g, s / 0.9, 300, SEA + 6, 230, 150, 40);
  over(g, t, SEA + 7, 900);
  g.restore();
}

/** The gull at the window along with the others, small. In the scale of the saucer. */
const passenger = (g: G) => at(g, -5, -20, 0.52, 0, () => gull(g, 0, 0, -1));

function lift(g: G, t: number) {
  const { off } = LIFTED;
  const s = max(0, t - off), high = 62 * s * s + 40 * s, strain = seg(t, 0, off);
  // The view stays behind at first, and then goes up along with it
  const cam = max(0, high - 120) * 0.82;
  const y = SEA - 14 - high, wet = 1 - seg(t, off + 1.4, off + 2.8);
  const turn = 0.05 * sin(t * 2.6) * seg(s, 0, 0.5);
  g.save().translateCanvas(W / 2, H / 2 + 60 + cam * 1.12).scaleCanvas(1.12, 1.12).translateCanvas(-W / 2, -SEA);
  outside(g, t, SEA);
  front(g, t, SEA, 30);
  below(g, SEA + 6, 900);
  rings(g, t, 300, SEA, (0.35 + 0.65 * strain) * (1 - seg(high, 150, 420)));
  // Water runs off it all the way up
  if (wet > 0) for (let i = 0; i < 34; i++) {
    const p = (t * 1.5 + rand(i)) % 1, x = 300 + (rand(i * 3) - 0.5) * 270;
    g.fillStyle(i % 3 ? 0x8fdfe8 : 0xffffff, 0.9 * wet).fillEllipse(x, min(SEA + 10, y + 18 + p * p * 260), 4 + rand(i) * 3, 15);
  }
  at(g, 300 + sin(t * 61) * 1.6 * (1 - seg(s, 0.3, 1)), y, 1.55, turn, () => saucer(g, t * 2, { faces: s > 0 ? ["open", "open", "open"] : ["teeth", "teeth", "teeth"], dry: true }));
  spray(g, (t - off) / 0.9, 300, SEA + 8, 240, 130, 40);
  over(g, t, SEA + 7, 900);
  g.restore();
}

function away(g: G, t: number) {
  const { calm, gone } = AWAY;
  const sea = 830;
  outside(g, t, sea);
  for (let i = 0; i < 30; i++) g.fillStyle(mix(0x4ab4c6, 0x17709c, i / 29)).fillRect(-60, sea - 2 + i * 10, W + 120, 11);
  for (let i = 0; i < 26; i++) { const y = sea + 6 + rand(i) ** 1.4 * 250, w = 14 + (y - sea) * 0.2; g.fillStyle(0xd8f8f6, 0.35 + 0.25 * sin(t * 2 + i)).fillEllipse(rand(i * 3) * W, y, w, 2.4); }
  // All over the place at first, with six on board. Then off into the distance
  const wild = 1 - ease(seg(t, calm - 0.9, calm)), go = ease(seg(t, calm, gone)), far = go ** 0.7;
  const x = lerp(300 + sin(t * 8.5) * 105 * wild, 470, go), y = lerp(470 + sin(t * 13 + 1) * 62 * wild, 330, far) - sin(go * PI) * 40;
  const size = lerp(1.5, 0.02, far), turn = cos(t * 8.5) * 0.42 * wild + 0.2 * go;
  if (t < gone) at(g, x, y, size, turn, () => {
    saucer(g, t * 2, { faces: wild > 0.4 ? ["gasp", "gasp", null] : ["open", "drip", null], look: wild > 0.4 ? 0 : go < 0.1 ? 1 : 0 });
    passenger(g);
  });
  const ping = seg(t, gone - 0.05, gone + 0.35);
  if (ping > 0 && ping < 1) for (let i = 0; i < 4; i++) line(g, 3, 0xffffff, [[470, 330], [470 + cos((i * PI) / 2) * 26 * sin(ping * PI), 330 + sin((i * PI) / 2) * 26 * sin(ping * PI)]]);
  waves(g, t, 1040, 0x146a96, 4);
}

/** The colours at the top and the bottom of a picture, for whatever of the page is around it. */
export function edgesAt(id: SurfaceBeat, t: number): [number, number] {
  const sea = 0x2f9fb9, high = 0x7fbfdf, day = 0x9ad3e7;
  if (id === "surface") return [t < 0.95 ? 0x40b4c3 : mix(mix(0xf6edc6, day, ease(seg(t, 1.2, 2.5))), 0xb1ddea, ease(seg(t, UP.bail - 1.3, UP.bail + 0.3))), sea];
  if (id === "lift") return [mix(day, high, seg(t, 1.5, 4)), sea];
  if (id === "away") return [high, 0x146a96];
  return [day, id === "sputter" ? sea : 0xa9b0cf];
}

export const SURFACE_SHOTS: Record<SurfaceBeat, (g: G, t: number) => void> = { surface, crank, sputter, thump, lift, cry, away };
