import Phaser from "phaser";
import { HEAD, drawFigure, tall } from "./figure.ts";
import { DOME, drawGlue } from "./glass.ts";
import { drawHead, drawOutfit } from "./PupView.ts";
import type { Vec } from "../core/types.ts";

type G = Phaser.GameObjects.Graphics;

export const STEEL = { mid: 0xa9b0cf, dark: 0x6a7099, light: 0xd6dcf2 };

/** Where the lights sit along the rim. */
export const LIGHTS = [-76, -14, 44, 78] as const;

/** The dark inside of the dome. Whoever is on board goes between this and the glass. */
export function drawCabin(g: G) {
  g.fillStyle(0x3b2a55).slice(DOME.x, DOME.y, DOME.r, Math.PI, 0).fillPath();
}

/** The dome itself. `thick` is how much of the view the glass takes. */
export function drawGlass(g: G, thick = 0.32) {
  const { x, y, r } = DOME;
  g.fillStyle(0x9fe6e0, thick).slice(x, y, r, Math.PI, 0).fillPath();
  g.lineStyle(2, 0xd8fffb, 0.7).beginPath().arc(x, y, r, Math.PI, 0).strokePath();
  g.lineStyle(3, 0xffffff, 0.45).beginPath().arc(x, y, r - 8, Math.PI * 1.12, Math.PI * 1.36).strokePath();
}

/** A dark underside, the wide rim, and a shine along the top. */
export function drawHull(g: G) {
  g.fillStyle(STEEL.dark).fillEllipse(0, 9, 118, 38);
  g.fillStyle(STEEL.dark).fillEllipse(0, 3, 184, 35);
  g.fillStyle(STEEL.mid).fillEllipse(0, -1, 184, 32);
  g.fillStyle(STEEL.light, 0.75).fillEllipse(-8, -8, 124, 12);
  g.lineStyle(1.3, STEEL.dark, 0.8).lineBetween(-60, -11, -66, 10).lineBetween(58, -11, 66, 10);
}

/** Pups sitting in the dome: where each head is, and how it bobs. */
const ABOARD = [
  { x: -25.5, y: -28.5, beat: 0, visor: false },
  { x: 13.5, y: -28.5, beat: 2.1, visor: false },
  { x: -6, y: -32, beat: 4.2, visor: true },
] as const;
const SIZE = 0.37;
/** Who can be seen through the glass in the story. The two others are below deck. */
export const AT_WINDOW = [
  { x: -26.5, y: -25, beat: 0 },
  { x: 14.5, y: -25, beat: 2.1 },
  { x: -6, y: -25, beat: 4.2 },
] as const;

type Aboard = ReadonlyArray<{ x: number; y: number; beat: number; visor?: boolean }>;

/** Those who can be seen in the dome. Draw the cabin before them, and the glass after. */
export function drawAboard(g: G, time: number, crew: Aboard) {
  const s = time / 1000;
  for (const { x, y, beat, visor } of crew) {
    const up = Math.sin(s * 1.8 + beat) * 0.7;
    // They stand on a floor below the rim
    drawFigure(g, { middle: { x, y: y + up }, size: SIZE / HEAD, feet: { x, y: y + tall(SIZE / HEAD) } });
    g.save().translateCanvas(x, y + up).rotateCanvas(Math.sin(s * 0.9 + beat) * 0.06).scaleCanvas(SIZE, SIZE);
    drawHead(g, null, false, visor ? "none" : "open");
    if (visor) drawOutfit(g, "forge", 0);
    g.restore();
  }
}

/** The same saucer as the one that came down in the desert, in one piece and with its pups inside. Drawn around 0,0. `hatch` is how far it is open, from 0 to 1, and `glued` is for a dome that was broken once. */
export function drawWholeSaucer(g: G, time: number, crew: Aboard = ABOARD, { hatch = 0, glued = false } = {}) {
  const s = time / 1000;
  drawCabin(g);
  drawAboard(g, time, crew);
  drawGlass(g, 0.12);
  if (glued) {
    g.save().translateCanvas(DOME.x, DOME.y);
    drawGlue(g);
    g.restore();
  }
  drawHull(g);
  g.lineStyle(1.3, STEEL.dark, 0.9).strokeRoundedRect(-52, -4, 25, 13, 3);
  if (hatch) g.fillStyle(0xffe9a8).fillRoundedRect(-52, -4, 25 * hatch, 13, 3);
  else g.fillStyle(STEEL.dark).fillCircle(-31, 2.5, 1.3);
  LIGHTS.forEach((x, i) => {
    const lit = Math.sin(s * 2 + i * 1.6) > -0.2;
    if (lit) g.fillStyle(0x8dff9a, 0.25).fillCircle(x, 4, 7);
    g.fillStyle(lit ? 0xc9ffcf : 0x3f5a55).fillCircle(x, 4, 3);
  });
}

/** The bottom of the open hatch, from the middle of the saucer. The ramp comes out there. */
export const HATCH: Vec = { x: -39.5, y: 9 };
/** The ramp from the hatch to the ground, `out` of the way there. `size` is that of the ship. */
export function drawRamp(g: G, top: Vec, foot: Vec, size: number, out: number) {
  if (out <= 0) return;
  const at = (k: number): Vec => ({ x: top.x + (foot.x - top.x) * k, y: top.y + (foot.y - top.y) * k });
  const end = at(out);
  const board = (color: number, more: number, thick: number) =>
    g.fillStyle(color).fillPoints([[top.x - (11 + more) * size, top.y], [top.x + (10 + more) * size, top.y], [end.x + (12 + more) * size, end.y + thick], [end.x - (12 + more) * size, end.y + thick]].map(([x, y]) => new Phaser.Math.Vector2(x, y)), true);
  board(STEEL.dark, 2, 4);
  board(STEEL.mid, 0, 0);
  g.lineStyle(2, STEEL.dark);
  for (let i = 1; i < 6; i++) {
    const { x, y } = at((out * i) / 6);
    g.lineBetween(x - 10.5 * size, y, x + 10 * size, y);
  }
}
