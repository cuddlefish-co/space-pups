import Phaser from "phaser";
import type { OutfitId } from "../core/shop.ts";
import { HEAD, type Reach, drawFigure, drawReach, tall } from "./figure.ts";
import { type Eyes, coverEyes, drawHead, drawOutfit, drawSweat } from "./PupView.ts";
import { drawBajaMap, type Corners } from "./earth.ts";
import { STEEL } from "./saucer.ts";
import { mix } from "./tentacle.ts";
import { COLORS } from "./theme.ts";

type G = Phaser.GameObjects.Graphics;
type Points = Phaser.Math.Vector2[];
const V = (x: number, y: number) => new Phaser.Math.Vector2(x, y);
const smooth = (points: ReadonlyArray<readonly [number, number]>, steps: number) => new Phaser.Curves.Spline(points.map(([x, y]) => V(x, y))).getPoints(steps);

/** The upper edge of the hull, from the cone to the stern. The lower edge mirrors it. */
const EDGE = smooth([[-255, -124], [-160, -178], [-50, -219], [70, -238], [190, -234], [290, -214], [368, -188]], 160);
const TIP = -410;
/** Half the height of the ship at some point along it. */
function half(x: number): number {
  if (x <= EDGE[0]!.x) return (124 * (x - TIP)) / (EDGE[0]!.x - TIP);
  const i = EDGE.findIndex((p) => p.x >= x);
  if (i < 1) return i ? 188 : 124;
  const [a, b] = [EDGE[i - 1]!, EDGE[i]!];
  return -(a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x));
}
/** A strip along the ship between two heights: -1 is its upper edge and 1 its lower one. */
function strip(from: number, to: number, top: number, bottom: number): Points {
  const xs = Array.from({ length: 61 }, (_, i) => from + ((to - from) * i) / 60);
  return [...xs.map((x) => V(x, half(x) * top)), ...(to === 368 ? stern(top, bottom) : []), ...xs.reverse().map((x) => V(x, half(x) * bottom))];
}
/** The blunt back of the ship, between the same heights. It meets the hull at a corner. */
const stern = (from: number, to: number): Points => Array.from({ length: 41 }, (_, i) => {
  const [a, b] = [Math.asin(from), Math.asin(to)];
  const turn = a + ((b - a) * i) / 40;
  return V(368 + 34 * Math.cos(turn), 188 * Math.sin(turn));
});
/** A line round the ship, seen from the side, so it bulges towards the back. */
const ring = (x: number, v: number, bulge = 34) => {
  // A parabola runs straight up to the edge, where an ellipse would hook
  const at = x + bulge * (1 - v * v);
  return V(at, half(at) * v);
};
const hoop = (x: number, bulge = 34) => Array.from({ length: 61 }, (_, i) => ring(x, Math.sin((i / 30 - 1) * (Math.PI / 2)), bulge));

