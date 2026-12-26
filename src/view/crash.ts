import Phaser from "phaser";
import type { PartId } from "../core/parts.ts";
import type { Vec } from "../core/types.ts";
import { foundParts } from "./library.ts";
import { type Figure, HEAD, drawFigure, drawReach, tall } from "./figure.ts";
import { SLIM, drawHead } from "./PupView.ts";
import { type Dome, drawDome } from "./glass.ts";
import { drawFitted } from "./parts.ts";
import { LIGHTS, STEEL, drawHull } from "./saucer.ts";
import { drawTentacle } from "./tentacle.ts";
import { COLORS } from "./theme.ts";

type G = Phaser.GameObjects.Graphics;

const SAND = 0x6e3630;
const SAND_LIGHT = 0x935142;
const SAND_DARK = 0x54272a;
const SHAFT = 0x9a6a3c;

/** How big the repair crew is drawn. Smaller than the pups in play, since they are further away. */
const SIZE = 0.37;
const BODY = SIZE / HEAD;
/** The saucer's middle and how far it tips over. */
export const AT = { x: 116, y: 945 };
export const TILT = 0.2;

/** A place on the saucer, wherever it has come to rest. */
const on = (x: number, y: number): Vec => ({
  x: AT.x + x * Math.cos(TILT) - y * Math.sin(TILT),
  y: AT.y + x * Math.sin(TILT) + y * Math.cos(TILT),
});

/** The crew: where each head is, and where its feet are. */
const CREW = [
  { x: 48, y: 971, feet: 988 },
  { x: 98, y: 991, feet: 1008 },
  { x: 216, y: 966, feet: 983 },
  { ...on(38, -31), feet: on(38, -31).y + 15 },
] as const;

/** The saucer after its landing, around 0,0, with whichever pieces have been found put back on. Its dome is glued together, unless `dome` says otherwise. */
export function drawHulk(g: G, has: (id: PartId) => boolean, dome: Dome = {}) {
  drawFitted(g, has);
  const seat = () => has("seat") && g.fillStyle(0xe2445c).fillRoundedRect(-17, -29, 20, 20, 6);
  if (!has("dome") || dome.on) g.fillStyle(0x3b2a55).fillEllipse(-6, -13, 74, 13);
  if (has("dome")) drawDome(g, dome, seat);
  else {
    seat();
    // Without its glass, only a few jagged bits are left round the edge
    g.fillStyle(0x9fe6e0, 0.7).fillTriangle(-43, -12, -34, -14, -42, -27).fillTriangle(-36, -14, -27, -16, -31, -23).fillTriangle(31, -12, 22, -14, 29, -25).fillTriangle(23, -14, 15, -16, 19, -21);
  }
  drawHull(g);
  // Scorch marks, a dent and a patch bolted over a hole
  g.fillStyle(0x4a3f5e, 0.45).fillEllipse(68, 2, 30, 12).fillEllipse(56, -4, 18, 8);
  g.fillStyle(0xd9a441).fillRoundedRect(8, -3, 21, 14, 2);
  g.fillStyle(0x7a5418);
  for (const [x, y] of [[10.5, -0.5], [26.5, -0.5], [10.5, 8.5], [26.5, 8.5]] as const) g.fillCircle(x, y, 1.3);
  // An open hatch with its wires hanging out
  g.fillStyle(0x2a2140).fillRoundedRect(-52, -4, 25, 15, 3);
}

