import Phaser from "phaser";
import type { PartId } from "../core/parts.ts";
import type { Vec } from "../core/types.ts";
import { foundParts } from "./library.ts";
import { SLIM, drawHead, drawTrunkUnder } from "./PupView.ts";
import { drawFitted } from "./parts.ts";
import { LIGHTS, STEEL, drawCabin, drawGlass, drawHull } from "./saucer.ts";
import { drawTentacle } from "./tentacle.ts";
import { COLORS } from "./theme.ts";

type G = Phaser.GameObjects.Graphics;

const SAND = 0x6e3630;
const SAND_LIGHT = 0x935142;
const SAND_DARK = 0x54272a;
const SHAFT = 0x9a6a3c;

/** How big the repair crew is drawn. Smaller than the pups in play, since they are further away. */
const SIZE = 0.37;
/** The saucer's middle and how far it tips over. */
const AT = { x: 116, y: 945 };
const TILT = 0.2;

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

/** The saucer after its landing, around 0,0, with whichever pieces have been found put back on. */
export function drawHulk(g: G, has: (id: PartId) => boolean) {
  drawFitted(g, has);
  if (has("dome")) drawCabin(g);
  else g.fillStyle(0x3b2a55).fillEllipse(-6, -13, 74, 13);
  if (has("seat")) g.fillStyle(0xe2445c).fillRoundedRect(-17, -29, 20, 20, 6);
  if (has("dome")) drawGlass(g);
  // Without its glass, only a few jagged bits are left round the edge
  else g.fillStyle(0x9fe6e0, 0.7).fillTriangle(-43, -12, -34, -14, -42, -27).fillTriangle(-36, -14, -27, -16, -31, -23).fillTriangle(31, -12, 22, -14, 29, -25).fillTriangle(23, -14, 15, -16, 19, -21);
  drawHull(g);
  // Scorch marks, a dent and a patch bolted over a hole
  g.fillStyle(0x4a3f5e, 0.45).fillEllipse(68, 2, 30, 12).fillEllipse(56, -4, 18, 8);
  g.fillStyle(0xd9a441).fillRoundedRect(8, -3, 21, 14, 2);
  g.fillStyle(0x7a5418);
  for (const [x, y] of [[10.5, -0.5], [26.5, -0.5], [10.5, 8.5], [26.5, 8.5]] as const) g.fillCircle(x, y, 1.3);
  // An open hatch with its wires hanging out
  g.fillStyle(0x2a2140).fillRoundedRect(-52, -4, 25, 15, 3);
}