const SEAM = hoop(-255, 46);
/** The cockpit window is cut out of the upper edge, so its front is the front of the ship and space shows through it. Its top is level and its back upright. */
const WINDOW = { top: -160.5, bottom: -138, right: -104 };
const FIRST = EDGE.findIndex((p) => p.y <= WINDOW.bottom);
const AFTER = EDGE.findIndex((p) => p.y <= WINDOW.top);
const [LAST, NEXT] = [EDGE[AFTER - 1]!, EDGE[AFTER]!];
/** How far the edge goes back for every bit it goes up, at the top of the window. */
const LEAN = (NEXT.x - LAST.x) / (LAST.y - NEXT.y);
const CORNER = V(LAST.x + (LAST.y - WINDOW.top) * LEAN, WINDOW.top);
const SLOPE: Points = [V(EDGE[FIRST]!.x - 1.5, WINDOW.bottom), ...EDGE.slice(FIRST, AFTER), CORNER];
const BACK: Points = [V(WINDOW.right, WINDOW.top), V(WINDOW.right, WINDOW.bottom)];
const PANE: Points = [...SLOPE, ...BACK];
/** How wide its frame is. */
const FRAME = 3.2;
/** The middle of the frame, which stays inside the outline of the ship all along the front. */
const FRAMING: Points = (() => {
  const inner = SLOPE.map((p, i) => {
    const [a, b] = [SLOPE[Math.max(0, i - 1)]!, SLOPE[Math.min(SLOPE.length - 1, i + 1)]!];
    const long = Math.hypot(b.x - a.x, b.y - a.y);
    return V(p.x - ((b.y - a.y) / long) * (FRAME / 2), p.y + ((b.x - a.x) / long) * (FRAME / 2));
  }).filter((p) => p.y < WINDOW.bottom - 0.5);
  const [start, end] = [inner[0]!, inner.at(-1)!];
  return [V(start.x - (WINDOW.bottom - start.y) * 1.2, WINDOW.bottom), ...inner, V(end.x + (end.y - WINDOW.top) * LEAN, WINDOW.top), ...BACK];
})();
const TOP: Points = [...EDGE.slice(0, FIRST), SLOPE[0]!, BACK[1]!, BACK[0]!, CORNER, ...EDGE.slice(AFTER)];
const HULL: Points = [...TOP, ...stern(-1, 1), ...EDGE.map((p) => V(p.x, -p.y)).reverse(), ...SEAM.slice().reverse()];
const BELLY = strip(-255, 368, 0.42, 1);
const KEEL = strip(-255, 368, 0.76, 1);
/** Light along the top, thin at both ends. */
const SHINE: Points = Array.from({ length: 80 }, (_, i) => {
  const a = (i / 80) * Math.PI * 2;
  const x = 145 - Math.cos(a) * 165;
  return V(x, -half(x) * (0.77 + 0.09 * Math.sin(a)));
});
const HOOPS = [hoop(-70), hoop(28), hoop(196)];
/** The cone, whole and after it has met a car. */
const CONE: Points = [...SEAM, V(TIP + 5, 5), V(TIP, 0), V(TIP + 5, -5)];
const BENT: Points = [...SEAM, V(-318, 74), V(-338, 40), V(-322, 22), V(-352, 4), V(-330, -14), V(-344, -40), V(-316, -66)];
/** Everything about it that can touch the ground once its nose is bent. */
export const OUTLINE: Points = [...HULL.filter((_, i) => i % 4 === 0), ...BENT.slice(SEAM.length)];

/** Sharp little fins all round the edge of the stern. */
const FINS = [-0.97, -0.7, -0.36, 0, 0.36, 0.7, 0.97].map((v) => {
  const [x, y] = [368 + 34 * Math.sqrt(1 - v * v), 188 * v];
  return [V(x - 44, y - 4), V(x - 8, y - 14), V(x + 46, y + v * 16), V(x - 4, y + 12)];
});
const PORTS = [-0.8, -0.44, 0, 0.44, 0.8].map((v) => ({ ...ring(88, v), v }));
const LIGHTS = [-0.84, -0.52, -0.17, 0.17, 0.52, 0.84].map((v) => ring(196, v));

/** The doors in its side that the saucers leave by, one above the other. */
export const HATCHES = [{ x: 312, y: 56 }, { x: 312, y: -10 }] as const;
const DOOR = { width: 78, height: 40 };
/** The middle of the window at the front of the upper edge, where the pilots are. */
export const COCKPIT = { x: -148, y: -149 };
/** Where the red button comes up, in front of the pilot at the back. */
export const BUTTON = { x: -133.6, y: -143 };
/** The small screen in front of the pilot at the back: its corners from the top left and clockwise. */
const PANEL = [{ x: -130.4, y: -147.5 }, { x: -128.6, y: -147.9 }, { x: -127.6, y: -143.1 }, { x: -129.4, y: -142.7 }] as const;
/** The same from nearer its front, which makes it look wider. */
const panel = (turn: number): Corners => [{ x: PANEL[0].x - 1.5 * turn, y: PANEL[0].y + 0.33 * turn }, PANEL[1], PANEL[2], { x: PANEL[3].x - 1.5 * turn, y: PANEL[3].y + 0.33 * turn }];
/** The middle of it, seen from nearer its front. */
export const MONITOR = { x: -129.75, y: -145.1 };
/** The little door behind it, for leaving in a hurry. */
export const ESCAPE = { x: -46, y: 4 - half(-46), turn: -0.29 };
export const NOSE = { x: TIP, y: 0 };

const ACCENT = { mid: 0x3d7be0, dark: 0x274b9c, light: 0x9cc8ff };
const RED = { mid: 0xe5484a, dark: 0xa92c3a, light: 0xff9a8c };

