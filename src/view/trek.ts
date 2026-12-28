import type Phaser from "phaser";
import { WORLD } from "../core/rules.ts";
import { type G, type P, blob, clamp, lerp, poly, rand } from "./sea.ts";
import { mix } from "./tentacle.ts";

// What the pages that scroll from top to bottom have in common. Everything on one is placed by how far it is below the
// middle of the card of its first level.

const { WIDTH: W, HEIGHT: H } = WORLD;
const { sin, cos, PI } = Math;

/** The levels of the zone whose page it is. */
export interface Levels {
  /** From one card to the next. */
  gap: number;
  count: number;
  /** The one to win next, counting from 0, or `count` once all are won. */
  next: number;
}

/** A page that scrolls along with its levels, the first one at the top. */
export interface Trek {
  /** How much further it goes than the card of its last level. */
  below: number;
  /** Where the list of what was found starts, and the middles of the buttons for the two stories. */
  panel: number;
  opening: number;
  ending: { x: number; y: number };
  /** Call it with where on the screen the first card is. Gives the colours at the top and the bottom of the screen. */
  move(top: number): [number, number];
}

/** Pieces of a page, drawn once. Only the ones on the screen take any time. */
export class Strips {
  private all: Array<{ g: G; from: number; to: number }> = [];
  private scene: Phaser.Scene;
  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }
  /** Somewhere to draw whatever is between two heights, in front of all there was before. */
  add(from: number, to: number): G {
    const g = this.scene.add.graphics().setDepth(-10);
    this.all.push({ g, from, to });
    return g;
  }
  move(top: number) {
    for (const { g, from, to } of this.all) g.setY(top).setVisible(top + to > 0 && top + from < H);
  }
}

/** Redraws what moves on every frame, and whenever the page does. `seen` is whether anything between two heights is on the screen. */
export function alive(scene: Phaser.Scene, draw: (g: G, t: number, seen: (from: number, to: number) => boolean) => void) {
  const g = scene.add.graphics().setDepth(-9);
  let top = 0;
  const frame = (time: number) => {
    g.clear();
    draw(g, time / 1000, (from, to) => top + to > 100 && top + from < H);
  };
  scene.events.on("update", frame);
  scene.events.once("shutdown", () => scene.events.off("update", frame));
  return (to: number) => {
    top = to;
    g.setY(to);
    frame(scene.time.now);
  };
}

/** The colour at a place, from a list of places in order with the colour at each. */
export function between(stops: ReadonlyArray<readonly [at: number, color: number]>, v: number) {
  const i = Math.max(1, stops.findIndex(([at]) => at > v));
  const [[a, from], [b, to]] = v >= stops.at(-1)![0] ? [stops.at(-2)!, stops.at(-1)!] : [stops[i - 1]!, stops[i]!];
  return mix(from, to, clamp((v - a) / (b - a)));
}

export function sky(g: G, stops: ReadonlyArray<readonly [y: number, color: number]>) {
  for (let y = stops[0]![0]; y < stops.at(-1)![0]; y += 8) g.fillStyle(between(stops, y)).fillRect(0, y, W, 9);
}

/** Stars, which get fainter in the last part of the way down. */
export function stars(g: G, from: number, to: number, count: number, fade: number) {
  for (let i = 0; i < count; i++) {
    const y = lerp(from, to, rand(i * 3.1));
    g.fillStyle([0xffffff, 0xaaccff, 0xffddbb][i % 3]!, (0.2 + rand(i * 7.7) * 0.6) * clamp((to - y) / fade)).fillCircle(rand(i * 5.3) * W, y, 0.6 + rand(i * 9.1) * 1.3);
  }
}

/** The edge of ground that rises and falls. */
export const swell = (y: number, high: number, seed: number) => (x: number) => y + sin(x / 130 + seed) * high + sin(x / 47 + seed * 2.3) * high * 0.3;

/** Ground from an edge down to `bottom`, with some light on the edge. */
export function ground(g: G, edge: (x: number) => number, bottom: number, color: number, rim: number) {
  const shape = (down: number): P[] => [...Array.from({ length: 63 }, (_, i): P => [i * 10 - 10, edge(i * 10 - 10) + down]), [620, bottom], [-20, bottom]];
  poly(g, rim, shape(0));
  poly(g, color, shape(4));
}

export function crater(g: G, x: number, y: number, wide: number, color: number) {
  const tall = wide * 0.24;
  g.fillStyle(mix(color, 0xffffff, 0.35)).fillEllipse(x - 1, y + tall * 0.09, wide, tall);
  g.fillStyle(mix(color, 0x14142e, 0.32)).fillEllipse(x, y, wide * 0.93, tall * 0.86);
  g.fillStyle(mix(color, 0x14142e, 0.14)).fillEllipse(x - wide * 0.05, y + tall * 0.13, wide * 0.76, tall * 0.56);
}

export function rock(g: G, x: number, y: number, r: number, color: number, seed: number) {
  const shape = (size: number, off = 0) => Array.from({ length: 9 }, (_, i): P => {
    const [a, far] = [(i / 9) * PI * 2, r * size * (0.8 + rand(seed + i) * 0.35)];
    return [x + cos(a) * far + off, y + sin(a) * far * 0.86 + off];
  });
  blob(g, mix(color, 0x0a0a2e, 0.45), shape(1));
  blob(g, color, shape(0.9, -r * 0.06));
}

export const shade = (g: G, x: number, y: number, wide: number, color = 0x0a0a20, alpha = 0.3) => void g.fillStyle(color, alpha).fillEllipse(x, y, wide, wide * 0.2);

/** The light of a headlamp, gone by its end. */
export function shine(g: G, x: number, y: number, a: number, long: number, alpha: number) {
  for (const wide of [0.3, 0.21, 0.12]) for (let i = 0; i < 16; i++) {
    const edge = (k: number, side: number): P => [x + cos(a + side * wide) * k * (long / 16), y + sin(a + side * wide) * k * (long / 16)];
    poly(g, 0xfff3c0, [edge(i, -1), edge(i + 1, -1), edge(i + 1, 1), edge(i, 1)], alpha * (1 - i / 16));
  }
}

/** A way down the page through some places, smooth in between. Gives how far right it is at a height. */
export function wayThrough(places: readonly P[]) {
  return (y: number) => {
    const i = Math.max(1, places.findIndex(([, to]) => to > y));
    const [[x0, y0], [x1, y1]] = y >= places.at(-1)![1] ? [places.at(-1)!, places.at(-1)!] : [places[i - 1]!, places[i]!];
    const u = clamp((y - y0) / (y1 - y0 || 1));
    return lerp(x0, x1, u * u * (3 - 2 * u)) + sin(y / 83) * 6;
  };
}
