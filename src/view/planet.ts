import Phaser from "phaser";
import { WORLD } from "../core/rules.ts";
import type { OutfitId } from "../core/shop.ts";
import { drawBigShip, drawMoon } from "./bigShip.ts";
import { drawCrash } from "./crash.ts";
import { type Pose, headOf, headlamp, saucer } from "./diver.ts";
import { drawFishing } from "./fishing.ts";
import { LOOKS, drawCard, plainColor, withLook } from "./looks.ts";
import { roper, tie } from "./roped.ts";
import { type G, type P, at, bubble, clamp, ease, glow, line, poly, rand, waterAt } from "./sea.ts";
import { ANIMALS } from "./seaLife.ts";
import { drawPilot } from "./stranded.ts";
import { mix } from "./tentacle.ts";
import { RES } from "./theme.ts";

// The page the game opens on: every zone is a place in one long landscape, a screen wide each, and all of them are seen
// at the same moment. So it is evening in one and noon in the next. A zone that isn't open yet is under clouds.

const { sin, cos, max, min, PI } = Math;
const { WIDTH, HEIGHT } = WORLD;

/** From the middle of one zone to the middle of the next. A little more than the screen, so that hardly anything of the next one shows. */
export const APART = 620;
/** The middle of a zone, counted from where it begins. */
const MIDDLE = APART / 2;
/** How much of its picture a zone may have in the zones beside it. */
const BLEED = 150;

type Sky = readonly [top: number, bottom: number];

/** The picture of a zone. It is `APART` wide, from 0, and as tall as the screen. */
interface Scenery {
  sky: Sky;
  /** What never moves, from the back to the front. `from`, `to` and `top` say how much of the screen it takes. */
  still: ReadonlyArray<{ from?: number; to?: number; top?: number; draw(g: G): void }>;
  /** Everything else, in front of that. */
  live(g: G, time: number): void;
}

/** Ground from one side to another, with its top at the height that `f` gives. */
function land(g: G, color: number, from: number, to: number, f: (x: number) => number) {
  const top: P[] = [];
  for (let x = from; x < to; x += 6) top.push([x, f(x)]);
  poly(g, color, [[from, HEIGHT], ...top, [to, f(to)], [to, HEIGHT]]);
}
function stars(g: G, count: number, low: number, bright: (x: number) => number) {
  for (let i = 0; i < count; i++) {
    const x = rand(i * 3 + 1) * APART;
    g.fillStyle([0xffffff, 0xaaccff, 0xffddbb][i % 3]!, (0.2 + rand(i) * 0.55) * bright(x)).fillCircle(x, rand(i * 7 + 2) * low, 0.6 + rand(i * 5) * 1.2);
  }
}
function cloud(g: G, x: number, y: number, k: number) {
  g.fillStyle(0xffffff, 0.8);
  for (const [dx, dy, r] of [[-46, 6, 22], [-18, -8, 32], [18, -4, 28], [46, 8, 20]] as const) g.fillCircle(x + dx * k, y + dy * k, r * k);
  g.fillRoundedRect(x - 66 * k, y + 4 * k, 132 * k, 24 * k, 12 * k);
}

/** The big ship on the moon, and its three pilots. */
const PILOTS = [["db9000", 136, 928, 0.2], ["vulpine", 246, 950, 0], ["forge", 364, 934, -0.2]] as const satisfies ReadonlyArray<readonly [OutfitId, number, number, number]>;
const moon: Scenery = {
  sky: [0x0a0a2e, 0x0f1036],
  still: [{
    draw: (g) => {
      stars(g, 130, 1000, () => 1);
      at(g, 260, 1540, 0.78, 0.2, () => drawMoon(g));
      g.fillStyle(0x4d4f68, 0.5).fillEllipse(312, 868, 300, 34);
      at(g, 310, 800, 0.5, 0.08, () => drawBigShip(g, 700, { faces: 0, bent: true, idle: true, escape: 1, hatch: 1, legs: 1 }));
      g.fillStyle(0x6f728c, 0.55);
      for (const [, x, feet] of PILOTS) g.fillEllipse(x - 14, feet, 74, 11);
    },
  }],
  live: (g, time) => {
    const s = time / 1000;
    for (let i = 0; i < 6; i++) {
      const t = (s * 0.07 + i / 6) % 1;
      g.fillStyle(0x8f8aa6, 0.32 * sin(PI * t)).fillCircle(268 + t * 34 + sin(s * 0.7 + i) * 4, 738 - t * 150, 6 + t * 17);
    }
    PILOTS.forEach(([wearing, x, feet, facing], i) => drawPilot(g, { x, feet, scale: 1.12, wearing, facing, lean: sin(s * 0.9 + i * 2.1) * 0.05 }));
  },
};

