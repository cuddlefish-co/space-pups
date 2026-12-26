import Phaser from "phaser";
import { CLIMB, ON_CLIMB, PLAIN, ZONES, alongAt, company, depthAlong, levelAlong, levelDepth } from "../core/dive.ts";
import { WORLD } from "../core/rules.ts";
import { type G, type P, at, bubble, drift, glow, lerp, line, mud, poly, rand, rays, sunbeams, wall, waterAt, waves } from "./sea.ts";
import { drawRoped } from "./roped.ts";
import { ANIMALS } from "./seaLife.ts";
import { mix } from "./tentacle.ts";
import { label } from "./theme.ts";
import { type Rider, drawVentana, farKites, ventanaLives } from "./ventana.ts";

// The way back up out of the ocean: the page of the zone, which is a map of the sea, and what is behind each of its levels.

const { WIDTH: W, HEIGHT: H, GROUND_Y } = WORLD;
const { sin, max, min } = Math;

/** A level's place in its zone, counting from 0. */
export interface Place {
  at: number;
  count: number;
}

const EVENING: [number, number] = [0x24123f, 0xc06a4a];
/** How far below the middle of the first level's card the floor of the trench is. */
const FLOOR = 40;

/** The edge of the land by how deep it is, on the same side as on the map of the dive: coast, shelf, slope and plain, and the near wall of the trench. Below the shelf it stays to the right of the levels, for the pups to climb. */
const LAND: readonly P[] = [[22, 0], [34, 40], [60, 100], [150, 150], [262, 190], [284, 240], [296, 600], [290, 1000], [300, 2000], [294, 3000], [304, 4000], [300, 4600], [304, PLAIN], [336, PLAIN], [346, 4790], [338, 5200], [352, 5700], [340, 6300], [354, 6900], [346, CLIMB.from]];
const FAR_WALL: readonly P[] = [[524, CLIMB.from], [516, 6900], [530, 6300], [516, 5700], [528, 5200], [518, 4790], [528, PLAIN], [640, PLAIN]];

/** Who is out on the water when the climb is over. */
const RIDERS: readonly Rider[] = [{ y: -20, from: 575, to: 395, size: 0.46, high: 190, secs: 12, late: 3 }, { y: -4, from: 372, to: 572, size: 0.66, high: 268, secs: 14, late: 9 }];

/**
 * The page of the zone. `tall` is how far apart the cards of the first level and the last are, `count` how many levels there are, and
 * `next` the one to win next, counting from 0, or `count` once all are won.
 * Returns what to call when the page moves, with where on the screen the last level's card is, and the colours at the top and the bottom of the screen then.
 */