export interface BigShip {
  /** How many of its pilots are in the cockpit, up to three. */
  faces?: number;
  /** Red lights swell in the cockpit. */
  alarm?: boolean;
  /** The nose is bent, and the lights along the hull have turned red. */
  bent?: boolean;
  /** The pilots look shocked, each in its own way. */
  shock?: boolean;
  /** How far the one in the middle has its tentacles over its eyes, from 0 to 1. */
  cover?: number;
  /** How far all of them have ducked, with their tentacles over their heads, from 0 to 1. */
  duck?: number;
  /** How far up the red button is, with a tentacle over it, and how far it is pressed, both from 0 to 1. */
  reach?: number;
  press?: number;
  /** After ducking, how far they have come back for a look over the edge, from 0 to 1. They stay about half hidden. */
  peek?: number;
  /** The pilots have let go of the controls, which are dead. */
  idle?: boolean;
  /** What the screen in front of the pilot at the back shows: how far a map has come on, how long its red dot has flashed in ms, and from 0 to 1 how much it is seen from its front. */
  map?: { lit: number; since: number; turn: number };
  /** How far the doors in the side are open, from 0 to 1. */
  hatch?: number;
  /** The same for the little door behind the cockpit. */
  escape?: number;
  /** How far its two landing legs are out, from 0 to 1. */
  legs?: number;
}

/** What the pilots wear, from the front, and their faces after a shock. */
const PILOTS: ReadonlyArray<{ wearing: OutfitId; shocked: Eyes }> = [
  { wearing: "vulpine", shocked: "wide" }, { wearing: "forge", shocked: "wide" }, { wearing: "db9000", shocked: "teeth" },
];

/** How much of the way back up each of them comes for a look over the edge after ducking, and who goes first. */
const PEEK = [{ up: 0.5, after: 0.35 }, { up: 0.62, after: 0 }, { up: 0.45, after: 0.7 }];
const smoothly = (t: number) => Phaser.Math.Easing.Sine.InOut(Phaser.Math.Clamp(t, 0, 1));
/** How low one of the pilots is: 0 is up in its seat, and 1 is out of sight. */
const lowered = (duck: number, peek: number, i: number) => smoothly(duck) * (1 - PEEK[i]!.up * smoothly(peek * 1.7 - PEEK[i]!.after));

/** How large the pilots are. */
const PILOT = 0.25 / HEAD;