/** The first saucer, in the dunes. */
const CRASH = { x: 145, y: -30 };
const desert: Scenery = {
  sky: [0x3f3672, 0xe08a58],
  still: [{
    draw: (g) => {
      stars(g, 60, 520, (x) => clamp(1 - x / 420));
      const mesa = (x: number, from: number, to: number, high: number) => (x > from && x < to ? high * min(1, (x - from) / 14, (to - x) / 14) : 0);
      land(g, 0x6b3040, 30, 770, (x) => 800 - mesa(x, 118, 236, 150) - mesa(x, 486, 574, 95) + sin(x / 60) * 6 + max(0, 60 - x) * 2);
      land(g, 0x8a4a3c, 10, 770, (x) => 835 - 50 * sin((x - 10) / 200) + max(0, 60 - x) * 3);
      land(g, 0xa8603e, -10, 770, (x) => 900 - 26 * sin((x + 40) / 150) + max(0, 50 - x) * 2.4);
      for (const [x, y, k] of [[410, 845, 1.1], [115, 838, 0.8]] as const) {
        const post = (dx: number, dy: number, w: number, h: number) => g.fillStyle(0x3d6b45).fillRoundedRect(x + dx * k, y + dy * k, w * k, h * k, 7 * k);
        post(-9, -100, 18, 110);
        post(-36, -62, 34, 12);
        post(-36, -84, 13, 32);
        post(5, -46, 32, 12);
        post(25, -74, 13, 38);
      }
      g.save().translateCanvas(CRASH.x, CRASH.y);
      crash = drawCrash(g);
      g.restore();
    },
  }],
  live: (g, time) => {
    g.save().translateCanvas(CRASH.x, CRASH.y);
    crash(g, time);
    g.restore();
  },
};
let crash: (live: G, time: number) => void = () => {};