export function drawClimb(scene: Phaser.Scene, tall: number, count: number, next: number): (top: number) => [number, number] {
  /** How far below the last level's card a depth is. */
  const down = (metres: number) => (1 - alongAt(metres)) * tall;
  const depthOf = (y: number) => depthAlong(1 - y / tall);
  const sea = down(0);
  const floor = tall + FLOOR;
  const colorAt = (y: number) => (y < sea ? mix(EVENING[0], EVENING[1], max(0, min(1, 1 + (y - sea) / 330))) : waterAt(depthOf(min(y, tall))));

  const page = scene.add.graphics().setDepth(-10);
  // La Ventana, in the last of the sun
  const coast = scene.add.graphics().setDepth(-9.5);
  glow(page, 452, sea - 84, 130, 0xffe9a8, 0.6);
  const sign = drawVentana(scene, coast, sea, { color: 0xc06a4a, much: 0.2, lamps: true }, true);
  for (let y = sea - 640; y < sea; y += 8) page.fillStyle(colorAt(y)).fillRect(0, y, W, 9);
  for (let y = sea; y < floor + 80; y += 12) page.fillStyle(colorAt(y)).fillRect(0, y, W, 13);
  const land = (points: readonly P[]) => points.map(([x, metres]): P => [x, down(metres)]);
  const near: P[] = [[-20, sea - 3], ...land(LAND), [346, floor], [-20, floor]];
  const far: P[] = [[524, floor], ...land(FAR_WALL), [640, floor]];
  const bed: P[] = [[-20, floor], [346, floor], [400, floor + 5], [470, floor - 3], [524, floor], [640, floor], [640, floor + 80], [-20, floor + 80]];
  for (const shape of [near, far, bed]) poly(page, 0x6a6d92, shape);
  poly(page, 0x2b2e4e, near.map(([x, y]) => [x - 5, y + 7]));
  poly(page, 0x2b2e4e, far.map(([x, y]) => [x + 5, y + 7]));
  poly(page, 0x2b2e4e, bed.map(([x, y]) => [x, y + 7]));

  /** How far the land comes in at a height on the page. */
  const wall = (y: number) => {
    const edge = land(LAND);
    if (y >= tall) return edge.at(-1)![0];
    const i = max(1, edge.findIndex(([, low]) => low > y));
    const [[x0, y0], [x1, y1]] = [edge[i - 1]!, edge[i]!];
    return lerp(x0, x1, max(0, min(1, (y - y0) / (y1 - y0 || 1))));
  };
  // Layers in the rock behind the levels, paler near the top, with stones in between
  for (let i = 0, y = sea + 190; y < floor - 30; i++, y += 105 + rand(i * 7) * 80) {
    const thick = 16 + rand(i * 5) * 34;
    const right = min(wall(y), wall(y + thick + 24)) - 9;
    if (right < 60) continue;
    const edge = (d: number, bump: number): P[] => Array.from({ length: 15 }, (_, k): P => [-20 + (k / 14) * (right + 20), y + d + sin(k * 0.7 + i * 2.1) * 7 + sin(k * 1.9 + i + bump) * 3]);
    poly(page, i % 3 ? 0x363a60 : 0x232642, [...edge(0, 0), ...edge(thick, 2).reverse()]);
    for (let s = 0; s < 4; s++) {
      const [x, r] = [rand(i * 11 + s * 3) * (right - 30) + 10, 5 + rand(i * 3 + s) * 9];
      page.fillStyle(s % 2 ? 0x3f446c : 0x222541).fillEllipse(x, y + thick + 24 + rand(i + s * 9) * 34, r * 2.4, r * 1.5);
    }
  }
  const roped = { next, count, sea, wall, card: tall * (1 - levelAlong(min(next, count - 1), count)) };

  const names = ZONES.map(([name, bottom], i) => {
    const metres = i ? ZONES[i - 1]![1]! : 0;
    const y = down(metres);
    if (i) for (let x = 8; x < W; x += 16) page.fillStyle(0xe6fbff, 0.3).fillRect(x, y, 8, 1.5);
    const words = label(scene, W - 22, 0, name, 23, "#e6fbff").setOrigin(1, 0.5).setStroke("#0a0a1e", 5).setDepth(-7);
    const range = label(scene, W - 22, 0, bottom === null ? `below ${metres.toLocaleString("en")} m` : `${metres.toLocaleString("en")} to ${bottom.toLocaleString("en")} m`, 14, "#dff6ff", false).setOrigin(1, 0.5).setStroke("#0a0a1e", 3).setDepth(-7);
    return { y: y + 26, words, range };
  });

  const live = scene.add.graphics().setDepth(-9);
  let top = 0;
  const draw = (time: number) => {
    const t = time / 1000;
    live.clear();
    const seen = (y: number, room: number) => top + y > -room && top + y < H + room;
    // None of it gets further down than the twilight zone
    sunbeams(live, t, 0.034, top + sea, down(1000) - sea);
    drift(live, t, 18, 0, 6, 0.22);
    if (seen(sea, 330)) {
      live.save().translateCanvas(0, top);
      farKites(live, t, sea - 58, 330, 590, 7);
      ventanaLives(live, t, sea, RIDERS, true);
      live.restore();
    }
    if (seen(sea, 20)) {
      waves(live, t, top + sea, 0x4cc4cc, 3, top + sea + 12);
      waves(live, t + 1, top + sea + 5, 0x45b8c4, 3, top + sea + 16);
    }
    for (const { what, depth, x, size, turn = 0, flip } of ON_CLIMB) {
      const y = down(depth);
      if (!seen(y, 200)) continue;
      const still = what === "tripod" || what === "seaPig";
      at(live, x + (still ? 0 : sin(t * 0.35 + depth) * 9), top + y + (still ? 0 : sin(t * 0.6 + depth) * 6), size, turn, () => ANIMALS[what](live, t + depth), flip);
    }
    drawRoped(live, t, top, roped);
    for (let i = 0; i < 9; i++) {
      const y = H + 20 - ((t * (22 + rand(i) * 26) + rand(i * 3) * H) % (H + 40));
      if (y > top + sea + 8) bubble(live, 300 + rand(i * 7) * 290 + sin(t * 1.4 + i) * 5, y, 2 + rand(i * 5) * 4, 0.5);
    }
  };
  scene.events.on("update", draw);
  scene.events.once("shutdown", () => scene.events.off("update", draw));

  return (to) => {
    top = to;
    page.y = to;
    coast.setY(to).setVisible(to + sea > 0);
    sign.setY(to + (sign.getData("y") as number)).setVisible(to + sea > 0);
    for (const { y, words, range } of names) {
      // They go in under the top of the page, and fade before they get to the button at the bottom
      const alpha = max(0, min(1, (1010 - to - y) / 30));
      words.setY(to + y).setAlpha(alpha);
      range.setY(to + y + 21).setAlpha(alpha);
    }
    draw(scene.time.now);
    return [colorAt(-to), colorAt(H - to)];
  };
}

