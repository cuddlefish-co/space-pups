import Phaser from "phaser";
import type { Vec } from "../core/types.ts";
import { drawWholeSaucer } from "./saucer.ts";

type G = Phaser.GameObjects.Graphics;

/** The rings of the planet, from the outside in. */
const RAINBOW = [0xff3b3b, 0xff9a1f, 0xffee33, 0x46e83c, 0x2aa5ff, 0x7a4dff];

const PLANET = { x: 150, y: 905, r: 66, tilt: -0.32 };
/** Radius of the outermost ring, how thick each one is, and how flat they look from here. */
const RING = { outer: 142, thick: 9, flat: 0.27 };

/** A planet with rainbow rings: their far side, then the planet, then their near side. */
export function drawPlanet(g: G) {
  const { x, y, r, tilt } = PLANET;
  g.save().translateCanvas(x, y).rotateCanvas(tilt);
  const half = (from: number) => RAINBOW.forEach((color, i) => {
    const at = RING.outer - (i + 0.5) * RING.thick;
    g.lineStyle(RING.thick + 0.6, color, 0.92).strokePoints(Array.from({ length: 49 }, (_, k) => {
      // A touch over half way, so the two halves meet.
      const a = from - 0.02 + ((Math.PI + 0.04) * k) / 48;
      return new Phaser.Math.Vector2(Math.cos(a) * at, Math.sin(a) * at * RING.flat);
    }));
  });
  half(Math.PI);
  g.fillStyle(0x5a3f9e).fillCircle(0, 0, r);
  // Bands of cloud, each as wide as the planet is there
  for (const [at, thick, color] of [[-0.62, 9, 0x7a5cc4], [-0.28, 13, 0x9474dc], [0.14, 8, 0x7a5cc4], [0.52, 12, 0x46307f]] as const) {
    g.fillStyle(color, 0.8).fillEllipse(0, at * r, 2 * r * Math.sqrt(1 - at * at) - 3, thick);
  }
  g.fillStyle(0xf3b6e4, 0.85).fillEllipse(-22, -19, 22, 9);
  g.fillStyle(0xffffff, 0.14).fillCircle(-r * 0.34, -r * 0.4, r * 0.42);
  half(0);
  g.restore();
}

/** Wanders about without ever quite repeating itself, inside a box. */
const wander = (t: number, seed: number, from: Vec, to: Vec): Vec => {
  const u = 0.5 + 0.3 * Math.sin(t * 0.37 + seed) + 0.2 * Math.sin(t * 0.83 + seed * 2.3);
  const v = 0.5 + 0.3 * Math.sin(t * 0.29 + seed * 1.7) + 0.2 * Math.sin(t * 0.71 + seed * 0.6);
  return { x: from.x + (to.x - from.x) * u, y: from.y + (to.y - from.y) * v };
};

/** A ginger cat whose body is a slice of buttered toast, adrift far off and slowly turning head over heels. */
export function drawCat(g: G, time: number, right: number) {
  const s = time / 1000;
  const { x, y } = wander(s * 0.45, 4, { x: 60, y: 620 }, { x: right - 60, y: 800 });
  g.save().translateCanvas(x, y).rotateCanvas((s * Math.PI * 2) / 26).scaleCanvas(1.2, 1.2);
  const [FUR, STRIPE, CREAM] = [0xe8934a, 0xb9622a, 0xffe2bd];
  // Paws paddling slowly
  [-17, -7, 6, 16].forEach((at, i) => {
    const step = Math.sin(s * 1.6 + i * 1.6) * 1.5;
    g.fillStyle(FUR).fillRoundedRect(at - 4 + step, 12, 8, 12, 4).fillStyle(CREAM).fillRoundedRect(at - 4 + step, 19, 8, 5, 2.5);
  });
  // A slice of bread on its side: square at the bottom, with the two bulges of its crust at the back
  const slice = (color: number, less: number) => {
    g.fillStyle(color).fillRoundedRect(-22 + less, -19 + less, 46 - less * 2, 38 - less * 2, 5);
    for (const side of [-1, 1]) g.fillEllipse(-20, side * 10.5, 18 - less * 2, 23 - less * 2);
  };
  slice(0x9a5a22, 0);
  slice(0xf0bf74, 3);
  g.fillStyle(0xd99a4c, 0.75);
  for (const [cx, cy, r] of [[-19, -9, 1.7], [-12, 11, 1.4], [-21, 7, 1.3], [-4, -12, 1.5], [2, 12, 1.6], [-9, -3, 1.1]] as const) g.fillCircle(cx, cy, r);
  // Butter, starting to melt
  g.fillStyle(0xffe27a, 0.85).fillEllipse(-7, 2, 21, 17).fillRoundedRect(-13, 4, 6, 10, 3);
  g.fillStyle(0xfff3b0).fillRoundedRect(-13, -4, 11, 10, 2).fillStyle(0xffffff, 0.7).fillRect(-11.5, -2.5, 5, 1.8);
  // Head
  for (const side of [-1, 1]) {
    g.fillStyle(FUR).fillTriangle(23 + side * 13, -3, 23 + side * 3, -11, 23 + side * 12, -20);
    g.fillStyle(0xffb3a0).fillTriangle(23 + side * 11, -7, 23 + side * 6, -10.5, 23 + side * 10.7, -16);
  }
  g.fillStyle(STRIPE).fillEllipse(23, 0, 31, 26).fillStyle(FUR).fillEllipse(23, 0, 29, 24);
  g.fillStyle(STRIPE);
  for (const at of [-4.5, 0, 4.5]) g.fillRoundedRect(23 + at - 1, -11, 2, at ? 4.5 : 6.5, 1);
  g.fillStyle(CREAM).fillEllipse(23, 5.5, 15, 10);
  g.fillStyle(0x1d1410).fillCircle(16.5, -1, 2.3).fillCircle(29.5, -1, 2.3).fillStyle(0xffffff).fillCircle(15.8, -1.8, 0.8).fillCircle(28.8, -1.8, 0.8);
  g.fillStyle(0xd9566a).fillTriangle(21, 2.6, 25, 2.6, 23, 4.8);
  g.lineStyle(1.2, 0x4a2a18);
  for (const side of [-1, 1]) {
    g.beginPath().arc(23 + side * 2.1, 5.2, 2.1, 0, Math.PI).strokePath();
    for (const dy of [0, 3]) g.lineBetween(23 + side * 9, 4 + dy, 23 + side * 17, 2.5 + dy * 1.6);
  }
  g.restore();
}

/** The saucer from the desert, before its bad landing, drifting about. */
export function drawSaucer(g: G, time: number, right: number) {
  const s = time / 1000;
  const at = (t: number) => wander(t * 0.8, 1, { x: 122, y: 390 }, { x: right - 122, y: 580 });
  const { x, y } = at(s);
  const lean = Phaser.Math.Clamp((at(s + 0.1).x - x) * 0.03, -0.14, 0.14);
  g.save().translateCanvas(x, y + Math.sin(s * 2.1) * 3).rotateCanvas(lean).scaleCanvas(1.25, 1.25);
  drawWholeSaucer(g, time);
  g.restore();
}
