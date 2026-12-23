import Phaser from "phaser";
import type { OutfitId } from "../core/shop.ts";
import { WORLD } from "../core/rules.ts";
import type { Vec } from "../core/types.ts";
import { type Eyes, STAND, drawHead, drawOutfit, drawTrunkUnder } from "./PupView.ts";
import { drawBigShip, drawMoon, drawWreck } from "./bigShip.ts";
import { drawHelmet } from "./helmet.ts";
import { STEEL } from "./saucer.ts";
import { drawTentacle } from "./tentacle.ts";
import { COLORS } from "./theme.ts";

type G = Phaser.GameObjects.Graphics;

/** How large a head is drawn next to the rest of a pup. */
const HEAD = 0.78;

/** One of the big ship's pilots, standing on the moon in a helmet. Says where the middle of its head is. */
function drawPilot(g: G, { x, feet, scale, wearing, eyes = "open", facing = 0, lean = 0 }: { x: number; feet: number; scale: number; wearing: OutfitId; eyes?: Eyes; facing?: number; lean?: number }): Vec {
  const size = scale / HEAD;
  const at = { x: x + lean * 22 * size, y: feet - STAND * size };
  drawTrunkUnder(g, at, scale);
  for (const side of [-1, 1, -0.6, 0.6, -0.2, 0.2]) {
    const root = { x: at.x + side * 6 * size, y: at.y + (10 - Math.abs(side) * 2) * size };
    const foot = { x: x + side * 10 * size, y: feet };
    drawTentacle(g, root, { x: (root.x + foot.x) / 2 + side * 4 * size, y: (root.y + foot.y) / 2 }, foot, COLORS.PUPS[0]!, 5.4 * size, 2.4 * size, false, COLORS.GLORP);
  }
  g.save().translateCanvas(at.x, at.y).rotateCanvas(lean * 0.5).scaleCanvas(scale, scale);
  drawHead(g, null, false, eyes, facing);
  drawOutfit(g, wearing, 0, facing);
  drawHelmet(g, 0, -4, 26.5);
  g.restore();
  return at;
}

/** Bare ground under a black sky, lit from the right. `round` is how much the horizon curves. */
function drawPlain(g: G, horizon: number, round: number) {
  const edge = Array.from({ length: 61 }, (_, i) => new Phaser.Math.Vector2(i * 10, horizon + (i * 10 - 146) ** 2 / (2 * round)));
  g.fillStyle(0xb9bbcd).fillPoints([...edge, new Phaser.Math.Vector2(600, 400), new Phaser.Math.Vector2(0, 400)], true);
  // Paler close by, with craters that get flatter and closer together towards the horizon
  g.fillStyle(0xc9cbda).fillEllipse(130, 168, 420, 74);
  for (const [x, down, w] of [[24, 9, 30], [92, 5, 18], [205, 7, 24], [262, 15, 38], [66, 24, 40], [180, 27, 30], [8, 52, 56], [236, 48, 52], [128, 62, 44], [286, 70, 50]] as const) {
    const y = horizon + down + ((x - 146) ** 2) / (2 * round);
    const tall = w * (0.14 + down * 0.0022);
    g.fillStyle(0xdcdee9).fillEllipse(x - 1, y + 1.2, w, tall).fillStyle(0x8d90a8).fillEllipse(x, y, w * 0.92, tall * 0.86).fillStyle(0xa9abc0).fillEllipse(x - w * 0.07, y + tall * 0.12, w * 0.74, tall * 0.56);
  }
}

/** The wreck far off, no bigger than a toy, with a thread of smoke. */
function drawFarShip(g: G, x: number, y: number, scale: number) {
  g.fillStyle(0x4d4f68, 0.6).fillEllipse(x - 90 * scale, y + 92 * scale, 520 * scale, 40 * scale);
  g.save().translateCanvas(x, y).rotateCanvas(0.13).scaleCanvas(scale, scale);
  drawBigShip(g, 700, { faces: 0, bent: true, idle: true, escape: 1, hatch: 1, legs: 1 });
  g.restore();
  for (let i = 0; i < 6; i++) g.fillStyle(0x8f8aa6, 0.3 - i * 0.04).fillCircle(x - 80 * scale + i * i * 0.8, y - 110 * scale - i * 6, 2.5 + i * 1.1);
}

/** The long shadow of someone standing at `x`, falling away to the left. */
function drawShadow(g: G, x: number, feet: number, long = 74) {
  g.fillStyle(0x7b7e96);
  g.fillPoints([[14, -2], [14, 3], [-long, 1], [-long, -8]].map(([dx, dy]) => new Phaser.Math.Vector2(x + dx!, feet + dy!)), true);
  g.fillEllipse(x, feet + 0.5, 30, 6).fillEllipse(x - long - 10, feet - 4, 46, 14);
}

