import type Phaser from "phaser";
import { crewRoles } from "../core/pupTypes.ts";
import { PUP_SIZE, type PupView, goOutside } from "./PupView.ts";
import { portrait } from "./Roster.ts";
import { drawBigShip } from "./bigShip.ts";
import { type Pose, headOf, headlamp, pup } from "./diver.ts";
import { drawEarth } from "./earth.ts";
import { shipCrew } from "./library.ts";
import { STEEL } from "./saucer.ts";
import { type G, type P, at, blob, clamp, glow, lerp, line, poly, rand } from "./sea.ts";
import { drawGrudge, drawPilot } from "./stranded.ts";
import { mix } from "./tentacle.ts";
import { type Levels, Strips, type Trek, alive, between, crater, ground, rock, shade, shine, sky, stars, swell, wayThrough } from "./trek.ts";

// The page of Deep Space Nyan: over the moon on foot, from the car they hit, past the lander and through the night, to a
// photograph of everyone in front of the ship.

const { sin, PI, max } = Math;

const W = 600;
const DARK = 0x14142e;
/** Where the horizon is, from the first card. */
const LAND = 52;
/** The list of who was found and the button under it are above here, so everything else on the left is further down. */
const START = 640;
/** How far below the last card the ship is, and the first row of the crew. */
const SHIP = 190, ROW = 306;
/** How many rows they stand in, and how much further down each one is. */
const ROWS = 4, RISE = 45;

/** Two or three close together with a phone on a stick, in front of whatever is behind them. */
function selfie(g: G, t: number, x: number, feet: number, friends: ReadonlyArray<Partial<Pose> & { dx: number }>, phone: P, late: number) {
  const poses = friends.map(({ dx, ...pose }, i): Pose => ({ x: x + dx, feet, size: 1.05, helmet: true, t: t + i, tone: i, facing: phone[0] > x ? 0.6 : -0.6, lean: sin(t * 1.3 + i) * 0.05, ...pose }));
  const holder = poses[0]!, head = headOf(holder), side = Math.sign(phone[0] - head.x);
  const hand: P = [head.x + side * 24, head.y + 12];
  for (const { x: px } of poses) shade(g, px - 6, feet, 46, DARK, 0.28);
  for (const pose of poses.slice(1)) pup(g, pose);
  line(g, 4.5, STEEL.dark, [[hand[0] - side * 5, hand[1] + 5], phone]);
  line(g, 2.2, STEEL.light, [[hand[0] - side * 5, hand[1] + 5], phone]);
  pup(g, { ...holder, hold: hand });
  snap(g, t + late, phone[0], phone[1], side);
}

/** A phone from the back, and its flash every few seconds. */
function snap(g: G, t: number, x: number, y: number, side: number) {
  at(g, x, y, 1, side * 0.35, () => {
    g.fillStyle(0x2b2450).fillRoundedRect(-9, -14, 18, 28, 4).fillStyle(0xff9ad0).fillRoundedRect(-7, -12, 14, 24, 3).fillStyle(0x2b2450).fillCircle(-2.5, -7, 2.6);
  });
  const since = t % 4.6;
  if (since < 0.5) glow(g, x - side * 4, y - 6, 58, 0xffffff, 0.95 * (1 - since / 0.5));
}

