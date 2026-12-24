import Phaser from "phaser";
import { COAST, type Place } from "./earth.ts";
import { STEEL } from "./saucer.ts";

type G = Phaser.GameObjects.Graphics;
const V = (x: number, y: number) => new Phaser.Math.Vector2(x, y);
const RAD = Math.PI / 180;

/** Rough coastlines of what can be seen from above Baja. The west of North America is the fine one of the map. */
const LAND: ReadonlyArray<ReadonlyArray<Place>> = [
  [[-124, 47], [-128, 51], [-134, 57], [-140, 60], [-147, 61], [-152, 59], [-158, 56], [-164, 54], [-158, 58.5], [-162, 60], [-165, 62], [-161, 64.5], [-168, 66], [-162, 70], [-156, 71], [-141, 70], [-128, 70], [-115, 68], [-95, 68], [-94, 72], [-85, 69], [-81, 68], [-87, 64], [-94, 60], [-92, 57], [-85, 55], [-82, 53], [-80, 51], [-79, 55], [-77, 58], [-78, 62], [-73, 62], [-69, 59], [-65, 60], [-62, 57], [-56, 52], [-60, 50], [-66, 50], [-64, 47], [-61, 46], [-66, 44], [-70, 43], [-70, 41.5], [-74, 40], [-76, 37], [-76, 35], [-81, 31], [-80, 25], [-82, 26], [-83, 29.5], [-89, 30], [-94, 29], [-97, 27], [-97, 22], [-95, 18.5], [-91, 18.5], [-90, 21], [-87, 21], [-88, 16], [-83, 15], [-83, 10], [-79, 9], [-77, 8], [-80, 7], [-85, 10], [-88, 13], [-94, 16], [-99, 16.5], ...COAST[0]!.slice(1, -3).reverse()],
  ...COAST.slice(1),
  [[-125, 72], [-115, 76], [-95, 80], [-75, 83], [-62, 82], [-78, 76], [-80, 73], [-68, 70], [-62, 66], [-68, 62.5], [-74, 65], [-78, 70], [-90, 73], [-105, 69], [-117, 69.5]],
  [[-73, 78], [-60, 82], [-35, 83.5], [-18, 80], [-20, 74], [-25, 70], [-40, 65], [-43, 60], [-50, 62], [-54, 69], [-58, 75]],
  [[-84, 23.5], [-74, 21], [-68, 19], [-69, 17.5], [-77, 19.5]],
  [[-77, 8], [-72, 12], [-62, 10.5], [-52, 5], [-50, 0], [-44, -2.5], [-35, -6], [-39, -13], [-41, -22], [-48, -27], [-54, -34], [-62, -40], [-68, -51], [-74, -52], [-73, -37], [-70, -20], [-76, -14], [-81, -5], [-79, 1]],
];
/** The middle of the view, over the south of Baja. */
const OVER: Place = [-111, 24.6];
/** A place on a ball of radius 1 seen from above `OVER`. What is round the back is put on the edge. */
const onBall = ([lon, lat]: Place) => {
  const [east, north, up] = [(lon - OVER[0]) * RAD, lat * RAD, OVER[1] * RAD];
  const x = Math.cos(north) * Math.sin(east);
  const y = Math.cos(up) * Math.sin(north) - Math.sin(up) * Math.cos(north) * Math.cos(east);
  const near = Math.sin(up) * Math.sin(north) + Math.cos(up) * Math.cos(north) * Math.cos(east);
  const k = near < 0 ? 1 / Math.hypot(x, y) : 1;
  return V(x * k, -y * k);
};
const SHAPES = LAND.map((shore) => shore.map(onBall));
/** Streaks of cloud: where, how wide, and how many puffs. */
const CLOUDS = [[-0.62, -0.38, 0.34], [-0.45, 0.24, 0.42], [0.3, 0.42, 0.4], [0.5, -0.2, 0.3], [-0.1, -0.68, 0.36], [0.02, 0.7, 0.3], [-0.2, 0.09, 0.09], [0.13, -0.07, 0.08]] as const;