const TALL = 1.28;
/** The three of them like astronauts posing for a photograph. */
function drawPose(g: G, places: ReadonlyArray<{ x: number; feet: number; wearing: OutfitId; facing?: number }>) {
  for (const { x, feet } of places) drawShadow(g, x, feet);
  for (const { x, feet, wearing, facing } of places) drawPilot(g, { x, feet, scale: TALL, wearing, facing });
}

/** Pictures for the card of Deep Space Nyan, about 300 by 150: how the story of the crash ends. */
export const COVERS = {
  /** Side by side, with the ship on the horizon between two of them. */
  lineup(g: G) {
    drawPlain(g, 64, 1500);
    drawFarShip(g, 189, 58, 0.07);
    drawPose(g, [{ x: 48, feet: 141, wearing: "db9000" }, { x: 134, feet: 144, wearing: "vulpine" }, { x: 242, feet: 141, wearing: "forge" }]);
  },
  /** The car they hit stands behind them, and the ship is a long way off. */
  roadster(g: G) {
    drawPlain(g, 60, 1500);
    drawFarShip(g, 196, 54, 0.055);
    g.fillStyle(0x3b3d55, 0.6).fillEllipse(128, 101, 140, 13);
    g.save().translateCanvas(142, 80).rotateCanvas(Math.PI + 0.06).scaleCanvas(0.78, 0.78);
    drawWreck(g);
    g.restore();
    drawPose(g, [{ x: 142, feet: 135, wearing: "forge" }, { x: 48, feet: 143, wearing: "vulpine" }, { x: 238, feet: 143, wearing: "db9000" }]);
  },
  /** Close together on a small round moon, with home far above them. */
  earthrise(g: G) {
    drawPlain(g, 84, 330);
    g.fillStyle(0x7fc4ff, 0.12).fillCircle(252, 30, 25).fillStyle(0x2f7fd6).fillCircle(252, 30, 20);
    g.fillStyle(0x59b368).fillEllipse(246, 24, 15, 10).fillEllipse(259, 36, 12, 9).fillEllipse(243, 38, 8, 5);
    g.fillStyle(0xffffff, 0.85).fillEllipse(253, 17, 17, 4).fillEllipse(262, 27, 13, 3).fillEllipse(246, 32, 14, 3).fillEllipse(254, 45, 13, 3.4);
    g.fillStyle(0x0a0a2e, 0.35).slice(252, 30, 20, Math.PI * 0.5, Math.PI * 1.5).fillPath();
    drawFarShip(g, 245, 93, 0.075);
    drawPose(g, [{ x: 42, feet: 138, wearing: "vulpine", facing: 1 }, { x: 160, feet: 138, wearing: "db9000", facing: -1 }, { x: 101, feet: 146, wearing: "forge" }]);
  },
};
/** The one in use. The gallery shows them all. */
export const COVER: keyof typeof COVERS = "lineup";

/** The ground the car lies on, at the bottom of the page. */
export function drawMoonGround(g: G) {
  g.save().translateCanvas(165, 1806);
  drawMoon(g);
  g.restore();
}

const CAR = { x: 164, y: 968 };
/** Where each of them stands, which way it swings its pole, and how far apart their blows come. */
const HITTERS = [
  { x: 150, feet: 952, side: 1, wearing: "forge", late: 0.37, down: 0.15 },
  { x: 44, feet: 1006, side: 1, wearing: "vulpine", late: 0, down: -0.32 },
  { x: 288, feet: 1004, side: -1, wearing: "db9000", late: 0.68, down: -0.32 },
] as const;
/** How long the pole is. */
const POLE = 56;
const SCALE = 0.62;