/** A flying saucer that came down in the dunes. Nobody was hurt, and the crew is fixing it, while two of them comb the desert behind it, unless `combed` says that they are elsewhere. */
export function drawCrash(g: G, combed = true): (live: G, time: number) => void {
  if (combed) drawCombed(g);
  // The furrow it ploughed on the way in
  g.fillStyle(SAND_DARK, 0.75).fillEllipse(AT.x + 6, AT.y + 26, 214, 34);

  g.save().translateCanvas(AT.x, AT.y).rotateCanvas(TILT);
  const found = foundParts();
  drawHulk(g, (id) => found.has(id));
  g.restore();
  drawWires(g);

  // Sand piled over the edge that dug in
  for (const [color, down] of [[SAND_LIGHT, 0], [SAND, 5]] as const) {
    g.fillStyle(color).fillEllipse(AT.x + 52, AT.y + 38 + down, 132, 38).fillEllipse(AT.x + 88, AT.y + 35 + down, 60, 30).fillEllipse(AT.x - 14, AT.y + 40 + down, 70, 20);
  }
  drawClutter(g);

  return (live, time) => {
    const s = time / 1000;
    // Smoke drifting off the scorched side
    for (let i = 0; i < 5; i++) {
      const t = (s * 0.16 + i / 5) % 1;
      const from = on(70, -8);
      live.fillStyle(0xcbb3c4, 0.26 * Math.sin(Math.PI * t)).fillCircle(from.x + t * 26 + Math.sin(s + i * 2) * 5, from.y - t * 74, 5 + t * 12);
    }
    // Rim lights, one of which can't make up its mind
    LIGHTS.forEach((x, i) => {
      const p = on(x, 4);
      const lit = i === 1 ? Math.sin(s * 9) + Math.sin(s * 23) > 0 : Math.sin(s * 2 + i * 1.6) > -0.2;
      if (lit) live.fillStyle(0x8dff9a, 0.25).fillCircle(p.x, p.y, 7);
      live.fillStyle(lit ? 0xc9ffcf : 0x3f5a55).fillCircle(p.x, p.y, 3);
    });

    drawRepairs(live, time);
    if (combed) combing(live, s);
  };
}

type DrawPup = (live: G, at: Vec, feet: Vec, lean: number, away: Figure["away"]) => void;
type DrawArm = (live: G, pup: Vec, from: Vec, to: Vec, sag?: number) => void;

/** The hard hat of anyone at work, on a head drawn by `drawHead`. */
export function drawHardHat(g: G) {
  g.save().scaleCanvas(SLIM, 1);
  g.fillStyle(0xffc531).slice(0, -9, 16, Math.PI, 0).fillPath().fillRoundedRect(-21, -11, 42, 5, 2.5);
  g.fillStyle(0xffe08a).fillRoundedRect(-3, -26, 6, 16, 3);
  g.restore();
}

/** Wires hanging out of the open hatch. */
export function drawWires(g: G) {
  for (const [i, color] of [0xff6b6b, 0x5fd0ff, 0xffe27a].entries()) {
    const from = on(-46 + i * 6, 4);
    drawTentacle(g, from, { x: from.x - 5 + i * 3, y: from.y + 15 }, { x: from.x + 3 + i * 4, y: from.y + 15 + i * 3 }, color, 2.6, 2.6);
  }
}

/** What lies around the wreck, in sand of some colour. */
export function drawClutter(g: G, sand = SAND) {
  // The hatch cover, stuck in the sand where it fell
  g.save().translateCanvas(164, 991).rotateCanvas(-0.45);
  g.fillStyle(STEEL.dark).fillRoundedRect(-11, -14, 24, 22, 3).fillStyle(STEEL.mid).fillRoundedRect(-13, -15, 24, 22, 3);
  g.restore();
  g.fillStyle(sand).fillEllipse(164, 1001, 40, 11);
  // Toolbox
  g.lineStyle(2.4, 0x8f2438).strokeRoundedRect(127, 985, 14, 9, 3);
  g.fillStyle(0xe2445c).fillRoundedRect(119, 991, 30, 15, 2).fillStyle(0x8f2438).fillRect(119, 996, 30, 2);
  g.fillStyle(0xffe27a).fillRect(132, 995, 4, 4);
}

const arm: DrawArm = (live, pup, from, to, sag = 5) =>
  drawReach(live, { middle: pup, size: BODY }, { to, side: from.x < pup.x ? -1 : 1, root: { x: (from.x - pup.x) / BODY, y: (from.y - pup.y) / BODY }, bend: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 + sag } });
/** One of the crew in its hard hat. */
const draw: DrawPup = (live, { x, y }, feet, lean, away) => {
  drawFigure(live, { middle: { x, y }, size: BODY, feet, turn: lean, away });
  live.save().translateCanvas(x, y).rotateCanvas(lean).scaleCanvas(SIZE, SIZE);
  drawHead(live, null);
  drawHardHat(live);
  live.restore();
};

