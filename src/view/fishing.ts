import type { Vec } from "../core/types.ts";
import { type Face, drawFace } from "./diver.ts";
import { type Figure, HEAD, type Reach, drawFigure, drawReach, tall } from "./figure.ts";
import { WOOD, emptyClearing } from "./jungleShots.ts";
import { type G, type P, at, clamp, ease, lerp, line, poly, rand, seg } from "./sea.ts";

// The clearing where the saucer sank in Goo Jungle, as it is in the opening. One of the crew fishes in it with a small
// hook on a stick and pulls it out with nothing on it, one pokes about in the mud, and one is building a ladder. All of it goes by the clock, over and over.

const { sin, cos, PI, abs, min } = Math;

/** How the clearing is looked at: closer than in the opening, with the quicksand on the left where the list of levels leaves room. */
const VIEW = { x: 142, y: 925, zoom: 1.36 };
const PATCH = { x: 300, y: 690, size: 1.1 };
/** The one who fishes: where it stands, and its size. */
const PUP = { x: 279, y: 984, size: 1.08 };
const ROD = 84;
/** Where the hook goes in, and where it is by the time it comes out. */
const IN = { x: 124, y: 926 }, OUT = { x: 166, y: 931 };

const VINE = 0x5fa83c, VINE_DARK = 0x2c6a2c, STICK = 0x9a6a3e, STICK_DARK = 0x573719;

/** When everything happens, in seconds since the stick went back. */
const AT = { whip: 0.85, loose: 1, splash: 1.95, sunk: 2.4, haul: 7, out: 9.2, still: 10.2, sad: 10.6, over: 13, again: 13.8 };
/** The world's card shows this moment, and the page starts at it. */
const FIRST = 3.4;

/** How the stick is held, turned from pointing right. */
const HOLDS: ReadonlyArray<readonly [when: number, angle: number]> = [[0, -2.4], [0.8, -0.95], [AT.loose + 0.12, -2.9], [AT.sunk, -2.62], [AT.haul, -2.62], [7.4, -2.25], [7.9, -2.5], [8.4, -2.1], [8.8, -2.35], [AT.out, -1.95], [AT.still, -2.4], [AT.again, -2.4]];
function angleAt(t: number) {
  const i = HOLDS.findIndex(([when]) => when > t);
  if (i < 1) return HOLDS[0]![1];
  const [[a, from], [b, to]] = [HOLDS[i - 1]!, HOLDS[i]!];
  return lerp(from, to, ease(seg(t, a, b)));
}

/** How the pup stands, and where its hands and the end of the stick are. */
function pose(t: number, s: number) {
  const { x, y, size } = PUP, angle = angleAt(t);
  const sad = ease(seg(t, AT.sad, AT.sad + 0.5)) * (1 - ease(seg(t, AT.over, AT.over + 0.5)));
  const fishing = t > AT.haul && t < AT.still ? 1.2 : 0.55;
  const lean = (angle + 2.5) * 0.22 * fishing + 0.02 - 0.08 * sad + sin(s * 1.3) * 0.012;
  const stand = tall(size) * (1 - 0.08 * sad);
  const middle = { x: x + sin(lean) * stand, y: y - cos(lean) * stand };
  const hand = { x: middle.x - 20 * size + (angle + 2.4) * 7, y: middle.y + 15 * size - 5 * clamp(angle + 2.2) };
  return { angle, lean, sad, middle, hand, tip: { x: hand.x + cos(angle) * ROD, y: hand.y + sin(angle) * ROD } };
}

/** A stick from its thick end to its thin one. */
function drawStick(g: G, [ax, ay]: P, [bx, by]: P, thick: number, thin: number) {
  for (const [color, more] of [[STICK_DARK, 2], [STICK, 0]] as const) for (let i = 0; i <= 12; i++) {
    const at = (k: number): P => [lerp(ax, bx, k), lerp(ay, by, k)], w = lerp(thick, thin, i / 12) + more;
    if (i < 12) g.lineStyle(w, color).lineBetween(...at(i / 12), ...at((i + 1) / 12));
    g.fillStyle(color).fillCircle(...at(i / 12), w / 2);
  }
}

