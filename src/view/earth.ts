import Phaser from "phaser";
import type { Vec } from "../core/types.ts";

type G = Phaser.GameObjects.Graphics;
export type Place = readonly [number, number];

/** How many saucers left the ship before it crashed. */
export const SAUCERS = 12;

/** The coast from California to the south of Mexico, around both sides of Baja, as longitude and latitude. It is closed far inland. */
export const COAST: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [
    [-125, 45], [-124, 40], [-122, 36.8], [-120.6, 34.6], [-119.2, 34.1], [-118.5, 34], [-118.4, 33.7], [-117.9, 33.6], [-117.3, 33], [-117.1, 32.5], [-116.7, 31.9], [-116.6, 31.6], [-116.3, 31], [-116, 30.4], [-115.7, 30.2], [-115.1, 29.8], [-114.6, 29.3], [-114.2, 28.7],
    // The point halfway down, the hook at Magdalena Bay, and the cape
    [-114.05, 28.3], [-114.2, 27.9], [-114.6, 27.75], [-115.05, 27.85], [-114.5, 27.35], [-114.2, 27.1], [-113.6, 26.7], [-113.2, 26.8], [-112.8, 26.4], [-112.4, 26.2], [-112.1, 25.6], [-112.1, 25], [-112.3, 24.8], [-111.9, 24.5], [-111.5, 24.4], [-110.9, 23.9], [-110.25, 23.4], [-109.95, 22.87], [-109.65, 23.05], [-109.42, 23.45],
    // Up the inside, past the bay of La Paz
    [-109.8, 24.05], [-110.2, 24.3], [-110.35, 24.12], [-110.65, 24.25], [-110.7, 24.8], [-111, 25.4], [-111.3, 25.9], [-111.4, 26.4], [-111.75, 26.75], [-112, 27], [-112.3, 27.4], [-112.75, 27.9], [-112.85, 28.4], [-113.4, 28.9], [-113.9, 29.5], [-114.5, 30], [-114.65, 30.6], [-114.85, 31.1], [-114.75, 31.75],
    // And down the mainland
    [-114.1, 31.5], [-113.5, 31.3], [-113, 31.1], [-112.75, 30.4], [-112.5, 29.7], [-112.2, 29], [-111.7, 28.5], [-111, 27.95], [-110.5, 27.3], [-109.8, 26.7], [-109.4, 26.3], [-109.3, 25.7], [-108.4, 25.2], [-107.9, 24.6], [-107, 23.9], [-106.4, 23.2], [-105.7, 22.5], [-105.3, 21.5], [-105.6, 20.6], [-104.5, 19], [-90, 14], [-90, 45],
  ],
  [[-113.6, 29.55], [-113.35, 29.3], [-113.15, 29], [-113.4, 29.15]],
  [[-112.5, 29.2], [-112.25, 29.2], [-112.3, 28.8], [-112.55, 28.95]],
  [[-115.25, 28.37], [-115.1, 28.2], [-115.2, 28.03], [-115.35, 28.1]],
  [[-118.35, 29.2], [-118.2, 29], [-118.35, 28.88], [-118.45, 29]],
];
/** Where the first saucer came down, beside La Paz. The next zone begins there. */
const LANDING: Place = [-110.3, 24.1];
/** The middle of the map, in Baja, and how far it goes each way. */
const MAP = { lon: -113.1, lat: 27.7, wide: 6.6, tall: 8.6 };

/** The part of each shape that is on the map. */
const LAND = COAST.map((shore) => {
  let kept: Place[] = [...shore];
  for (const [axis, side, edge] of [[0, 1, MAP.lon - MAP.wide], [0, -1, MAP.lon + MAP.wide], [1, 1, MAP.lat - MAP.tall], [1, -1, MAP.lat + MAP.tall]] as const) {
    const inside = (p: Place) => (p[axis] - edge) * side >= 0;
    kept = kept.flatMap((p, i) => {
      const last = kept.at(i - 1)!;
      const t = (edge - last[axis]) / (p[axis] - last[axis]);
      const crossing: Place = [last[0] + (p[0] - last[0]) * t, last[1] + (p[1] - last[1]) * t];
      return [...(inside(p) === inside(last) ? [] : [crossing]), ...(inside(p) ? [p] : [])];
    });
  }
  return kept;
}).filter((shore) => shore.length);