/** A flying saucer that came down in the dunes. Nobody was hurt, and the crew is fixing it. */
export function drawCrash(g: G): (live: G, time: number) => void {
  // The furrow it ploughed on the way in
  g.fillStyle(SAND_DARK, 0.75).fillEllipse(AT.x + 6, AT.y + 26, 214, 34);

  g.save().translateCanvas(AT.x, AT.y).rotateCanvas(TILT);
  const found = foundParts();
  drawHulk(g, (id) => found.has(id));
  g.restore();
  for (const [i, color] of [0xff6b6b, 0x5fd0ff, 0xffe27a].entries()) {
    const from = on(-46 + i * 6, 4);
    drawTentacle(g, from, { x: from.x - 5 + i * 3, y: from.y + 15 }, { x: from.x + 3 + i * 4, y: from.y + 15 + i * 3 }, color, 2.6, 2.6);
  }

  // Sand piled over the edge that dug in
  for (const [color, down] of [[SAND_LIGHT, 0], [SAND, 5]] as const) {
    g.fillStyle(color).fillEllipse(AT.x + 52, AT.y + 38 + down, 132, 38).fillEllipse(AT.x + 88, AT.y + 35 + down, 60, 30).fillEllipse(AT.x - 14, AT.y + 40 + down, 70, 20);
  }
  // The hatch cover, stuck in the sand where it fell
  g.save().translateCanvas(164, 991).rotateCanvas(-0.45);
  g.fillStyle(STEEL.dark).fillRoundedRect(-11, -14, 24, 22, 3).fillStyle(STEEL.mid).fillRoundedRect(-13, -15, 24, 22, 3);
  g.restore();
  g.fillStyle(SAND).fillEllipse(164, 1001, 40, 11);
  // Toolbox
  g.lineStyle(2.4, 0x8f2438).strokeRoundedRect(127, 985, 14, 9, 3);
  g.fillStyle(0xe2445c).fillRoundedRect(119, 991, 30, 15, 2).fillStyle(0x8f2438).fillRect(119, 996, 30, 2);
  g.fillStyle(0xffe27a).fillRect(132, 995, 4, 4);

  for (const c of CREW) {
    drawTrunkUnder(g, c, SIZE, c.feet - c.y - 2);
    for (const side of [-1, 1, -0.55, 0.55, 0]) {
      drawTentacle(g, { x: c.x + side * 2.6, y: c.y + 4.5 }, { x: c.x + side * 5, y: c.y + 10 }, { x: c.x + side * 4.6, y: c.feet - Math.abs(side) * 2 }, COLORS.GLORP, 2.6, 1.2);
    }
  }

  const arm = (live: G, from: Vec, to: Vec, sag = 5) =>
    drawTentacle(live, from, { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 + sag }, to, COLORS.GLORP, 3, 2);
  const head = (live: G, { x, y }: Vec, lean: number) => {
    live.save().translateCanvas(x, y).rotateCanvas(lean).scaleCanvas(SIZE, SIZE);
    drawHead(live, null);
    // Hard hat
    live.scaleCanvas(SLIM, 1);
    live.fillStyle(0xffc531).slice(0, -9, 16, Math.PI, 0).fillPath().fillRoundedRect(-21, -11, 42, 5, 2.5);
    live.fillStyle(0xffe08a).fillRoundedRect(-3, -26, 6, 16, 3);
    live.restore();
  };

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

    const [wrencher, holder, welder, hammerer] = CREW;

    // Turning a bolt on the rim with a spanner
    const turn = Math.sin(s * 2.4) * 0.32;
    const bolt = on(-80, 7);
    const grip = { x: bolt.x + Math.cos(1.75 + turn) * 25, y: bolt.y + Math.sin(1.75 + turn) * 25 };
    live.lineStyle(4, STEEL.light).lineBetween(bolt.x, bolt.y, grip.x, grip.y);
    live.lineStyle(3.4, STEEL.light).strokeCircle(bolt.x, bolt.y, 4.6);
    head(live, wrencher, -0.06 + turn * 0.2);
    arm(live, { x: wrencher.x - 2, y: wrencher.y + 5 }, grip);
    arm(live, { x: wrencher.x, y: wrencher.y + 5 }, { x: grip.x + 1, y: grip.y - 7 }, 3);

    // Working out where the wires go, from the plans
    const nod = Math.sin(s * 0.9) * 0.09;
    head(live, holder, nod);
    const plan = { x: holder.x, y: holder.y + 15 };
    live.fillStyle(0x3f7fd0).fillRoundedRect(plan.x - 12, plan.y - 7, 24, 15, 1.5);
    live.lineStyle(1.1, 0xe4f1ff, 0.9).strokeEllipse(plan.x, plan.y + 1, 16, 5).beginPath().arc(plan.x, plan.y, 4, Math.PI, 0).strokePath();
    for (const side of [-1, 1]) arm(live, { x: holder.x + side * 2, y: holder.y + 5 }, { x: plan.x + side * 11, y: plan.y + 2 }, 2);

    // Welding the far edge, a few seconds at a time
    const seam = on(88, 0);
    const tip = { x: seam.x + 3, y: seam.y - 1 };
    const back = { x: welder.x - 9, y: welder.y + 10 };
    head(live, welder, -0.1);
    live.lineStyle(4, 0x4fb8a8).lineBetween(tip.x + (back.x - tip.x) * 0.45, tip.y + (back.y - tip.y) * 0.45, back.x, back.y);
    live.lineStyle(2.2, 0xd9a441).lineBetween(tip.x, tip.y, back.x, back.y);
    arm(live, { x: welder.x + 2, y: welder.y + 5 }, back, 6);
    if (s % 5 < 3.2) {
      live.fillStyle(0xbfeaff, 0.28 + 0.12 * Math.sin(s * 40)).fillCircle(tip.x, tip.y, 10).fillStyle(0xffffff).fillCircle(tip.x, tip.y, 2.4);
      for (let i = 0; i < 7; i++) {
        const t = (s * 1.9 + i * 0.37) % 1;
        const a = -Math.PI * (0.18 + ((i * 0.29) % 0.7));
        live.fillStyle(0xffd46b, 1 - t).fillCircle(tip.x + Math.cos(a) * 24 * t, tip.y + Math.sin(a) * 24 * t + 24 * t * t, 1.3);
      }
    }

    // Tapping out a dent, with a rest after every four taps
    const beat = (s * 1.6) % 6;
    const lift = beat < 4 ? Math.sin(Math.PI * (beat % 1)) ** 0.7 : 0.25;
    const hand = { x: hammerer.x + 13, y: hammerer.y + 8 - lift * 9 };
    const swing = 0.95 - lift * 1.7;
    const top = { x: hand.x + Math.cos(swing) * 15, y: hand.y + Math.sin(swing) * 15 };
    head(live, hammerer, 0.12 - lift * 0.1);
    live.lineStyle(2.8, SHAFT).lineBetween(hand.x, hand.y, top.x, top.y);
    const [ax, ay] = [-Math.sin(swing) * 6, Math.cos(swing) * 6];
    live.lineStyle(6, STEEL.light).lineBetween(top.x - ax, top.y - ay, top.x + ax, top.y + ay);
    arm(live, { x: hammerer.x + 2, y: hammerer.y + 5 }, hand, 3);
    arm(live, { x: hammerer.x - 2, y: hammerer.y + 5 }, { x: hammerer.x - 9, y: hammerer.y + 13 }, 2);
  };
}