/** Four of the crew at work on the wreck: one with a spanner, one with the plans, one welding and one with a hammer. */
export function drawRepairs(live: G, time: number) {
  const s = time / 1000;
  const [wrencher, holder, welder, hammerer] = CREW;
  // Turning a bolt on the rim with a spanner
  const turn = Math.sin(s * 2.4) * 0.32;
  const bolt = on(-80, 7);
  const grip = { x: bolt.x + Math.cos(1.75 + turn) * 25, y: bolt.y + Math.sin(1.75 + turn) * 25 };
  live.lineStyle(4, STEEL.light).lineBetween(bolt.x, bolt.y, grip.x, grip.y);
  live.lineStyle(3.4, STEEL.light).strokeCircle(bolt.x, bolt.y, 4.6);
  draw(live, wrencher, { x: wrencher.x, y: wrencher.feet }, -0.06 + turn * 0.2, [1, 1]);
  arm(live, wrencher, { x: wrencher.x - 2, y: wrencher.y + 5 }, grip);
  arm(live, wrencher, { x: wrencher.x, y: wrencher.y + 5 }, { x: grip.x + 1, y: grip.y - 7 }, 3);

  // Working out where the wires go, from the plans
  const nod = Math.sin(s * 0.9) * 0.09;
  draw(live, holder, { x: holder.x, y: holder.feet }, nod, [1, 1]);
  const plan = { x: holder.x, y: holder.y + 15 };
  live.fillStyle(0x3f7fd0).fillRoundedRect(plan.x - 12, plan.y - 7, 24, 15, 1.5);
  live.lineStyle(1.1, 0xe4f1ff, 0.9).strokeEllipse(plan.x, plan.y + 1, 16, 5).beginPath().arc(plan.x, plan.y, 4, Math.PI, 0).strokePath();
  for (const side of [-1, 1]) arm(live, holder, { x: holder.x + side * 2, y: holder.y + 5 }, { x: plan.x + side * 11, y: plan.y + 2 }, 2);

  // Welding the far edge, a few seconds at a time
  const seam = on(88, 0);
  const tip = { x: seam.x + 3, y: seam.y - 1 };
  const back = { x: welder.x - 9, y: welder.y + 10 };
  draw(live, welder, { x: welder.x, y: welder.feet }, -0.1, [1, 0]);
  live.lineStyle(4, 0x4fb8a8).lineBetween(tip.x + (back.x - tip.x) * 0.45, tip.y + (back.y - tip.y) * 0.45, back.x, back.y);
  live.lineStyle(2.2, 0xd9a441).lineBetween(tip.x, tip.y, back.x, back.y);
  arm(live, welder, { x: welder.x - 2, y: welder.y + 5 }, back, 6);
  if (s % 5 < 3.2) {
    live.fillStyle(0xbfeaff, 0.28 + 0.12 * Math.sin(s * 40)).fillCircle(tip.x, tip.y, 10).fillStyle(0xffffff).fillCircle(tip.x, tip.y, 2.4);
    for (let i = 0; i < 7; i++) {
      const t = (s * 1.9 + i * 0.37) % 1;
      const a = -Math.PI * (0.18 + ((i * 0.29) % 0.7));
      live.fillStyle(0xffd46b, 1 - t).fillCircle(tip.x + Math.cos(a) * 24 * t, tip.y + Math.sin(a) * 24 * t + 24 * t * t, 1.3);
    }
  }

  hammering(live, s, hammerer, draw, arm);
}

/** Hammering out a dent: where the hammer lands on the hull, and how the handle lies and the hand is held then and when it is raised. */
const DENT = on(66, -12);
const HANDLE = 17;
const DOWN = { turn: 0.38, angle: 0.93, reach: 11 };
const RAISED = { turn: -2, angle: -1.05, reach: 15 };
/** One blow, in seconds: up, a moment at the top, down fast, and a moment on the metal. */
const BLOW = { up: 0.58, top: 0.1, down: 0.17, rest: 0.25 };
const EACH = BLOW.up + BLOW.top + BLOW.down + BLOW.rest;