/** Earth from right above Baja, at any distance: the middle of it is where the saucer is going. */
export function drawGlobe(g: G, x: number, y: number, r: number) {
  g.fillStyle(0x7fc4ff, 0.1).fillCircle(x, y, r * 1.09).fillStyle(0x9fd6ff, 0.18).fillCircle(x, y, r * 1.04);
  g.fillStyle(0x2f7fd6).fillCircle(x, y, r);
  for (const shape of SHAPES) {
    const shore = shape.map((p) => V(x + p.x * r, y + p.y * r));
    g.fillStyle(0x59b368).fillPoints(shore, true).lineStyle(Math.min(5, r * 0.004), 0xe3cf94).strokePoints(shore, true);
  }
  for (const [cx, cy, w] of CLOUDS) {
    g.fillStyle(0xffffff, 0.8);
    for (const [dx, dy, k] of [[0, 0, 1], [-0.34, 0.07, 0.6], [0.3, -0.06, 0.7]] as const) g.fillEllipse(x + (cx + dx * w) * r, y + (cy + dy * w) * r, w * k * r, w * k * r * 0.2);
  }
}

/** Air burning around something about 92 wide each way that falls toward the angle `way`. `heat` goes from 0 to 1. */
export function drawHeat(g: G, time: number, way: number, heat: number) {
  if (heat <= 0) return;
  const s = time / 1000;
  g.save().rotateCanvas(way);
  for (const [color, wide, long, alpha] of [[0xf4511e, 112, 330, 0.5], [0xff9a2a, 94, 235, 0.7], [0xffe27a, 74, 140, 0.8]] as const) {
    // Round in front, and a ragged tail behind
    const w = wide * (0.55 + 0.45 * heat);
    const front = Array.from({ length: 17 }, (_, i) => V(Math.cos((i / 16 - 0.5) * Math.PI) * w * 0.86, Math.sin((i / 16 - 0.5) * Math.PI) * w));
    const tail = Array.from({ length: 9 }, (_, i) => {
      const side = 1 - i / 4;
      const reach = i % 2 ? 0.45 : 1 - 0.55 * Math.abs(side);
      return V(-long * heat * reach * (0.85 + 0.15 * Math.sin(s * 23 + i * 2.6)), side * w * 0.86);
    });
    g.fillStyle(color, alpha * heat).fillPoints([...front, ...tail], true);
  }
  // Streaks of air going past
  g.lineStyle(3, 0xfff3c8, 0.6 * heat);
  for (let i = 0; i < 8; i++) {
    const back = ((s * 2.6 + i * 0.37) % 1) * 420;
    const y = (i - 3.5) * 36;
    g.lineBetween(60 - back, y, 60 - back - 60, y);
  }
  g.restore();
}

/** What the wreck would see: the desert behind the crew, and its own broken edge in front of them. */
export function drawLookBack(g: G, front: G) {
  const sky = [0x24123f, 0x9a4a3a] as const;
  g.fillGradientStyle(sky[0], sky[0], sky[1], sky[1], 1).fillRect(0, 0, 600, 1100);
  const rng = new Phaser.Math.RandomDataGenerator(["look back"]);
  for (let i = 0; i < 70; i++) g.fillStyle(0xffffff, rng.realInRange(0.3, 0.8)).fillCircle(rng.between(0, 600), rng.between(0, 480), rng.realInRange(0.7, 1.8));
  g.fillStyle(0x6b3040);
  for (const [x, w, h] of [[120, 190, 130], [400, 110, 190], [545, 170, 100]] as const) g.fillPoints([V(x - w / 2, 660), V(x - w * 0.4, 660 - h), V(x + w * 0.4, 660 - h), V(x + w / 2, 660)], true);
  g.fillStyle(0x7d3f3a).fillEllipse(110, 700, 760, 170).fillStyle(0x8a4a3c).fillEllipse(520, 740, 800, 190);
  g.fillStyle(0x6e3630).fillEllipse(300, 1010, 1300, 560);
  g.fillStyle(0x7d4238, 0.7).fillEllipse(180, 800, 420, 26).fillEllipse(470, 850, 340, 22).fillEllipse(260, 930, 520, 30);
  // The rim, dented and scorched
  front.fillStyle(STEEL.dark).fillEllipse(300, 1130, 940, 250).fillStyle(STEEL.mid).fillEllipse(300, 1142, 940, 244).fillStyle(STEEL.light, 0.7).fillEllipse(250, 1050, 420, 20);
  front.fillStyle(0x4a3f5e, 0.5).fillEllipse(470, 1062, 180, 46).fillEllipse(410, 1042, 90, 26);
  front.lineStyle(4, STEEL.dark, 0.8).lineBetween(150, 1032, 128, 1100).lineBetween(400, 1026, 418, 1100);
  // What is left of its glass
  front.fillStyle(0x9fe6e0, 0.6).fillTriangle(40, 1062, 88, 1044, 58, 985).fillTriangle(96, 1043, 128, 1036, 118, 1003).fillTriangle(560, 1062, 512, 1044, 548, 1000);
}