/** The pilots in a row behind the window, each in a seat with a desk of controls in front. */
function drawCockpit(g: G, s: number, { faces, alarm, shock, cover, duck, reach, press, peek, idle, map }: Required<BigShip>, red: number) {
  const { x: cx, y: cy } = COCKPIT;
  // Only glass, so whatever is behind the ship shows through
  g.fillStyle(0x8fc4ff, 0.13).fillPoints(PANE, true);
  if (red) g.fillStyle(0xe01c1c, 0.15 + 0.45 * red).fillPoints(PANE, true);
  const floor = WINDOW.bottom - 1;
  // They sit too low for the ends of their tentacles to show
  const base = floor + 6.5;
  for (const i of [2, 1, 0]) {
    const x = -174 + i * 28;
    // Seat
    g.fillStyle(0xa92c44).fillRoundedRect(x - 2.6, base - 19, 12, 20, 3.6).fillStyle(0xe2445c).fillRoundedRect(x - 4, base - 19, 12, 20, 3.6);
    // Desk, with a screen and a row of lit buttons, all dark once nobody is at them
    const desk = (dx: number, dy: number) => V(x + dx, base + dy);
    g.fillStyle(0x59628f).fillPoints([desk(-12, 1), desk(-12, -10), desk(-9.5, -10.5), desk(-5.5, -5), desk(-7, 1)], true);
    g.fillStyle(idle ? 0x2a3158 : alarm ? 0xffb04a : 0x7df0ff).fillPoints([desk(-12.4, -15), desk(-10.6, -15.4), desk(-9.6, -10.6), desk(-11.4, -10.2)], true);
    if (i === 2 && map.lit) {
      const corners = panel(map.turn);
      drawBajaMap(g, corners, map.since);
      if (map.lit < 1) g.fillStyle(0x7df0ff, 1 - map.lit).fillPoints(corners.map(({ x, y }) => V(x, y)), true);
    }
    for (const k of [0, 1, 2]) {
      const lit = !idle && Math.sin(s * (alarm ? 4 : 2.2) + i * 1.9 + k * 2.4) > -0.3;
      g.fillStyle(lit ? [0x8dff9a, 0xffe27a, 0xff8a7a][k]! : 0x2a3158).fillCircle(x - 9 + k * 1.3, base - 8.6 + k * 1.7, 0.7);
    }
    if (i >= faces) continue;
    const low = lowered(duck, peek, i);
    const beat = i * 2.1;
    const y = base - 13.5 + low * 7.5 + Math.sin(s * (alarm ? 9 : 1.8) + beat) * (alarm ? 0.6 : 0.3) * (1 - low);
    // Two of its tentacles work the controls, or cover its eyes
    const reaches: Reach[] = [];
    const eyes = i === 1 ? cover : 0;
    if (!idle && !eyes && !low) for (const k of i === 2 && reach ? [0] : [0, 1]) {
      const tap = Math.max(0, Math.sin(s * (alarm ? 9 : 3) + beat + k * 2.6)) * 1.6;
      reaches.push({ to: { x: x - 7.6 - k * 1.2, y: base - 7.4 - k * 1.6 - tap }, side: -1, bend: { x: x - 4.5, y: y + 6 - tap } });
    }
    const hiding = low > 0.7 || eyes > 0;
    drawFigure(g, { middle: { x, y }, size: PILOT, feet: { x, y: y + tall(PILOT) }, reaches, away: hiding ? [1, 1] : i === 2 && reach ? [1, 0] : [0, 0] });
    g.save().translateCanvas(x, y).scaleCanvas(PILOT * HEAD, PILOT * HEAD);
    drawHead(g, null, false, shock ? PILOTS[i]!.shocked : "open", -1, COLORS.GLORP, { visor: PILOTS[i]!.wearing === "forge" });
    drawOutfit(g, PILOTS[i]!.wearing, 0, -1);
    if (shock && PILOTS[i]!.shocked === "teeth") drawSweat(g, s);
    // Over the eyes, or higher up over the whole head
    if (low > 0.7) coverEyes(g.translateCanvas(0, -11), Phaser.Math.Clamp((low - 0.7) * 5, 0, 1), COLORS.GLORP);
    else if (eyes) coverEyes(g.translateCanvas(-4, -2.5), eyes, COLORS.GLORP);
    g.restore();
  }
  if (reach && faces > 2) {
    // A red button comes up in front of the one at the back, who hits it
    const { x: bx } = BUTTON;
    const top = floor + 1.5 - 5.5 * reach;
    const dome = 5.4 * (1 - 0.7 * press);
    g.save().translateCanvas(bx, top).scaleCanvas(0.27, 0.27);
    if (press > 0.9) g.fillStyle(0xffd0c0, 0.35).fillEllipse(0, -1, 25, 13);
    g.fillStyle(0x8f1f2f).fillRoundedRect(-6, -dome, 12, dome + 3, { tl: Math.min(4, dome), tr: Math.min(4, dome), bl: 0, br: 0 });
    g.fillStyle(press > 0.9 ? 0xff5a4a : 0xf0303c).fillRoundedRect(-6, -dome, 12, dome * 0.72, Math.min(3.4, dome * 0.36));
    g.fillStyle(0xffffff, 0.6).fillEllipse(-2.4, 1 - dome, 4.6, 0.9);
    g.fillStyle(0xffd23f).fillRect(-7.6, 0, 15.2, 4).fillStyle(0x2a2338);
    for (let k = 0; k < 4; k++) g.fillPoints([V(k * 3.8 - 6.2, 0), V(k * 3.8 - 4.4, 0), V(k * 3.8 - 5.8, 4), V(k * 3.8 - 7.6, 4)], true);
    g.fillStyle(0x59628f).fillRect(-5, 4, 10, 30);
    g.restore();
    const [x, y] = [-118, base - 13.5];
    const tip = { x: x - 5 + (bx + 0.6 - x + 5) * reach, y: y + 5 + (top - dome * 0.27 - 0.4 - 6 * (1 - press) - y - 5) * reach };
    // From low on the body, and round the side of its face
    drawReach(g, { middle: { x, y }, size: PILOT }, { to: tip, side: -1, root: { x: -4.7, y: 19 }, bend: [{ x: x - 9, y: y + 7 }, { x: x - 10, y: tip.y - 4 * reach }] });
  }
  // Whatever of them is below the window is behind the hull
  g.fillStyle(STEEL.mid).fillRect(-188, WINDOW.bottom, 96, 24);
  if (red) g.fillStyle(0xff2a2a, 0.12 * red).fillCircle(cx, cy, 96).fillStyle(0xff2a2a, 0.2 * red).fillCircle(cx, cy, 64);
  // One plain frame, with its corners filled in
  g.lineStyle(FRAME, STEEL.dark).strokePoints(FRAMING, true, true).fillStyle(STEEL.dark);
  for (const p of FRAMING) g.fillCircle(p.x, p.y, FRAME / 2);
}