/** A small hook, hung up at 0,0: a bent twig with a thorn for a point. */
export function drawHook(g: G) {
  const bend: P[] = [[0, 2], [0.4, 8], [0, 14], ...Array.from({ length: 9 }, (_, i): P => { const a = (i / 8) * PI; return [-5.5 + cos(a) * 5.5, 14 + sin(a) * 6]; })];
  line(g, 5, STICK_DARK, bend);
  for (const [x, y] of bend) g.fillStyle(STICK_DARK).fillCircle(x, y, 2.5);
  line(g, 2.8, STICK, bend);
  poly(g, STICK_DARK, [[-14, 15], [-10.6, 4.5], [-8, 15]]);
  poly(g, 0xf0e2b6, [[-12.8, 14.4], [-10.7, 7], [-9.2, 14.4]]);
  g.lineStyle(3, VINE_DARK).lineBetween(-2.6, 4, 2.8, 3.2).lineBetween(-2.6, 7, 2.8, 6.2);
}

/** Where the hook is, and how it is turned: at 0 its point is down. */
function hookAt(t: number, s: number, tip: Vec): Vec & { turn: number } {
  const swing = sin(s * 2.6) * 0.07, long = 30;
  const hung = (more = 0) => ({ x: tip.x + sin(swing + more) * long, y: tip.y + cos(swing + more) * long, turn: -swing - more });
  // It trails behind the end of the stick on the way back
  if (t < AT.loose) return hung(-0.9 * ease(seg(t, 0.1, 0.5)) + 2.2 * ease(seg(t, 0.55, AT.loose)));
  if (t < AT.splash) {
    const from = hung(1.3), k = seg(t, AT.loose, AT.splash);
    return { x: lerp(from.x, IN.x, k), y: lerp(from.y, IN.y - 12, k) - 4 * 95 * k * (1 - k), turn: lerp(-1.3, 0, k) };
  }
  if (t < AT.out) {
    const tugs = 0.5 * ease(seg(t, AT.haul, 7.4)) + 0.5 * ease(seg(t, 7.9, 8.4));
    return { x: lerp(IN.x, OUT.x, tugs), y: lerp(IN.y, OUT.y, tugs) + lerp(-12, 12, seg(t, AT.splash, AT.sunk)) - 26 * seg(t, AT.out - 0.12, AT.out), turn: 0 };
  }
  // Up out of the sand, and it swings under the stick until it hangs still
  const k = ease(seg(t, AT.out, AT.out + 0.4)), u = t - AT.out, end = hung(-0.7 * cos(u * 5) * Math.exp(-u * 1.4));
  return { x: lerp(OUT.x, end.x, k), y: lerp(OUT.y - 14, end.y, k), turn: end.turn * k };
}

/** Sand thrown up at some place, `u` seconds ago. */
function splash(g: G, { x, y }: Vec, u: number) {
  if (u < 0 || u > 0.7) return;
  const k = u / 0.7;
  for (let i = 0; i < 8; i++) {
    const way = (i / 7 - 0.5) * 2;
    g.fillStyle(i % 3 ? WOOD.wet : WOOD.light, 1 - k ** 3).fillCircle(x + way * 20 * k, y - (22 + rand(i) * 18) * 4 * k * (1 - k) * (1 - abs(way) * 0.4), (1.6 + rand(i * 3) * 1.8) * (1 - k * 0.4));
  }
}

const ring = (g: G, { x, y }: Vec, k: number, r: number, alpha = 1) => k > 0 && k < 1 && void g.lineStyle(1.8, WOOD.wet, alpha * (1 - k)).strokeEllipse(x, y, r * (0.3 + k), r * (0.3 + k) * 0.24);