/** A tentacle is wrapped round the handle, so arm and hammer swing together from the shoulder. A rest comes after every four blows. */
function hammering(live: G, s: number, pup: Vec & { feet: number }, draw: DrawPup, arm: DrawArm) {
  const t = s % (EACH * 4 + 1.6);
  const now = t < EACH * 4 ? t % EACH : EACH;
  const { InOut } = Phaser.Math.Easing.Sine;
  const falling = Phaser.Math.Clamp((now - BLOW.up - BLOW.top) / BLOW.down, 0, 1);
  const raised = falling ? 1 - falling ** 2 : InOut(Math.min(1, now / BLOW.up));
  // The heavy end trails behind the hand on the way down, and lands with it
  const trail = falling ? 1 - falling ** 3.4 : raised;
  const mix = (a: number, b: number, k: number) => a + (b - a) * k;
  const body = { x: pup.x + mix(1.2, -1, raised), y: pup.y + mix(1.2, -0.6, raised) };
  const shoulder = { x: pup.x + 2.6, y: pup.y + 5.8 };
  const angle = mix(DOWN.angle, RAISED.angle, raised);
  const reach = mix(DOWN.reach, RAISED.reach, raised);
  const turn = mix(DOWN.turn, RAISED.turn, trail);
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const hand = { x: shoulder.x + Math.cos(angle) * reach, y: shoulder.y + Math.sin(angle) * reach };
  /** A place on the hammer: along the handle from the hand, and across it toward the face that hits. */
  const at = (along: number, across = 0) => ({ x: hand.x + cos * along - sin * across, y: hand.y + sin * along + cos * across });
  const line = (width: number, color: number, p: Vec, q: Vec) => live.lineStyle(width, color).lineBetween(p.x, p.y, q.x, q.y);

  draw(live, body, { x: pup.x, y: pup.feet }, mix(0.16, -0.14, raised), [1, 1]);
  line(2.8, SHAFT, at(-5), at(HANDLE));
  line(6.4, STEEL.dark, at(HANDLE, -4.6), at(HANDLE, 4.6));
  line(5, STEEL.light, at(HANDLE, -4), at(HANDLE, 4));
  // One tentacle holds it, and the other steadies the pup on the hull
  arm(live, body, { x: body.x - 2, y: body.y + 5 }, { x: pup.x - 9, y: pup.y + 13 }, 2);
  arm(live, body, { x: body.x + 2.4, y: body.y + 5.4 }, hand, 3);
  // Its end goes three times round the handle
  for (const k of [-2.2, 0, 2.2]) {
    const [p, q] = [{ x: hand.x + cos * k - sin * 2.1, y: hand.y + sin * k + cos * 2.1 }, { x: hand.x + cos * (k + 0.8) + sin * 2.1, y: hand.y + sin * (k + 0.8) - cos * 2.1 }];
    line(1.9, COLORS.GLORP, p, q);
    live.fillStyle(COLORS.GLORP).fillCircle(p.x, p.y, 0.95).fillCircle(q.x, q.y, 0.95);
  }
  // Sparks as it lands
  const since = now - (EACH - BLOW.rest);
  if (t < EACH * 4 && since >= 0 && since < 0.13) {
    live.lineStyle(1.6, 0xffe27a, 1 - since / 0.15);
    for (const a of [-2.7, -2.1, -0.9, -0.3]) live.lineBetween(DENT.x + Math.cos(a) * (6 + since * 40), DENT.y + Math.sin(a) * (4 + since * 30), DENT.x + Math.cos(a) * (10 + since * 70), DENT.y + Math.sin(a) * (7 + since * 50));
  }
}

/** The dune behind the ship that is being combed: from where to where, the line in its middle, and how far off it is. */
const COMBED = { left: 90, right: 218, y: 866, size: 0.31 };
const COMB = { half: 40, tall: 27, slant: 7 };