/** The pilots round what is left of the car, letting it know what they think of it. */
export function drawGrudge(g: G, time: number) {
  const s = time / 1000;
  const blows = HITTERS.map(({ late }) => {
    // Up slowly, down fast, and a short stop where it lands
    const t = (s / 1.15 + late) % 1;
    const up = t < 0.55 ? Phaser.Math.Easing.Sine.InOut(t / 0.55) : t < 0.68 ? 1 - ((t - 0.55) / 0.13) ** 2 : 0;
    return { up, since: t > 0.68 ? (t - 0.68) / 0.32 : -1 };
  });
  const pilot = (i: number) => {
    const { x, feet, side, wearing, down } = HITTERS[i]!;
    const { up } = blows[i]!;
    const head = drawPilot(g, { x, feet, scale: SCALE, wearing, eyes: "angry", facing: side, lean: side * (0.2 - up * 0.34) });
    // From straight ahead to back over its head
    const angle = down - up * 1.95;
    const hand = { x: head.x + side * (15 - up * 5), y: head.y + 15 - up * 17 };
    const [cos, sin] = [Math.cos(angle) * side, Math.sin(angle)];
    const [end, tip] = [{ x: hand.x - cos * 9, y: hand.y - sin * 9 }, { x: hand.x + cos * POLE, y: hand.y + sin * POLE }];
    g.lineStyle(5, STEEL.dark).lineBetween(end.x, end.y, tip.x, tip.y).lineStyle(2.6, 0xe6e9f7).lineBetween(end.x, end.y - 0.6, tip.x, tip.y - 0.6);
    for (const [k, along] of [[-1, 0], [1, 8]] as const) {
      const from = { x: head.x + k * 4, y: head.y + 14 };
      const to = { x: hand.x + cos * along, y: hand.y + sin * along };
      drawTentacle(g, from, { x: (from.x + to.x) / 2 + side * 5, y: Math.max(from.y, to.y) + 3 }, to, COLORS.PUPS[0]!, 4.6, 3.2, false, COLORS.GLORP);
    }
    return tip;
  };
  const tips: Vec[] = [];
  tips[0] = pilot(0);
  // It jumps a little at every blow
  const jolt = Math.max(0, ...blows.map(({ since }) => (since < 0 ? 0 : 1 - since * 4)));
  g.fillStyle(0x7d8098, 0.55).fillEllipse(CAR.x, CAR.y + 34, 176, 16);
  g.save().translateCanvas(CAR.x, CAR.y - jolt * 2.5).rotateCanvas(Math.PI + 0.06 + Math.sin(s * 40) * 0.02 * jolt).scaleCanvas(0.98, 0.98);
  drawWreck(g);
  g.restore();
  for (let i = 0; i < 4; i++) {
    const t = (s * 0.14 + i / 4) % 1;
    g.fillStyle(0x6d667e, 0.34 * Math.sin(Math.PI * t)).fillCircle(CAR.x + 34 + t * 18 + Math.sin(s + i * 2) * 4, CAR.y - 24 - t * 66, 4 + t * 10);
  }
  tips[1] = pilot(1);
  tips[2] = pilot(2);
  blows.forEach(({ since }, i) => {
    if (since < 0 || since > 0.6) return;
    const { x, y } = tips[i]!;
    g.lineStyle(2.4, 0xffe27a, 1 - since / 0.6);
    for (let k = 0; k < 7; k++) {
      const a = -Math.PI * (k / 6);
      const [near, far] = [5 + since * 14, 10 + since * 32];
      g.lineBetween(x + Math.cos(a) * near, y + Math.sin(a) * near, x + Math.cos(a) * far, y + Math.sin(a) * far);
    }
  });
}

/** How far the ground of a level falls away from the middle to the sides. */
const BULGE = 16;
const floorAt = (x: number) => WORLD.GROUND_Y - 15 + BULGE * ((x - WORLD.WIDTH / 2) / (WORLD.WIDTH / 2)) ** 2;

/** The ground of a level on the moon: gently curved, with everyone standing on the near side of the horizon. */
export function drawMoonFloor(g: G) {
  const from = (down: number) => [...Array.from({ length: 71 }, (_, i) => new Phaser.Math.Vector2(i * 10 - 50, floorAt(i * 10 - 50) + down)), new Phaser.Math.Vector2(650, 1160), new Phaser.Math.Vector2(-50, 1160)];
  g.fillStyle(0xdcdee9).fillPoints(from(0), true).fillStyle(0xb9bbcd).fillPoints(from(2.5), true);
  for (const [x, down, w] of [[36, 13, 44], [122, 27, 56], [196, 9, 26], [232, 33, 40], [318, 36, 60], [402, 26, 34], [452, 12, 30], [498, 33, 58], [566, 17, 40]] as const) {
    const [y, tall] = [floorAt(x) + down, w * 0.17];
    g.fillStyle(0xd3d5e2).fillEllipse(x - 1, y + 1.2, w, tall).fillStyle(0x9497ae).fillEllipse(x, y, w * 0.92, tall * 0.86).fillStyle(0xa9abc0).fillEllipse(x - w * 0.05, y + tall * 0.12, w * 0.76, tall * 0.58);
  }
}

/** What is left of the car, small and still smoking on a rise in the corner, behind whoever works the launcher. */
export function drawSmoulder(g: G): (live: G, time: number) => void {
  const [x, y] = [54, 984];
  g.fillStyle(0x8d90a8).fillEllipse(24, 1074, 290, 150).fillStyle(0x7d8098).fillEllipse(24, 1077, 286, 150);
  g.fillStyle(0x6c6f87).fillEllipse(112, 1030, 30, 8).fillEllipse(12, 1024, 24, 6).fillEllipse(56, 1003, 78, 7);
  g.save().translateCanvas(x, y).rotateCanvas(Math.PI + 0.1).scaleCanvas(0.48, 0.48);
  drawWreck(g);
  g.restore();
  return (live, time) => {
    const s = time / 1000;
    for (let i = 0; i < 5; i++) {
      const t = (s * 0.12 + i / 5) % 1;
      live.fillStyle(0x8f8aa6, 0.34 * Math.sin(Math.PI * t)).fillCircle(x + 6 + t * 12 + Math.sin(s + i * 2) * 3, y - 12 - t * 62, 2.5 + t * 8);
    }
  };
}