/** From one flash of the red dot to the next, in ms. */
export const FLASH = 1000;

/** A screen, by its corners from the top left and clockwise. */
export type Corners = readonly [Vec, Vec, Vec, Vec];

/** Baja and the coast around it on a screen, with a red dot by La Paz once it has been flashing for `since` ms. */
export function drawBajaMap(g: G, [a, b, c, d]: Corners, since = 0) {
  const at = (u: number, v: number) => new Phaser.Math.Vector2((a.x * (1 - u) + b.x * u) * (1 - v) + (d.x * (1 - u) + c.x * u) * v, (a.y * (1 - u) + b.y * u) * (1 - v) + (d.y * (1 - u) + c.y * u) * v);
  const place = ([lon, lat]: Place) => at((lon - MAP.lon) / MAP.wide / 2 + 0.5, (MAP.lat - lat) / MAP.tall / 2 + 0.5);
  /** All of it is drawn to the height of the screen, and as narrow as the screen looks. */
  const tall = Math.hypot(d.x - a.x, d.y - a.y);
  const narrow = Math.hypot(b.x - a.x, b.y - a.y) / tall / 0.68;
  g.fillStyle(0x0b2c55).fillPoints([at(0, 0), at(1, 0), at(1, 1), at(0, 1)], true);
  g.lineStyle(tall * 0.002, 0x9fdcff, 0.25);
  for (let i = 1; i < 8; i++) {
    const [p, q] = [at(0, i / 8), at(1, i / 8)];
    g.lineBetween(p.x, p.y, q.x, q.y);
    if (i > 5) continue;
    const [r, s] = [at(i / 6, 0), at(i / 6, 1)];
    g.lineBetween(r.x, r.y, s.x, s.y);
  }
  for (const shore of LAND) {
    const shape = shore.map(place);
    g.fillStyle(0x2fa898).fillPoints(shape, true).lineStyle(tall * 0.005, 0x8dfbe8).strokePoints(shape, true);
  }
  g.lineStyle(tall * 0.012, 0x7df0ff).strokePoints([at(0, 0), at(1, 0), at(1, 1), at(0, 1)], true, true);
  if (since <= 0) return;
  const { x, y } = place(LANDING);
  const t = (since / FLASH) % 1;
  const spot = (size: number) => [size * tall * narrow, size * tall] as const;
  g.lineStyle(tall * 0.007, 0xff4a3c, 1 - t).strokeEllipse(x, y, ...spot(0.04 + t * 0.13));
  if (t < 0.55) g.fillStyle(0xff4a3c, 0.35).fillEllipse(x, y, ...spot(0.066)).fillStyle(0xff2d20).fillEllipse(x, y, ...spot(0.042));
}

/** Home, seen from the moon: a ball of radius 20 around 0,0. */
export function drawEarth(g: G) {
  g.fillStyle(0x7fc4ff, 0.12).fillCircle(0, 0, 25).fillStyle(0x2f7fd6).fillCircle(0, 0, 20);
  g.fillStyle(0x59b368).fillEllipse(-6, -6, 15, 10).fillEllipse(7, 6, 12, 9).fillEllipse(-9, 8, 8, 5);
  g.fillStyle(0xffffff, 0.85).fillEllipse(1, -13, 17, 4).fillEllipse(10, -3, 13, 3).fillEllipse(-6, 2, 14, 3).fillEllipse(2, 15, 13, 3.4);
  g.fillStyle(0x0a0a2e, 0.35).slice(0, 0, 20, Math.PI * 0.5, Math.PI * 1.5).fillPath();
}