/** The little door in the upper edge: a hole in the hull with its lid standing up behind. */
function drawEscape(g: G, open: number) {
  if (!open) return;
  g.save().translateCanvas(ESCAPE.x + 12, ESCAPE.y - 7).rotateCanvas(ESCAPE.turn + open * 1.9);
  g.fillStyle(STEEL.dark).fillRoundedRect(-26, -3, 27, 6, 2).fillStyle(STEEL.light).fillRoundedRect(-25, -3, 25, 2.4, 1);
  g.restore();
}

/** Two telescopic legs out of the stern, which is the bottom when it stands up to land. */
function drawLegs(g: G, legs: number) {
  if (!legs) return;
  for (const v of [-0.62, 0.62]) {
    const out = legs;
    const [x, y] = [380, 188 * v];
    const end = { x: x + 30 + 88 * out, y: y + v * 62 * out };
    const mid = { x: (x + end.x) / 2 + 6, y: (y + end.y) / 2 };
    g.lineStyle(17, STEEL.dark).lineBetween(x, y, mid.x, mid.y).lineStyle(9, STEEL.light).lineBetween(mid.x, mid.y, end.x, end.y);
    g.fillStyle(STEEL.dark).fillCircle(mid.x, mid.y, 10).fillRoundedRect(end.x - 2, end.y - 27, 10, 54, 4).fillStyle(ACCENT.mid).fillRoundedRect(end.x + 4, end.y - 27, 5, 54, 2.5);
  }
}

const AS_NEW: Required<BigShip> = { faces: 3, alarm: false, bent: false, shock: false, cover: 0, duck: 0, reach: 0, press: 0, peek: 0, idle: false, map: { lit: 0, since: 0, turn: 0 }, hatch: 0, escape: 0, legs: 0 };
/** The red light: one slow swell every second and a half, never a flicker. */
const glow = (s: number, alarm: boolean) => (alarm ? 0.5 + 0.5 * Math.sin(s * 4.2) : 0);