function drawAngler(g: G, t: number, s: number) {
  const { x, y, size } = PUP;
  const { angle, lean, sad, middle, hand, tip } = pose(t, s);
  const hook = hookAt(t, s, tip);
  const inSand = t >= AT.splash && t < AT.out;
  const mouth = { x: hook.x, y: lerp(IN.y, OUT.y, seg(hook.x, IN.x, OUT.x)) };

  if (!inSand || hook.y < mouth.y) at(g, hook.x, hook.y, 1, hook.turn, () => drawHook(g));
  if (inSand) {
    // What is under the sand is out of sight
    g.fillStyle(WOOD.sand).fillEllipse(mouth.x - 5, mouth.y + 11, 36, 22);
    for (let i = 0; i < 2; i++) ring(g, mouth, (s * 0.4 + i / 2) % 1, 44, 0.8);
  }
  splash(g, IN, t - AT.splash);
  splash(g, OUT, t - AT.out + 0.1);
  for (const [when, bx, by, r] of [[4.6, 176, 918, 5], [11.4, 26, 936, 6], [12, 142, 922, 4]] as const) {
    const u = (t - when) / 0.8;
    if (u > 0 && u < 1) g.fillStyle(WOOD.light).fillEllipse(bx, by - r * 0.4 * u, r * 2 * ease(u * 1.4), r * 1.7 * ease(u * 1.4)).fillStyle(0xffffff, 0.5).fillCircle(bx - r * 0.35, by - r * 0.8 * u, r * 0.2);
    ring(g, { x: bx, y: by }, u - 1, r * 5);
  }
  // Nothing comes up but sand
  if (t > AT.out && t < AT.still + 0.6) for (let i = 0; i < 4; i++) {
    const k = (s * 1.6 + i / 4) % 1;
    g.fillStyle(WOOD.wet, 1 - k).fillCircle(hook.x - 5 + rand(i) * 5, hook.y + 18 + k * 26, 1.7);
  }

  // The vine from the end of the stick to the hook
  const eye = inSand ? { x: hook.x, y: min(hook.y, mouth.y) } : hook;
  const sag = t < AT.loose ? 0 : t < AT.splash ? 14 * seg(t, AT.loose, AT.splash) : t < AT.haul ? lerp(14, 9 + sin(s * 1.1) * 1.5, seg(t, AT.splash, AT.sunk)) : t < AT.out ? 2 : 0;
  const cord = Array.from({ length: 17 }, (_, i): P => { const k = i / 16; return [lerp(tip.x, eye.x, k), lerp(tip.y, eye.y, k) + sag * 4 * k * (1 - k)]; });
  line(g, 3, VINE_DARK, cord);
  line(g, 1.6, VINE, cord);

  g.fillStyle(0x1f3a1c, 0.35).fillEllipse(x, y, 34 * size, 8 * size);
  const reaches: Reach[] = [0, 1].map((n) => ({
    to: { x: hand.x - cos(angle) * n * 9, y: hand.y - sin(angle) * n * 9 }, side: -1, root: { x: -5 + n * 5, y: 12 }, bend: { x: middle.x - 12 + n * 4, y: hand.y + 9 }, tip: 1.6,
  }));
  // The stick, thinner towards its end. It is in front of the pup, but goes back over its shoulder
  const behind = angle > -1.5;
  const on = (k: number): P => [lerp(hand.x, tip.x, k), lerp(hand.y, tip.y, k)];
  const stick = () => {
    drawStick(g, on(-0.2), on(1), 5, 2.4);
    g.fillStyle(VINE_DARK).fillCircle(...on(0.97), 3.2).fillStyle(VINE).fillCircle(...on(0.97), 1.9);
  };
  if (behind) stick();
  const figure: Figure = { middle, size, feet: { x, y }, turn: lean * 0.8, away: [2, 0] };
  drawFigure(g, figure);
  // While nothing happens it looks at us for a moment
  const bored = seg(t, 5, 5.2) * (1 - seg(t, 6.2, 6.4));
  const eyes: Face = t > AT.haul && t < AT.out && angle > -2.4 ? "teeth" : "open";
  at(g, middle.x, middle.y, size * HEAD, lean * 0.8 - 0.14 * sad, () => drawFace(g, eyes, -0.9 * (1 - bored), s, false, true));

  if (!behind) stick();
  for (const r of reaches) drawReach(g, figure, r);
}