/** The sea, cut open down to the trench, with a shore on both sides. The saucer waits on top for its crew. */
const SEA = 560;
/** The wall on the desert's side goes up from the dunes to the shore at 32, and down into the trench from there. */
const shore = (x: number) => SEA - 14 + (x < 32 ? (32 - x) * 3.8 : 1060 * max(0, (x - 20) / 420) ** 1.5);
const otherShore = (x: number) => SEA - 10 + 1060 * max(0, (620 - x) / 330) ** 1.7;
const ROPED = Array.from({ length: 5 }, (_, i) => ({ x: 250 - i * 37, baby: i === 4 }));
const ocean: Scenery = {
  sky: [0x3f9ad8, 0xc8ecf4],
  still: [{
    draw: (g) => {
      glow(g, 490, 300, 130, 0xfff3c0, 0.7);
      g.fillStyle(0xfff6d0).fillCircle(490, 300, 46);
      cloud(g, 110, 330, 0.9);
      cloud(g, 330, 245, 0.75);
      for (let y = SEA; y < HEIGHT; y += 5) g.fillStyle(waterAt(((y - SEA) / 540) ** 2 * 9000)).fillRect(32, y, 640, 6);
      for (const [colour, down] of [[0xa8603e, 0], [0x7d4636, 26], [0x5b3440, 110]] as const) land(g, colour, -BLEED, 340, (x) => shore(x) + down * (x < 32 ? 1 : 0.92));
      for (const [colour, down] of [[0x4c7c3a, 0], [0x5a4a34, 20], [0x433728, 100]] as const) land(g, colour, 370, APART + 100, (x) => otherShore(x) + down);
    },
  }],
  live: (g, time) => {
    const t = time / 1000;
    for (let i = 0; i < 4; i++) {
      const x = 130 + i * 75 + sin(t * 0.3 + i) * 10;
      poly(g, 0xffffff, [[x, SEA + 4], [x + 30, SEA + 4], [x + 70 + i * 15, SEA + 230], [x + 10 + i * 15, SEA + 230]], 0.05);
    }
    const swim = (x: number, y: number, k: number, what: keyof typeof ANIMALS) => at(g, x + sin(t * 0.35 + y) * 12, y + sin(t * 0.6 + x) * 6, k, 0.05, () => ANIMALS[what](g, t + x));
    swim(390, 690, 0.75, "turtle");
    swim(410, 850, 0.7, "atolla");
    swim(318, 955, 0.65, "dumbo");
    for (let i = 0; i < 9; i++) {
      const y = 1080 - ((t * (16 + rand(i) * 22) + rand(i * 3) * 500) % 500);
      bubble(g, 330 + (rand(i * 7) - 0.5) * 100 + sin(t * 1.4 + i) * 5, y, 2 + rand(i * 5) * 4, 0.5);
    }
    const poses = ROPED.map(({ x, baby }, i): Pose => ({ x, feet: shore(x) + 6, size: 0.82, helmet: true, baby, tone: i, t: t + i, tip: 0.05 + sin(t * 1.1 + i) * 0.05, facing: 0.5, eyes: (["open", "teeth", "open", "drip", "open"] as const)[i] })).reverse();
    // The one who is highest leads
    tie(g, poses, () => 12);
    for (const pose of [...poses].reverse()) roper(g, pose);
    const lead = poses[0]!, lamp = headlamp(g, lead), head = headOf(lead);
    glow(g, lamp.x, lamp.y, 13, 0xfff3c0, 0.9 * clamp(head.y / 400));
    at(g, 330, SEA - 14 + sin(t * 1.5) * 3, 0.76, sin(t * 1.15) * 0.05, () => saucer(g, t, { faces: [null, null, null] }));
    for (let x = 40; x < 640; x += 25) if (otherShore(x) > SEA + 2) g.fillStyle(0xeafcff, 0.85).fillEllipse(x, SEA + 2 + sin(x + t * 1.6) * 2.5, 30, 6);
  },
};

/** The clearing where the third saucer sank, seen through a gap in the trees. */
const GAP = { from: 20, to: 610, top: 430 };
const TRUNKS = [12, 40, 586, 618];
const jungle: Scenery = {
  sky: [0x4f8fcc, 0xd8e8c0],
  still: [{
    ...GAP,
    draw: (g) => {
      g.save().translateCanvas(10, 0);
      fishing = drawFishing(g);
      g.restore();
    },
  }, {
    draw: (g) => {
      cloud(g, 190, 255, 0.8);
      cloud(g, 480, 330, 0.7);
      for (let i = 0; i < 34; i++) g.fillStyle([0x1f4a36, 0x2a6040, 0x3f7450][i % 3]!).fillCircle(-15 + i * 19.6, 440 - rand(i) * 46 + (i < 3 || i > 30 ? 50 : 0), 34 + rand(i * 3) * 26);
      for (const x of TRUNKS) {
        g.fillStyle(0x3a2a22).fillRect(x - 9, 440, 20, 700);
        for (let k = 0; k < 7; k++) g.fillStyle([0x1f4a36, 0x2a6040][k % 2]!).fillEllipse(x + (k % 2 ? 24 : -20), 520 + k * 92, 74, 38);
      }
    },
  }],
  live: (g, time) => {
    const t = time / 1000;
    g.save().translateCanvas(10, 0);
    fishing(g, time);
    g.restore();
    for (let i = 0; i < 9; i++) {
      const x = 80 + i * 58, long = 60 + rand(i) * 80, sway = sin(t * 0.8 + i) * 6;
      line(g, 4, 0x5fa83c, Array.from({ length: 7 }, (_, k): P => [x + sway * (k / 6) ** 2, 445 + (k / 6) * long]));
    }
  },
};
let fishing: (live: G, time: number) => void = () => {};

