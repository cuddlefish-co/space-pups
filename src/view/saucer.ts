import Phaser from "phaser";
import { drawHead } from "./PupView.ts";
import { drawTentacle } from "./tentacle.ts";
import { COLORS } from "./theme.ts";

type G = Phaser.GameObjects.Graphics;

export const STEEL = { mid: 0xa9b0cf, dark: 0x6a7099, light: 0xd6dcf2 };

/** The glass dome, around the middle of the saucer. */
const DOME = { x: -6, y: -10, r: 37 };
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
const SIZE = 0.38;
/** Everyone, when there is somewhere to go: two more at the back. */
export const FULL_CREW = [
  { x: -16, y: -35, beat: 1.1, visor: false },
  { x: 5, y: -35, beat: 3.3, visor: false },
  { x: -26.5, y: -25, beat: 0, visor: false },
  { x: 14.5, y: -25, beat: 2.1, visor: false },
  { x: -6, y: -25, beat: 4.2, visor: true },
] as const;

/** The same saucer as the one that came down in the desert, in one piece and with its pups inside. Drawn around 0,0. */
export function drawWholeSaucer(g: G, time: number, crew: ReadonlyArray<{ x: number; y: number; beat: number; visor: boolean }> = ABOARD) {
  const s = time / 1000;
  drawCabin(g);
  for (const { x, y, beat, visor } of crew) {
    const up = Math.sin(s * 1.8 + beat) * 0.7;
    // Tentacles curl down to the floor, all of them inside the glass
    for (const side of [-1, 1, -0.4, 0.4]) {
      const sway = Math.sin(s * 1.5 + beat + side * 2) * 0.7;
      drawTentacle(g, { x: x + side * 4, y: y + up + 3 }, { x: x + side * 8.5 + sway, y: y + up + 7 }, { x: x + side * 7 + sway, y: -15.5 }, COLORS.GLORP, 4.4, 2);
    }
    g.save().translateCanvas(x, y + up).rotateCanvas(Math.sin(s * 0.9 + beat) * 0.06).scaleCanvas(SIZE, SIZE);
    drawHead(g, null, false, visor ? "none" : "open");
    if (visor) drawVisor(g);
    g.restore();
  }
  drawGlass(g, 0.12);
  drawHull(g);
  // The hatch is shut
  g.lineStyle(1.3, STEEL.dark, 0.9).strokeRoundedRect(-52, -4, 25, 13, 3);
  g.fillStyle(STEEL.dark).fillCircle(-31, 2.5, 1.3);
  LIGHTS.forEach((x, i) => {
    const lit = Math.sin(s * 2 + i * 1.6) > -0.2;
    if (lit) g.fillStyle(0x8dff9a, 0.25).fillCircle(x, 4, 7);
    g.fillStyle(lit ? 0xc9ffcf : 0x3f5a55).fillCircle(x, 4, 3);
  });
}

/** A gold band with fine slats that wraps right round the eyes and past the ears, on a head around 0,0. */
export function drawVisor(g: G) {
  g.fillStyle(0x3a2c14).fillRoundedRect(-23, -8.5, 46, 14, 5);
  g.fillStyle(0xf0c04a).fillRoundedRect(-22, -7.5, 44, 12, 4.4);
  // Thin dark gaps between the slats, so that it doesn't look like teeth
  g.fillStyle(0x7a5416);
  for (let x = -15; x <= 15; x += 3.75) g.fillRect(x - 0.6, -4.2, 1.2, 7);
  g.fillStyle(0xfff0b8).fillRoundedRect(-19, -6.8, 38, 1.9, 0.9);
  g.fillStyle(0xc9d2ea).fillCircle(-21, -1.5, 3.4).fillCircle(21, -1.5, 3.4);
}