/** The interstellar ship all the saucers came from, made of the same steel. It flies to the left, and is about 820 long, around 0,0. */
export function drawBigShip(g: G, time: number, given: BigShip = {}) {
  const ship = { ...AS_NEW, ...given };
  const { alarm, bent, hatch, escape, legs } = ship;
  const s = time / 1000;
  const red = glow(s, alarm);
  const warn = glow(s, true);
  drawLegs(g, legs);
  drawEscape(g, escape);
  FINS.forEach((fin, i) => g.fillStyle(i > 3 ? ACCENT.dark : ACCENT.mid).fillPoints(fin, true));

  g.fillStyle(STEEL.mid).fillPoints(HULL, true);
  g.fillStyle(STEEL.dark, 0.5).fillPoints(BELLY, true).fillStyle(STEEL.dark).fillPoints(KEEL, true);
  g.fillStyle(STEEL.light, 0.75).fillPoints(SHINE, true);
  // The hole the crew leaves by, or its closed door
  g.save().translateCanvas(ESCAPE.x, ESCAPE.y).rotateCanvas(ESCAPE.turn);
  g.fillStyle(STEEL.dark).fillRoundedRect(-15, -2, 30, 27, 3).fillStyle(0x241a45).fillRect(-12, 0, 24, 22);
  if (escape) g.fillStyle(0xff5a30, (0.25 + 0.3 * warn) * escape).fillRect(-12, 0, 24, 22);
  if (escape < 1) g.fillStyle(STEEL.mid).fillRect(-12, 22 * escape, 24, 22 * (1 - escape)).fillStyle(STEEL.dark).fillRect(-5, 22 * escape + 9 * (1 - escape), 10, 3 * (1 - escape));
  g.restore();
  // Dark enough to show on the underside too
  g.lineStyle(3, mix(STEEL.dark, 0x241a45, 0.3));
  for (const line of HOOPS) g.strokePoints(line);

  // The cone is lit the same way
  g.fillStyle(ACCENT.mid).fillPoints(bent ? BENT : CONE, true);
  const under = SEAM.slice(37);
  g.fillStyle(ACCENT.dark).fillPoints([...under, bent ? V(-318, 74) : V(TIP + 5, 5)], true);
  g.fillStyle(ACCENT.light, 0.75).fillPoints(bent ? [V(-312, -58), V(-240, -98), V(-233, -82), V(-318, -44)] : [V(-376, -19), V(-240, -98), V(-233, -82), V(-370, -14)], true);
  g.lineStyle(2.6, STEEL.light).strokePoints(SEAM);

  for (const { x, y, v } of PORTS) {
    const [w, h] = [31, 33 * Math.sqrt(1 - v * v * 0.8)];
    g.save().translateCanvas(x, y).rotateCanvas(-v * 0.12);
    g.fillStyle(STEEL.dark).fillEllipse(0, 0, w * 2 + 12, h * 2 + 12).fillStyle(STEEL.light).fillEllipse(0, 0, w * 2 + 5, h * 2 + 5);
    g.fillStyle(0x2b2450).fillEllipse(0, 0, w * 2 - 4, h * 2 - 4).fillStyle(0x4f93dd, 0.85).fillEllipse(0, h * 0.1, w * 2 - 8, h * 1.7);
    g.fillStyle(0xffffff, 0.45).fillEllipse(-w * 0.3, -h * 0.4, w * 0.7, h * 0.32);
    g.restore();
  }
  LIGHTS.forEach(({ x, y }, i) => {
    const lit = Math.sin(s * 2 + i * 1.6) > -0.2;
    if (lit) g.fillStyle(bent ? 0xff3a30 : 0x8dff9a, bent ? 0.4 : 0.25).fillCircle(x, y, 17);
    g.fillStyle(bent ? (lit ? 0xff8a7a : 0x5f3440) : lit ? 0xc9ffcf : 0x3f5a55).fillCircle(x, y, 7.5);
  });

  drawCockpit(g, s, ship, red);
  for (const at of HATCHES) drawHatch(g, at, hatch, warn);
}

/** Two doors that slide apart, with a hangar behind them where the warning lights are on. */
function drawHatch(g: G, { x, y }: { x: number; y: number }, hatch: number, warn: number) {
  const { width: w, height: h } = DOOR;
  g.fillStyle(STEEL.dark).fillRoundedRect(x - w / 2 - 5, y - h / 2 - 5, w + 10, h + 10, 10);
  g.fillStyle(0x241a45).fillRoundedRect(x - w / 2, y - h / 2, w, h, 6);
  if (hatch) {
    g.fillStyle(0xff3a24, (0.22 + 0.3 * warn) * hatch).fillRoundedRect(x - w / 2 + 3, y - h / 2 + 3, w - 6, h - 6, 5);
    g.fillStyle(mix(0xff9a3c, 0xffe08a, warn), hatch);
    for (const i of [-1, 0, 1]) g.fillRoundedRect(x + i * 21 - 6, y - h / 2 + 4, 12, 3, 1.5);
  }
  const door = (w / 2) * (1 - hatch * 0.9);
  for (const side of [-1, 1]) {
    const left = side < 0 ? x - w / 2 : x + w / 2 - door;
    g.fillStyle(STEEL.mid).fillRect(left, y - h / 2, door, h);
    if (door > 14) g.fillStyle(STEEL.light, 0.7).fillRoundedRect(left + 5, y - h / 2 + 5, door - 10, 4, 2);
  }
  if (hatch < 0.05) g.lineStyle(2, STEEL.dark).lineBetween(x, y - h / 2, x, y + h / 2);
  g.lineStyle(2.5, STEEL.light, 0.8).strokeRoundedRect(x - w / 2 - 4, y - h / 2 - 4, w + 8, h + 8, 9);
}

const BLACK = 0x17161f;
const BODY = smooth([[-76, 16], [-83, 6], [-81, -8], [-70, -15], [-48, -19], [-32, -18], [-20, -12], [6, -10], [30, -12], [52, -12], [70, -5], [81, 5], [83, 13], [77, 18]], 70);
const SILL = [V(-81, 9), V(-30, 8), V(28, 10), V(83, 8), V(83, 13), V(77, 18), V(-76, 16)];