/** What each zone looks like from here. One without a picture shows the one of its card. */
const PLACES: Record<string, Scenery> = { space: moon, desert, ocean, jungle };
const unknown = (id: string): Scenery => ({ sky: (LOOKS[id] ?? LOOKS.space!).sky, still: [], live: () => {} });

export interface Zone {
  id: string;
  look: string;
  /** It is under clouds. */
  hidden: boolean;
}

/** All of the clouds over a zone. */
interface Bank {
  /** Those of a zone that isn't open yet stay where they are. */
  puffs: Array<{ image: Phaser.GameObjects.Image; x: number; y: number; k: number; beat: number }>;
  /** How long ago they began to part, in ms. */
  parting: number | null;
  /** What they look like from far away. */
  color: number;
}
const PARTING = 1900;
const PUFF = 80;

/** Clouds of the one colour that stands for the zone. They cover all of it, and a bit of the one before. */
function cloudBank(scene: Phaser.Scene, page: Phaser.GameObjects.Container, zone: Zone, left: number): Bank {
  if (!scene.textures.exists("puff")) {
    const paper = scene.textures.createCanvas("puff", PUFF * 2, PUFF * 2)!;
    const c = paper.getContext();
    // Darker underneath, so that they look round
    const shade = c.createLinearGradient(0, 0, 0, PUFF * 2);
    shade.addColorStop(0.25, "#ffffff");
    shade.addColorStop(1, "#cfcfda");
    c.fillStyle = shade;
    c.arc(PUFF, PUFF, PUFF - 2, 0, PI * 2);
    c.fill();
    paper.refresh();
  }
  const color = withLook(zone.look, plainColor);
  const spots: Array<{ x: number; y: number }> = [];
  for (let col = 0; col < 9; col++) for (let row = 0; row < 14; row++) spots.push({ x: 22 + col * 85, y: -6 + row * 86 });
  // Any of them can be in front, but always the same ones
  const puffs = spots.map((spot, i) => ({ ...spot, i })).sort((a, b) => rand(a.i * 5) - rand(b.i * 5)).map(({ x, y, i }) => {
    const k = (78 + rand(i) * 16) / PUFF;
    const image = scene.add.image(0, 0, "puff").setTint(mix(color, 0xffffff, 0.42 + rand(i * 9) * 0.3 + (y < 300 ? 0.08 : 0)));
    page.add(image);
    return { image, x: left + x + (rand(i * 3) - 0.5) * 18, y: y + (rand(i * 7) - 0.5) * 18, k, beat: rand(i * 11) * 9 };
  });
  return { puffs, parting: null, color: mix(color, 0xffffff, 0.55) };
}

/** Whether there are any left. */
function drift({ puffs, parting }: Bank, time: number, middle: number): boolean {
  let left = false;
  for (const { image, x, y, k, beat } of puffs) {
    const away = parting === null ? 0 : clamp((parting - rand(beat) * 500) / (PARTING - 500));
    const [dx, dy] = [x - middle, y - 520], far = Math.hypot(dx, dy) || 1, go = ease(away) * 420;
    image.setPosition(x + sin(time / 1900 + beat) * 5 + (dx / far) * go * 1.3, y + cos(time / 2300 + beat) * 4 + (dy / far) * go * 0.5).setScale(k * (1 + away * 0.5)).setAlpha(1 - away);
    left ||= away < 1;
  }
  return left;
}

/**
 * Draws the landscape with these zones in it, from left to right, on a page to be moved. `move` puts the middle of the screen at a place on the
 * page and gives the colours of the sky there. `part` blows the clouds away over the zone with some index.
 */