/** Someone at work: its body and face, and then its tentacles in front of what they hold. Whatever it holds is drawn in between. */
function drawWorker(g: G, s: number, { x, y, size, lean = 0, facing, eyes = "open", reaches }: { x: number; y: number; size: number; lean?: number; facing: number; eyes?: Face; reaches: ReadonlyArray<Pick<Reach, "to" | "side">> }, holding: () => void) {
  const stand = tall(size), middle = { x: x + sin(lean) * stand, y: y - cos(lean) * stand };
  const left = reaches.filter((r) => r.side < 0).length;
  const figure: Figure = { middle, size, feet: { x, y }, turn: lean * 0.8, away: [left, reaches.length - left] };
  drawFigure(g, figure);
  at(g, middle.x, middle.y, size * HEAD, lean * 0.8, () => drawFace(g, eyes, facing, s, false, true));
  holding();
  for (const { to, side } of reaches) {
    // Round the side of the head if it goes up, so that it stays clear of the face
    const over = to.y < middle.y - 14 * size && abs(to.x - middle.x) < 45 * size;
    const bend = over ? [{ x: middle.x + side * 31 * size, y: middle.y + 12 * size }, { x: middle.x + side * 27 * size, y: lerp(middle.y, to.y, 0.6) }] as const : { x: middle.x + side * 19 * size, y: (middle.y + 14 * size + to.y) / 2 + 4 * size };
    drawReach(g, figure, { to, side, root: { x: side * 5, y: 12 }, bend, tip: 1.6 });
  }
}

/** The one who pokes about in the mud from the far side, and the place where its stick goes in. */
const POKER = { x: 25, y: 889, size: 0.95 }, HOLE = { x: 90, y: 929 };

function drawPoker(g: G, s: number) {
  // Down with a push, a good stir, and up again
  const t = s % 4.6;
  const deep = ease(seg(t, 0.3, 0.9)) * 0.55 + ease(seg(t, 1.1, 1.6)) * 0.45 - ease(seg(t, 3.2, 4.4));
  const stir = seg(t, 1.6, 1.8) * (1 - seg(t, 2.9, 3.2)) * sin((t - 1.6) * 7);
  const slant = 1.97 - 0.05 * deep + 0.07 * stir;
  const along = (far: number): P => [HOLE.x + cos(slant) * far, HOLE.y - sin(slant) * far];
  for (let i = 0; i < 2; i++) ring(g, HOLE, (s * 0.5 + i / 2) % 1, 34 + 8 * abs(stir), 0.5 + 0.5 * abs(stir));
  g.fillStyle(0x1f3a1c, 0.35).fillEllipse(POKER.x, POKER.y, 34 * POKER.size, 8 * POKER.size);
  const grip = 74 - 16 * deep;
  const reaches = [0, 13].map((up) => { const [x, y] = along(grip + up); return { to: { x, y }, side: 1 }; });
  drawWorker(g, s, { ...POKER, lean: 0.04 + 0.16 * deep + 0.03 * stir, facing: 0.9, eyes: deep > 0.6 && t < 1.7 ? "teeth" : "open", reaches }, () => drawStick(g, along(138 - 30 * deep), along(0), 4.6, 3.2));
  g.fillStyle(WOOD.wet).fillEllipse(HOLE.x, HOLE.y + 1, 11 + 3 * abs(stir), 4);
}

/** The ladder: the middle of its foot, how tall and wide it is, and how high its rungs are. The last one is being tied on. */
const LADDER = { x: 188, y: 868, tall: 132, half: 15, rungs: [15, 34, 53, 72, 91, 113] };
const STEP = LADDER.rungs[1]!, LAST = LADDER.rungs.at(-1)!;
/** Three turns of the vine round the end of the rung, and then a tug to make them tight. In seconds. */
const LASHING = { wind: 2.4, tug: 2.75, hold: 3.1, again: 3.6 };