/** The water of a level, from the top of the screen to the bottom. Near the surface it is darker than it would be, so that everything in front stands out. */
export function waterOf({ at: i, count }: Place): [number, number] {
  const up = levelAlong(i, count);
  const color = (along: number) => {
    const c = waterAt(depthAlong(along));
    return mix(c, 0x06243f, max(0, min(0.45, (along - 0.45) * 0.9)));
  };
  return [color(up + 0.05), color(up - 0.07)];
}

/** What is far off behind a level, all of it right for how deep the level is. */
export function drawDepth(g: G, place: Place): (live: G, time: number) => void {
  const metres = levelDepth(place.at, place.count);
  const [, deep] = waterOf(place);
  const rock = mix(deep, 0x8d90bd, 0.42);
  const rim = mix(deep, 0xb9bce0, 0.55);
  const seed = place.at;
  /** Where the ground is that someone can stand on. */
  let stand = { x: 120, y: 900 };
  if (metres > PLAIN) {
    // Between the walls of the trench, which come closer further down
    const inset = lerp(60, 120, (metres - PLAIN) / (CLIMB.from - PLAIN));
    for (const side of [-1, 1]) {
      wall(g, side, mix(deep, rock, 0.5), inset + 46, seed * 3 + side);
      wall(g, side, rock, inset, seed * 5 + side);
    }
    // The first level is on the floor of it
    if (place.at === 0) mud(g, 930, rim, rock, 8, 2);
  } else {
    // The slope they are climbing: gentle down at the rise, steeper above it, and nearly flat on top of the shelf
    const steep = metres > 3000 ? 110 : metres > 200 ? 330 : 40;
    const y = (x: number) => 960 - steep * (1 - x / W) + sin(x / 70 + seed) * 9 + sin(x / 29 + seed * 2) * 4;
    const edge = (d: number): P[] => [...Array.from({ length: 41 }, (_, i): P => [i * 16 - 20, y(i * 16 - 20) + d]), [640, H + 20], [-20, H + 20]];
    poly(g, rim, edge(0));
    poly(g, rock, edge(6));
    stand = { x: 90 + rand(seed) * 90, y: 0 };
    stand.y = y(stand.x);
  }
  const { swim, stand: standing } = company(metres, seed);
  const kelp = metres <= 45 ? [[40, 330], [84, 230], [520, 250], [566, 380]] as const : [];
  return (live, time) => {
    const t = time / 1000;
    if (metres < 200) rays(live, t, 0.05 * (1 - metres / 260), -20);
    for (const [x, tall] of kelp) {
      const bend = (h: number) => x + sin(h / 70 + t / 1.5 + x) * (4 + h / 26);
      line(live, 6, 0x2f9a78, Array.from({ length: Math.floor(tall / 14) + 1 }, (_, k): P => [bend(k * 14), GROUND_Y - k * 14]));
      for (let h = 24, s = 1; h < tall; h += 24, s = -s) at(live, bend(h), GROUND_Y - h, 1, s > 0 ? -0.6 : Math.PI + 0.6, () => live.fillStyle(0x2f9a78).fillEllipse(15, 0, 30, 9));
    }
    drift(live, t, 16, 0, 5, 0.35);
    swim.forEach((what, i) => {
      // Slowly from one side to the other and round again, every other one to the left
      const way = (i + seed) % 2 ? -1 : 1;
      const along = (rand(seed * 7 + i * 3) * 1000 + t * (5 + rand(seed + i) * 5)) % 1000;
      const size = what === "whale" ? 0.36 : what === "sardine" ? 0.4 : 0.8;
      at(live, way > 0 ? along - 160 : 760 - along, 330 + i * 190 + rand(seed + i * 5) * 70 + sin(t * 0.6 + i * 2) * 8, size, 0, () => ANIMALS[what](live, t + i * 3), way < 0);
    });
    if (standing) at(live, stand.x, stand.y + 2, 0.8, 0, () => ANIMALS[standing](live, t));
  };
}