/** An empty red roadster with its roof off, about 165 long and facing right, around 0,0. Somebody left it out here. */
export function drawRoadster(g: G) {
  const shape = (points: ReadonlyArray<readonly [number, number]>, color: number, alpha = 1) => g.fillStyle(color, alpha).fillPoints(points.map(([x, y]) => V(x, y)), true);
  // Seats, the hoop behind them, and a steeply raked windscreen with a black frame
  g.fillStyle(0x2c2a36).fillRoundedRect(-21, -29, 10, 22, 4).fillRoundedRect(-7, -28, 9, 20, 4);
  shape([[-50, -18], [-30, -33], [-21, -34], [-20, -30], [-27, -28], [-31, -14]], BLACK);
  shape([[38, -11], [8, -33], [3, -33], [12, -10]], 0x9fd8f2, 0.6);
  shape([[24, -17], [9, -30], [7, -30], [15, -15]], 0xffffff, 0.35);
  g.lineStyle(3, BLACK).lineBetween(40, -11, 9, -33.5).lineBetween(10, -33.5, 1, -34);
  // Low and rounded, with wide hips over the back wheel
  g.fillStyle(RED.mid).fillPoints(BODY, true).fillStyle(RED.dark).fillPoints(SILL, true);
  g.lineStyle(2.2, RED.light, 0.9).strokePoints(BODY.slice(16, 28)).strokePoints(BODY.slice(41, 54));
  // The door, its mirror, and the scoop behind it
  g.lineStyle(1.5, 0x8a2230).strokePoints([V(-17, -10), V(-20, 3), V(-14, 11), V(20, 12), V(25, 2), V(22, -10)]);
  g.fillStyle(RED.dark).fillEllipse(17, -14, 9, 6);
  shape([[-37, -10], [-23, -7], [-26, 3]], BLACK);
  // A swept-back headlight, a small grille and a slot in front of the wheel, and round lights at the back
  shape([[56, -9], [68, -3], [74, 2], [63, 0]], 0xf4f7ff);
  shape([[72, 9], [83, 8], [82, 14], [74, 14]], BLACK);
  g.fillStyle(0xff8a7a).fillCircle(-80, -3, 2.6);
  for (const x of [-52, 48]) {
    g.fillStyle(0x3a1220).fillCircle(x, 11, 18.5);
    drawWheel(g, x, 12);
  }
}

/** One of its wheels, on its own once it has come off. */
export function drawWheel(g: G, x = 0, y = 0) {
  g.fillStyle(BLACK).fillCircle(x, y, 16.5).fillStyle(0x3b3d4c).fillCircle(x, y, 12).fillStyle(BLACK).fillCircle(x, y, 10.5);
  g.lineStyle(2.6, 0x6a6d80);
  for (let i = 0; i < 7; i++) g.lineBetween(x, y, x + Math.cos((i / 7) * Math.PI * 2) * 10.5, y + Math.sin((i / 7) * Math.PI * 2) * 10.5);
  g.fillStyle(0xb9bccb).fillCircle(x, y, 2.4);
}