function drawBuilder(g: G, s: number) {
  const { x, y, half, tall: high, rungs } = LADDER;
  // What it is built from
  g.fillStyle(0x1f3a1c, 0.3).fillEllipse(284, 872, 62, 9);
  for (const [dx, dy, turn] of [[0, 0, 0.05], [3, -5, -0.08], [-2, -10, 0.03]] as const) drawStick(g, [260 + dx, 870 + dy], [306 + dx, 870 + dy + turn * 46], 4.6, 4);
  g.fillStyle(0x1f3a1c, 0.35).fillEllipse(x, y + 1, 50, 8);

  for (const up of rungs) drawStick(g, [x - half - 4, y - up], [x + half + 4, y - up], 4, 4);
  for (const side of [-1, 1]) {
    drawStick(g, [x + side * half, y], [x + side * half, y - high], 5.4, 4.6);
    for (const up of rungs) for (const d of [-1, 1]) {
      const [px, py] = [x + side * half, y - up];
      g.lineStyle(3.4, VINE_DARK).lineBetween(px - 3.6, py + 3.4 * d, px + 3.6, py - 3.4 * d).lineStyle(1.8, VINE).lineBetween(px - 3.2, py + 3 * d, px + 3.2, py - 3 * d);
    }
  }

  // The builder winds a vine round the end of the last rung
  const t = s % LASHING.again, joint = { x: x + half, y: y - LAST };
  const tug = ease(seg(t, LASHING.wind, LASHING.tug)) * (1 - ease(seg(t, LASHING.hold, LASHING.again)));
  const turn = ease(t / LASHING.wind) * PI * 6;
  const hand = { x: joint.x + cos(turn) * 9 + tug * 9, y: joint.y + sin(turn) * 7 + tug * 7 };
  const vine = () => {
    // Its loose end hangs from the hand and swings after it
    const loose = Array.from({ length: 9 }, (_, i): P => { const k = i / 8; return [hand.x + k * (3 - cos(turn - 0.9) * 5) + sin(k * 5 + s) * 1.5, hand.y + k * 25]; });
    for (const [wide, color] of [[3.4, VINE_DARK], [1.8, VINE]] as const) line(g, wide, color, [[joint.x, joint.y], [hand.x, hand.y], ...loose]);
  };
  drawWorker(g, s, {
    x, y: y - STEP, size: 0.88, lean: 0.03 * sin(s * 1.7) - 0.09 * tug, facing: 0.35, eyes: tug > 0.5 ? "teeth" : "open",
    reaches: [{ to: { x: x - 5, y: y - LAST }, side: -1 }, { to: hand, side: 1 }],
  }, vine);
}

function drawPlace(g: G) {
  g.save().translateCanvas(VIEW.x, VIEW.y).scaleCanvas(VIEW.zoom, VIEW.zoom).translateCanvas(-PATCH.x, -PATCH.y);
  emptyClearing(g, 0, PATCH, 580);
  g.restore();
}

/** The clearing of the opening and the ones who are busy in it. The trees keep still, so that only the pups have to be drawn again and again. Behind a level there is no `ladder`, or it could be taken for one of the ladders in play. */
export function drawFishing(g: G, ladder = true): (live: G, time: number) => void {
  drawPlace(g);
  return (live, time) => {
    const s = time / 1000;
    if (ladder) drawBuilder(live, s + 3);
    drawPoker(live, s + 1.3);
    drawAngler(live, (s + FIRST) % AT.again, s);
  };
}

/** The same for the card of the world: all of it at one moment, in the left half. */
export function drawFishingCard(g: G) {
  g.save().scaleCanvas(0.66, 0.66).translateCanvas(56, -725);
  // It is not as wide as the card, so the far end is its mirror image. That is behind the words
  g.save().translateCanvas(1200, 0).scaleCanvas(-1, 1);
  drawPlace(g);
  g.restore();
  drawFishing(g)(g, 0);
  g.restore();
}