function lander(g: G, x: number, y: number, size: number) {
  at(g, x, y, size, 0, () => {
    for (const k of [-1, 1]) {
      line(g, 3.4, 0x8a7440, [[k * 14, 8], [k * 35, 38]]);
      line(g, 2, 0x8a7440, [[k * 22, 22], [k * 30, 38]]);
      g.fillStyle(0x8a7440).fillEllipse(k * 36, 41, 19, 6).fillStyle(0xd8bd70).fillEllipse(k * 36, 40, 17, 4.6);
    }
    g.fillStyle(0xa87c28).fillRoundedRect(-25, 3, 50, 22, 3).fillStyle(0xd9ad48).fillRoundedRect(-23, 4, 46, 18, 2).fillStyle(0xf3d584).fillRect(-23, 5, 46, 4);
    for (const k of [-8, 8]) line(g, 1.2, 0xa87c28, [[k, 9], [k - 2, 21]]);
    poly(g, STEEL.dark, [[-19, 4], [-23, -14], [-11, -31], [13, -31], [23, -12], [19, 4]]);
    poly(g, 0xdfe2f0, [[-17, 2], [-20.5, -13.5], [-10, -28.5], [12, -28.5], [20.5, -12], [17, 2]]);
    poly(g, 0xb9bbcd, [[4, 2], [6, -28.5], [12, -28.5], [20.5, -12], [17, 2]]);
    g.fillStyle(0x2b2450).fillTriangle(-14, -17, -4, -20, -5, -9).fillTriangle(6, -20, 15, -17, 8, -9);
    line(g, 2, STEEL.dark, [[-3, 3], [-3, 38]]);
    line(g, 2, STEEL.dark, [[5, 3], [5, 38]]);
    for (let k = 8; k < 38; k += 6) line(g, 1.8, STEEL.dark, [[-3, k], [5, k]]);
  });
}

function dish(g: G, x: number, y: number) {
  shade(g, x, y + 52, 110);
  line(g, 7, STEEL.dark, [[x, y + 50], [x, y]]);
  at(g, x, y - 8, 1, -0.6, () => {
    g.fillStyle(STEEL.dark).slice(0, 0, 48, 0, PI).fillPath();
    g.fillStyle(STEEL.mid).fillEllipse(0, 0, 96, 26).fillStyle(STEEL.light).fillEllipse(0, -1, 78, 17);
    line(g, 3, STEEL.dark, [[0, 0], [0, -34]]);
  });
}

/** Everyone from the big ship in rows, the tallest at the back: the ones found, and dark shapes for the ones still out there. */
function lineUp(scene: Phaser.Scene, feet: number) {
  const { all, back } = shipCrew();
  const tall = ["Noodle", "Lanky", "Heavy", "Regular", "Magnet", "Baby"];
  const everyone = crewRoles(all)
    .flatMap(({ name, kinds, collared }) => kinds.map((kind, i) => ({ kind, collared, special: kind.special, here: i < back(name), name })))
    .sort((a, b) => tall.indexOf(a.name) - tall.indexOf(b.name));
  // The pilots are in the middle of the first row and take the room of three
  const each = Math.ceil((all + 3) / ROWS);
  const rows = Array.from({ length: ROWS }, (_, r) => everyone.splice(0, r === ROWS - 1 ? all : each));
  goOutside(scene, true);
  const pups: PupView[] = [];
  rows.forEach((row, r) => row.forEach(({ kind, collared, here }, i) => {
    const wide = row.length;
    // Those of a kind go to either end
    const place = i % 2 ? wide - 1 - (i - 1) / 2 : i / 2;
    const apart = Math.min(58, 556 / each);
    const room = r === ROWS - 1 ? (place < wide / 2 ? -72 : 72) : 0;
    // Not in too straight a line, and nobody right behind another
    const x = W / 2 + (place - (wide - 1) / 2) * apart * 0.95 + room + (r === ROWS - 1 ? 0 : (r % 2 ? 1 : -1) * apart * 0.24) + (rand(i * 3 + r) - 0.5) * 9;
    const one = portrait(scene, kind, x, feet + r * RISE - 40 + (rand(i * 5 + r) - 0.5) * 8, PUP_SIZE * 1.45, -8 + r * 0.02 + place * 0.0001, collared);
    one.setLinked(here);
    if (here) scene.time.addEvent({ delay: 5200 + ((i * 7 + r * 3) % 9) * 900, startAt: ((i * 5 + r) % 7) * 700, loop: true, callback: () => one.feel("wave") });
    pups.push(one);
  }));
  let was = 0, shown = true;
  return (top: number, visible: boolean) => {
    if (visible !== shown) for (const one of pups) one.setVisible(visible);
    shown = visible;
    if (!visible || top === was) return;
    for (const one of pups) one.carry(top - was);
    was = top;
  };
}