export function drawPlanet(scene: Phaser.Scene, zones: readonly Zone[]) {
  const page = scene.add.container(0, 0).setDepth(-10);
  const views = zones.map((zone) => PLACES[zone.id] ?? unknown(zone.look));

  // Each zone has its own sky in the middle, and they run into each other. After the last one it stays the same
  const skyAt = (x: number): [number, number] => {
    const place = max(0, min(zones.length - 1, (x - MIDDLE) / APART)), i = min(zones.length - 1, Math.floor(place)), j = min(zones.length - 1, i + 1);
    return [0, 1].map((k) => mix(views[i]!.sky[k]!, views[j]!.sky[k]!, place - i)) as [number, number];
  };
  const sky = scene.add.graphics();
  page.add(sky);
  const end = zones.length * APART;
  const step = APART / 8;
  for (let x = -APART / 2; x < end + APART / 2; x += step) {
    const [[a, c], [b, d]] = [skyAt(x), skyAt(x + step)];
    sky.fillGradientStyle(a, b, c, d, 1).fillRect(x, 0, step + 0.5, HEIGHT);
  }

  const parts = views.map((view, i) => {
    const left = i * APART;
    const pictures = view.still.map(({ from = -BLEED, to = APART + BLEED, top = 0, draw }) => {
      const g = scene.make.graphics({}, false).setScale(RES);
      withLook(zones[i]!.look, () => draw(g));
      const picture = scene.add.renderTexture(left + from, top, (to - from) * RES, (HEIGHT - top) * RES).setOrigin(0).setScale(1 / RES);
      picture.draw(g, -from * RES, -top * RES);
      g.destroy();
      return picture;
    });
    if (!PLACES[zones[i]!.id]) pictures.push(withLook(zones[i]!.look, () => drawCard(scene, left + MIDDLE + 100, 560, 700, 220)));
    const live = scene.add.graphics({ x: left, y: 0 });
    page.add([...pictures, live]);
    return { left, pictures, live, view, look: zones[i]!.look };
  });
  const banks = new Map(zones.flatMap((zone, i) => (zone.hidden ? [[i, cloudBank(scene, page, zone, i * APART)] as const] : [])));

  let middle = MIDDLE;
  const draw = (time: number, delta = 0) => {
    for (const [i, { left, pictures, live, view, look }] of parts.entries()) {
      const near = middle + WIDTH / 2 > left - BLEED && middle - WIDTH / 2 < left + APART + BLEED;
      const bank = banks.get(i);
      // Clouds that stay hide all of it, also what would show beside them
      const shows = near && bank?.parting !== null;
      for (const picture of pictures) picture.setVisible(shows);
      live.clear().setVisible(shows);
      if (shows) withLook(look, () => view.live(live, time));
      if (!bank) continue;
      if (bank.parting !== null) bank.parting += delta;
      const seen = middle + WIDTH / 2 > left - BLEED;
      for (const { image } of bank.puffs) image.setVisible(seen);
      if (!drift(bank, time, left + MIDDLE)) {
        for (const { image } of bank.puffs) image.destroy();
        banks.delete(i);
      }
    }
  };
  scene.events.on("update", draw);
  scene.events.once("shutdown", () => scene.events.off("update", draw));

  return {
    page,
    move(to: number): [number, number] {
      middle = to;
      page.x = WIDTH / 2 - to;
      // On a tall phone the clouds go on over the top of the game
      let colors = skyAt(to);
      for (const [i, { parting, color }] of banks) {
        const much = clamp(1.4 - Math.abs(to - (i * APART + MIDDLE)) / (APART * 0.6)) * (1 - clamp((parting ?? 0) / PARTING));
        colors = colors.map((c) => mix(c, color, much)) as [number, number];
      }
      return colors;
    },
    part(i: number) {
      const bank = banks.get(i);
      if (bank) bank.parting ??= 0;
    },
    clouded: (i: number) => banks.get(i)?.parting === null,
  };
}