/** The same roadster after it has met a ship: the front pushed in, a wheel askew, the windscreen cracked, and scorched. */
export function drawWreck(g: G) {
  const shape = (points: ReadonlyArray<readonly [number, number]>, color: number, alpha = 1) => g.fillStyle(color, alpha).fillPoints(points.map(([x, y]) => V(x, y)), true);
  g.fillStyle(0x2c2a36).fillRoundedRect(-21, -29, 10, 22, 4).fillRoundedRect(-7, -28, 9, 20, 4);
  shape([[-50, -18], [-30, -33], [-21, -34], [-20, -30], [-27, -28], [-31, -14]], BLACK);
  shape([[36, -11], [8, -32], [3, -32], [12, -10]], 0x9fd8f2, 0.6);
  g.lineStyle(1.2, 0xffffff, 0.8).strokePoints([V(29, -15), V(20, -18), V(17, -13)]).strokePoints([V(20, -18), V(12, -27)]).lineBetween(20, -18, 13, -15);
  g.lineStyle(3, BLACK).strokePoints([V(38, -11), V(24, -24), V(9, -32.5), V(1, -33)]);
  // The front wheel has come off, and there is only a gap where it was
  const arch = Array.from({ length: 21 }, (_, i) => V(46 + 17 * Math.cos((i / 20) * Math.PI), 17.5 - 17 * Math.sin((i / 20) * Math.PI)));
  // The back is as it was, and the bonnet is folded up
  const top = BODY.slice(0, BODY.findIndex((p) => p.x > 44));
  g.fillStyle(RED.mid).fillPoints([...top, V(49, -21), V(54, -10), V(60, -15), V(63, -4), V(71, -5), V(69, 3), V(75, 8), V(70, 12), V(73, 18), ...arch], true);
  g.fillStyle(RED.dark).fillPoints([V(-81, 9), V(-30, 8), V(28, 10), V(30.7, 10), V(29, 17.5), V(-76, 16)], true).fillPoints([V(61.3, 10), V(70, 10), V(73, 18), V(63, 17.5)], true);
  g.lineStyle(1.6, 0x8a2230).strokePoints(arch);
  shape([[44, -12], [49, -21], [52, -4], [46, 0]], RED.dark);
  shape([[56, -11], [60, -15], [62, 0], [57, 2]], RED.dark);
  g.lineStyle(2.2, RED.light, 0.9).strokePoints(BODY.slice(16, 28));
  g.lineStyle(1.5, 0x8a2230).strokePoints([V(-17, -10), V(-20, 3), V(-14, 11), V(20, 12), V(25, 2), V(22, -10)]).strokePoints([V(-2, -4), V(4, 2), V(0, 6), V(7, 9)]);
  g.fillStyle(RED.dark).fillEllipse(17, -14, 9, 6);
  shape([[-37, -10], [-23, -7], [-26, 3]], BLACK);
  shape([[60, -3], [68, -3], [66, 1], [71, 4], [63, 3]], 0xf4f7ff);
  g.fillStyle(0xff8a7a).fillCircle(-80, -3, 2.6);
  g.fillStyle(0x1a1420, 0.32).fillEllipse(36, -5, 32, 9).fillEllipse(-66, 1, 22, 10);
  g.fillStyle(0x3a1220).fillCircle(-52, 11, 18.5);
  drawWheel(g, -52, 12);
}

/** Flames that stand on 0,0, about as wide as they are asked to be. */
export function drawFire(g: G, time: number, width: number, seed = 0) {
  const s = time / 1000 + seed * 3.7;
  for (const [color, size, alpha] of [[0xf4511e, 1, 0.85], [0xff9a2a, 0.7, 0.9], [0xffe27a, 0.38, 0.95]] as const) {
    g.fillStyle(color, alpha);
    for (let i = 0; i < 5; i++) {
      const place = (i - 2) / 2;
      const tall = width * (0.85 - 0.4 * Math.abs(place)) * (0.85 + 0.2 * Math.sin(s * 5.1 + i * 2.3) + 0.1 * Math.sin(s * 8.3 + i)) * size;
      const half = width * 0.17 * (0.5 + size / 2);
      const x = place * width * 0.36;
      const lean = Math.sin(s * 3.4 + i * 1.7) * width * 0.07;
      const side = (k: number) => new Phaser.Curves.CubicBezier(V(x, 0), V(x + k * half * 1.7, -tall * 0.05), V(x + k * half * 0.9, -tall * 0.5), V(x + lean, -tall)).getPoints(9);
      g.fillPoints([...side(-1), ...side(1).reverse()], true);
    }
  }
}

/** A pale moon of radius 900 around 0,0, with craters all the way round its edge, so that turning it moves the ground along. */
export function drawMoon(g: G) {
  const r = 900;
  g.fillStyle(0xdfe3ff, 0.05).fillCircle(0, 0, r + 46).fillStyle(0xdfe3ff, 0.07).fillCircle(0, 0, r + 20);
  g.fillStyle(0xc3c5d6).fillCircle(0, 0, r);
  const craters = [[-215, 62, 96], [170, 62, 74], [-70, 150, 130], [225, 135, 120], [60, 225, 90], [-240, 165, 80], [-130, 62, 34], [255, 72, 36], [20, 48, 46]] as const;
  for (let i = 0; i < 10; i++) {
    g.save().rotateCanvas((i / 10) * Math.PI * 2);
    craters.forEach(([x, y, w], k) => {
      const size = w * (0.8 + ((i * 7 + k * 3) % 5) * 0.1);
      const at = x + ((i * 5 + k * 11) % 7) * 9 - 27;
      g.fillStyle(0x9ea1b8).fillEllipse(at, y - r, size, size * 0.34).fillStyle(0xaeb1c6).fillEllipse(at, y - r + size * 0.04, size * 0.86, size * 0.24);
    });
    g.restore();
  }
}