export function drawMoonwalk(scene: Phaser.Scene, { gap, count, next }: Levels): Trek {
  const last = (count - 1) * gap;
  const below = 520;
  const end = last + below + 80;
  /** A place some part of the way between the first things on the left and the last card. */
  const along = (part: number) => lerp(START, last, part);
  const colors: Array<readonly [number, number]> = [[LAND, 0xaeb0c4], [along(0.3), 0xbdbfd0], [along(0.44), 0x6a70a0], [along(0.52), 0x3b4278], [along(0.78), 0x343a6c], [along(0.92), 0x7d81a8], [last + 90, 0xb9bbcd], [end, 0xc3c5d5]];
  const base = (y: number) => between(colors, y);
  /** How dark it is, from 0 to 1. */
  const night = (y: number) => clamp((y - along(0.36)) / 150) * clamp((along(0.93) - y) / 150);

  const strips = new Strips(scene);
  const above = strips.add(-520, LAND + 40);
  sky(above, [[-520, 0x05050f], [LAND + 16, 0x14143c]]);
  stars(above, -520, LAND, 150, 40);
  glow(above, 236, -10, 66, 0x6fb8ff, 0.35);
  at(above, 236, -10, 1.5, 0.2, () => drawEarth(above));

  // Hills one behind the other
  const rows = Math.round((end - LAND) / 150);
  for (let i = 0; i <= rows; i++) {
    const y = LAND + (i / rows) * (end - LAND - 30);
    const g = strips.add(y - 30, y + 300);
    const color = i % 2 ? base(y) : mix(base(y), DARK, 0.07);
    // Flat behind the crew, so that they all stand on it
    const calm = y > last + 60;
    const edge = swell(y, !i || calm ? 6 : 20, i * 1.9);
    ground(g, edge, y + 290, color, mix(color, night(y) ? 0xaed4ff : 0xffffff, 0.42));
    for (let k = 0; k < (calm ? 2 : 5); k++) {
      const x = rand(i * 11 + k * 5) * 640 - 20;
      crater(g, x, edge(x) + 34 + rand(i * 3 + k) * 84, 26 + rand(i + k * 7) ** 2 * 92, color);
    }
    for (let k = calm ? 2 : 0; k < 3; k++) {
      const x = rand(i * 17 + k * 3) * W;
      rock(g, x, edge(x) + 12 + rand(i * 9 + k) * 90, 4 + rand(k + i) * 9, mix(color, DARK, 0.12), i * 7 + k);
    }
  }

  const [visit, glass, cave, radio] = [along(0.17), along(0.41), along(0.61), along(0.79)];
  const way = wayThrough([[150, 240], [150, START], [288, visit - 90], [290, visit + 130], [120, glass - 130], [270, glass], [262, cave - 30], [130, cave + 140], [96, radio], [220, radio + 160], [170, last + 40]]);
  // Everyone who isn't back yet is next to a level that is still to come, in the dent they made
  const clear = [visit, glass, cave, radio];
  const waiting = Array.from({ length: count }, (_, i) => ({ i, y: i * gap + 14 }))
    .filter(({ i, y }) => i > next + 1 && y > START + 60 && i % 2 === 0 && clear.every((place) => Math.abs(place - y) > 150));
  for (const { i, y } of waiting) crater(strips.add(y - 30, y + 30), i % 4 ? 82 : 236, y, 104, base(y));

  // From an earlier visit
  const g1 = strips.add(visit - 160, visit + 190);
  shade(g1, 100, visit + 96, 230, DARK, 0.35);
  lander(g1, 100, visit, 2.3);
  line(g1, 3.4, 0xe8eaf6, [[232, visit + 18], [232, visit - 74]]);
  poly(g1, 0x6fbf3a, [[233, visit - 74], [282, visit - 71], [282, visit - 41], [233, visit - 44]]);
  g1.fillStyle(0xffffff).fillCircle(257, visit - 57.5, 8);
  // A field of glass
  const g2 = strips.add(glass - 130, glass + 110);
  for (let i = 0; i < 13; i++) {
    const [x, y, tall, tip] = [16 + rand(i) * 210, glass - 20 + i * 6, 28 + rand(i * 5) * 62, (rand(i * 7) - 0.5) * 26];
    poly(g2, 0x5f86c8, [[x - 9, y], [x + tip - 5, y - tall], [x + tip + 5, y - tall + 8], [x + 10, y]]);
    poly(g2, 0xa9e8ff, [[x - 9, y], [x + tip - 5, y - tall], [x + tip, y - tall + 6], [x - 1, y]]);
  }
  const g3 = strips.add(cave - 80, cave + 70);
  blob(g3, mix(base(cave), 0xaed4ff, 0.3), [[6, cave + 44], [26, cave - 34], [94, cave - 60], [166, cave - 26], [186, cave + 44], [94, cave + 56]]);
  blob(g3, 0x0b0b22, [[30, cave + 44], [48, cave - 16], [96, cave - 34], [144, cave - 12], [162, cave + 44], [94, cave + 50]]);
  dish(strips.add(radio - 60, radio + 70), 232, radio);

  /** Where the one in front of the search party is: just before the next level, where the fog starts. */
  const here = next < count ? max(START + 210, next * gap - 105) : last + 30;
  const prints = here - 120;
  for (let y = 262, i = 0; y < prints; ) {
    const g = strips.add(y - 10, y + 210);
    for (const to = Math.min(prints, y + 200); y < to; y += 13, i++) {
      const [x, color] = [way(y) + (i % 2 ? 6 : -6), base(y)];
      g.fillStyle(mix(color, DARK, 0.4)).fillEllipse(x, y, 8, 4.6).fillStyle(mix(color, 0xffffff, 0.3), 0.7).fillEllipse(x, y + 2.8, 7, 1.4);
    }
  }

  // The ship at the end of the furrow it made
  const ship = strips.add(last + 10, end);
  poly(ship, 0x8d90a8, [[620, last + 92], [470, last + 150], [360, last + 330], [520, last + 316], [620, last + 260]], 0.6);
  shade(ship, 300, last + SHIP + 104, 540, 0x4d4f68, 0.6);
  at(ship, 286, last + SHIP, 0.74, 0.13, () => drawBigShip(ship, 700, { faces: 0, bent: true, idle: true, escape: 1, hatch: 1, legs: 1 }));
  const crew = lineUp(scene, last + ROW);
  const pilots = scene.add.graphics().setDepth(-7.9);
  const first = last + ROW + RISE * (ROWS - 1) + 4;
  for (const [x, wearing] of [[W / 2 - 56, "db9000"], [W / 2, "vulpine"], [W / 2 + 56, "forge"]] as const) {
    shade(pilots, x, first, 58, 0x4d4f68, 0.6);
    drawPilot(pilots, { x, feet: first, scale: 0.86, wearing });
  }
  // A camera on three legs, which takes the picture by itself
  const lens: P = [548, last + below - 74];
  const { found, all } = shipCrew();
  const whole = all > 0 && found >= all;
  for (const k of [-26, 4, 28]) line(pilots, 5, 0x2b2450, [[lens[0], lens[1] + 10], [lens[0] + k, lens[1] + 70]]);
  pilots.fillStyle(0x2b2450).fillRoundedRect(lens[0] - 24, lens[1] - 18, 48, 32, 6).fillRoundedRect(lens[0] - 10, lens[1] - 27, 20, 12, 4);
  pilots.fillStyle(0x4b4378).fillRoundedRect(lens[0] - 20, lens[1] - 14, 40, 24, 4).fillStyle(0x9fdcff).fillRoundedRect(lens[0] - 12, lens[1] - 9, 24, 15, 2);

  const live = alive(scene, (g, t, seen) => {
    if (seen(60, 260)) {
      g.save().translateCanvas(0, -762);
      drawGrudge(g, t * 1000);
      g.restore();
    }
    if (seen(visit - 170, visit + 190)) {
      // On the roof, for the view
      selfie(g, t, 90, visit - 65, [{ dx: 0, baby: false, size: 0.9 }], [34, visit - 142], 2.9);
      selfie(g, t, 186, visit + 128, [{ dx: 14, facing: 0.5 }, { dx: -22, eyes: "gasp" }, { dx: -54, lean: 0.12 }], [264, visit + 52], 0);
      // The other way up, because nobody has tried that yet
      const feet = visit + 58;
      pup(g, { x: 34, feet: feet + 86, size: 0.95, helmet: true, baby: true, arms: "up", walk: t * 5, tone: 3, t });
    }
    if (seen(glass - 130, glass + 100)) for (let i = 0; i < 6; i++) {
      const shine = max(0, sin(t * 1.1 + i * 2.3)) ** 12;
      if (shine > 0.02) glow(g, 24 + rand(i) * 200, glass - 60 + i * 14, 20, 0xe6fbff, shine);
    }
    if (next < count * 0.61 && seen(cave - 50, cave + 50)) pup(g, { x: 96, feet: cave + 44, size: 1.1, helmet: true, eyes: "drip", t, tone: 1, facing: sin(t * 0.7) });
    if (seen(radio - 80, radio)) {
      const on = clamp(sin(t * 2.4) * 3);
      g.fillStyle(0x8f2438).fillCircle(212, radio - 38, 4.5);
      g.fillStyle(0xff4a3c, on).fillCircle(212, radio - 38, 4.5);
      glow(g, 212, radio - 38, 26, 0xff4a3c, 0.6 * on);
    }
    for (const { i, y } of waiting) if (seen(y - 60, y + 20)) pup(g, { x: i % 4 ? 82 : 236, feet: y + 6, size: 1.05, helmet: true, eyes: (["gasp", "open", "teeth", "drip"] as const)[(i / 2) % 4], t: t + i, tone: i % 4, facing: sin(t * 0.6 + i), ...(i % 3 === 0 && { arms: "hail", walk: t * 4 }) });
    if (next < count && seen(here - 170, here + 330)) party(g, t);
    if (seen(first - 60, end)) {
      const on = sin(t * 5) > 0;
      g.fillStyle(on ? 0xff4a3c : 0x8f2438).fillCircle(lens[0] + 17, lens[1] - 22, 3.4);
      if (on) glow(g, lens[0] + 17, lens[1] - 22, 14, 0xff4a3c, 0.6);
    }
  });
  const flash = scene.add.graphics().setDepth(-7.8);

  /** Those who look for the rest, by lamplight once the sun is gone. The one furthest down the page is in front. */
  const party = (g: G, t: number) => {
    const line4 = [3, 2, 1, 0].map((i): Pose => {
      const y = here - i * 62;
      return { x: way(y) + sin(t * 1.1 + i) * 2, feet: y, size: 1.1, helmet: true, walk: t * 5 + i * 1.4, tone: i, facing: way(y + 40) > way(y) ? 0.4 : -0.4, t: t + i };
    });
    const front = line4[3]!, dark = night(here);
    if (dark > 0) {
      const { x, y } = headOf(front);
      shine(g, x, y - 8, PI / 2 + sin(t * 0.6) * 0.22, 290, 0.12 * dark);
      glow(g, x, y, 90, 0xffe9a8, 0.25 * dark);
    }
    for (const pose of line4) {
      shade(g, pose.x, pose.feet, 40, DARK, 0.35);
      pup(g, pose);
    }
    if (dark > 0) {
      const lamp = headlamp(g, front);
      glow(g, lamp.x, lamp.y, 18, 0xfff3c0, 0.9 * dark);
    }
  };

  if (whole) {
    const shoot = (time: number) => {
      const since = (time / 1000) % 6;
      flash.clear();
      if (since < 0.7) glow(flash, lens[0], lens[1] - 20, 210, 0xffffff, 0.9 * (1 - since / 0.7) ** 2);
    };
    scene.events.on("update", shoot);
    scene.events.once("shutdown", () => scene.events.off("update", shoot));
  }
  return {
    below, panel: 288, opening: 562, ending: { x: 300, y: last + below - 14 },
    move(top) {
      strips.move(top);
      live(top);
      const visible = top + last + 200 < 1100;
      crew(top, visible);
      pilots.setY(top).setVisible(visible);
      flash.setY(top).setVisible(visible);
      return [top > -400 ? 0x05050f : base(156 - top), base(1100 - top)];
    },
  };
}