/** The strip that has been combed already. */
function drawCombed(g: G) {
  for (let i = 0; i < 7; i++) {
    const down = (i / 6 - 0.5) * COMB.slant * 2;
    const [from, to] = [COMBED.left - 62 + i * 5, COMBED.right + 58 - i * 6];
    g.lineStyle(1, SAND_DARK, 0.6).lineBetween(from, COMBED.y + down, to, COMBED.y + down).lineStyle(0.8, 0xb8704f, 0.55).lineBetween(from, COMBED.y + down + 1.1, to, COMBED.y + down + 1.1);
  }
}

/** Two of the crew comb the desert, with a comb as tall as they are between them. They go to and fro. */
export function combing(live: G, s: number) {
  const { left, right, y, size } = COMBED;
  const way = (s / 17) % 2;
  const facing = way < 1 ? 1 : -1;
  // It moves in tugs
  const middle = left + (right - left) * (way < 1 ? way : 2 - way) + Math.sin(s * 4.4) * 0.9;
  const lean = facing * 0.06 + Math.sin(s * 4.4) * 0.015;
  /** A place on the comb: from -1 to 1 along it, and how far up. One end is nearer to us. */
  const at = (along: number, up: number) => new Phaser.Math.Vector2(middle + along * COMB.half + up * lean, y + along * COMB.slant - up);

  const carrier = (side: number) => {
    const step = s * 4.4 + side;
    const feet = y + side * COMB.slant + 1;
    const pup = { x: middle + side * (COMB.half + 9) + facing * 1.5, y: feet - tall(size / HEAD) - Math.abs(Math.sin(step)) * 0.8 };
    live.fillStyle(SAND_DARK, 0.45).fillEllipse(pup.x, feet + 0.5, 19, 4);
    const turn = facing * 0.08 + Math.sin(step) * 0.03;
    drawFigure(live, { middle: pup, size: size / HEAD, feet: { x: pup.x, y: feet }, turn, away: side < 0 ? [0, 2] : [2, 0], gait: { phase: step, way: facing } });
    live.save().translateCanvas(pup.x, pup.y).rotateCanvas(turn).scaleCanvas(size, size);
    drawHead(live, null, false, "open", facing);
    live.restore();
    for (const up of [COMB.tall - 6, COMB.tall - 12]) {
      const hand = at(side * 0.95, up);
      drawReach(live, { middle: pup, size: size / HEAD }, { to: hand, side: -side, root: { x: -side * 3.5, y: 11 }, bend: { x: (pup.x + hand.x) / 2, y: Math.max(pup.y + 5, hand.y) + 3 } });
    }
  };

  carrier(-1);
  // Teeth close together on one half and further apart on the other, a thick end on each side, and a back that curves
  const [dark, light] = [0x211a30, 0x5b5278];
  live.fillStyle(SAND_DARK, 0.45).fillPoints([at(-1, 0), at(1, 0), at(0.9, -5), at(-1.05, -4)], true);
  for (let along = -0.88; along < 0.9; along += along < 0 ? 0.062 : 0.1) {
    const [p, q] = [at(along, COMB.tall - 8), at(along, -1)];
    live.lineStyle(along < 0 ? 1.1 : 1.9, dark).lineBetween(p.x, p.y, q.x, q.y);
  }
  for (const k of [-1, 1]) live.fillStyle(dark).fillPoints([at(k, COMB.tall - 5), at(k * 0.92, COMB.tall - 5), at(k * 0.94, -1), at(k * 0.98, -1)], true);
  const back = Array.from({ length: 13 }, (_, i) => at(i / 6 - 1, COMB.tall - 3.5 + 4.5 * (1 - (i / 6 - 1) ** 2)));
  live.fillStyle(dark).fillPoints([...back, at(1, COMB.tall - 9.5), at(-1, COMB.tall - 9.5)], true);
  live.lineStyle(1.2, light).strokePoints(back);
  carrier(1);
  // Sand pushed up on the side it is going to
  live.fillStyle(0xecc07c, 0.3);
  for (let i = 0; i < 6; i++) {
    const t = (s * 0.8 + i / 6) % 1;
    const p = at(-0.8 + i * 0.32, 0);
    live.fillCircle(p.x - facing * t * 9, p.y - Math.sin(t * Math.PI) * 4, 1 + t * 1.6);
  }
}
