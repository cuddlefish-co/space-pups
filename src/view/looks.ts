import Phaser from "phaser";
import { WORLD } from "../core/rules.ts";
import { drawCrash } from "./crash.ts";
import { type Place, drawClimb, drawDepth, waterOf } from "./climb.ts";
import { drawRopedCard } from "./roped.ts";
import { drawFishing, drawFishingCard } from "./fishing.ts";
import { COVER, COVERS, drawGrudge, drawMoonFloor, drawMoonGround, drawSmoulder } from "./stranded.ts";
import { drawMoonwalk } from "./moonwalk.ts";
import { drawDesertPage } from "./desertPage.ts";
import type { Levels, Trek } from "./trek.ts";
import { RES, COLORS } from "./theme.ts";
import type { TrackName } from "./music.ts";
import type { SlingId } from "./slings.ts";
import type { BoxId } from "./boxes.ts";

type G = Phaser.GameObjects.Graphics;

/** How a world looks and sounds. Add one here and worlds can use its name. */
export interface Look {
  /** What the level builder calls it. */
  name: string;
  /** From the top of the screen to the bottom. */
  sky: [number, number];
  colors: Partial<Record<Tinted, number>>;
  /** Decorates big round rocks and the tops of platforms. */
  rocks: "craters" | "moss" | "stripes" | "coral";
  /** The ground of its levels, if it isn't covered in goo. */
  ground?(g: G): void;
  /** What launches the pups. */
  sling: SlingId;
  /** What items are hidden in. */
  box: BoxId;
  /** Plays on the world's page of the menu. */
  theme: TrackName;
  /** Plays quietly during its levels. */
  music: TrackName;
  /** The top of the part of the scenery shown on the world's card. */
  card: number;
  /** A picture of its own for the card instead, 600 wide. The words cover its right half. */
  cover?(g: G): void;
  /** How far what is behind its levels fades into the sky, from 0 to 1. */
  haze?: number;
  /** What is behind its levels, where the sky is nearly empty so nothing can be taken for part of the level. */
  behind?(g: G, rng: Phaser.Math.RandomDataGenerator, place: Place): ((live: G, time: number) => void) | void;
  /** The sky of a level, if it isn't the same for all of them. */
  skyOf?(place: Place): [number, number];
  /**
   * For a world whose levels go up its page, with the first one at the bottom: draws a page as `tall` as from the last level's card
   * down to the first, instead of `scene`. `next` is the level to win next, out of `count`. Call what it returns when the page moves: see `drawClimb`.
   */
  climb?(scene: Phaser.Scene, tall: number, count: number, next: number): (top: number) => [number, number];
  /** For a world whose levels go down its page, with the first one at the top: draws a page that scrolls with them, instead of `scene`. */
  trek?(scene: Phaser.Scene, levels: Levels): Trek;
  /**
   * Draws the scenery of the world's page. Returns something to run every frame, if it moves.
   * Without `wreck` the crashed ship is left out.
   */
  scene(g: G, rng: Phaser.Math.RandomDataGenerator, wreck: boolean): ((live: G, time: number) => void) | void;
}

const TINTED = [
  "SPACE", "PLATFORM", "PLATFORM_TOP", "ASTEROID", "ASTEROID_DARK", "WALL", "WALL_EDGE",
  "HEAVY", "HEAVY_DARK", "SLIME", "SLIME_DARK", "GROUND",
] as const;
type Tinted = (typeof TINTED)[number];
const usual = Object.fromEntries(TINTED.map((k) => [k, COLORS[k]])) as Record<Tinted, number>;

const { WIDTH, HEIGHT, GROUND_Y } = WORLD;

/** A hill or a dune, from its left foot to its right foot. */
function mound(g: G, color: number, x: number, y: number, w: number, h: number, lean = 0.5) {
  const points = [new Phaser.Math.Vector2(x, HEIGHT)];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const u = t < lean ? t / lean : (1 - t) / (1 - lean);
    points.push(new Phaser.Math.Vector2(x + t * w, y - h * Math.sin((u * Math.PI) / 2) ** 1.4));
  }
  points.push(new Phaser.Math.Vector2(x + w, HEIGHT));
  g.fillStyle(color).fillPoints(points, true);
}

/** A leaf with a pointed tip, from its stalk outwards. */
function leaf(g: G, color: number, x: number, y: number, length: number, wide: number, angle: number) {
  const points: Phaser.Math.Vector2[] = [];
  for (let i = 0; i <= 20; i++) {
    const t = i <= 10 ? i / 10 : (20 - i) / 10;
    const out = (i <= 10 ? 1 : -1) * wide * Math.sin(Math.PI * t ** 0.7);
    points.push(new Phaser.Math.Vector2(x + Math.cos(angle) * length * t - Math.sin(angle) * out, y + Math.sin(angle) * length * t + Math.cos(angle) * out));
  }
  g.fillStyle(color).fillPoints(points, true);
}

function stars(g: G, rng: Phaser.Math.RandomDataGenerator, count: number, bottom = HEIGHT) {
  for (let i = 0; i < count; i++) {
    g.fillStyle(rng.pick([0xffffff, 0xaaccff, 0xffddbb]), rng.realInRange(0.15, 0.75));
    g.fillCircle(rng.between(0, WIDTH), rng.between(0, bottom), rng.realInRange(0.5, 1.7));
  }
}

const ALL = {
  space: {
    name: "Space",
    card: 830,
    sky: [0x0a0a2e, 0x0a0a2e],
    colors: {},
    rocks: "craters",
    sling: "capsule",
    box: "capsule",
    theme: "theme",
    music: "deepSpace",
    // Only the pilots and the car they hit, far off and low down
    ground: (g) => drawMoonFloor(g),
    // The rise the car is on has to match the ground in front of it
    haze: 0,
    behind: (g, rng) => {
      stars(g, rng, 150);
      return drawSmoulder(g);
    },
    trek: drawMoonwalk,
    // This and the one of the desert only show in the gallery and the builder, and the desert's on its card
    scene: (g, rng) => {
      stars(g, rng, 150);
      drawMoonGround(g);
      return (live, time) => drawGrudge(live, time);
    },
    cover: COVERS[COVER],
  },
  jungle: {
    name: "Jungle",
    card: 930,
    cover: (g) => drawFishingCard(g),
    sky: [0x12352c, 0x071a17],
    colors: {
      SPACE: 0x0b241f, PLATFORM: 0x6b4a30, PLATFORM_TOP: 0x74b84a, ASTEROID: 0x6d7364, ASTEROID_DARK: 0x535949,
      WALL: 0x4d3322, WALL_EDGE: 0xa8794c, SLIME: 0x9ccc2e, SLIME_DARK: 0x35591a, GROUND: 0x24391a,
    },
    rocks: "moss",
    sling: "vines",
    box: "bundle",
    theme: "jungleSwamp",
    music: "jungle",
    // The clearing again, high enough for the one who fishes to be seen over the sling
    haze: 0.84,
    behind: (g) => {
      const up = -112;
      g.save().translateCanvas(0, up);
      const fishing = drawFishing(g, false);
      g.restore();
      return (live, time) => {
        live.save().translateCanvas(0, up);
        fishing(live, time);
        live.restore();
      };
    },
    scene: (g) => drawFishing(g),
  },
  desert: {
    name: "Desert",
    card: 826,
    sky: [0x24123f, 0x9a4a3a],
    colors: {
      SPACE: 0x24123f, PLATFORM: 0xa8683f, PLATFORM_TOP: 0xecc07c, ASTEROID: 0xb8764a, ASTEROID_DARK: 0x8f5636,
      WALL: 0x7d3f35, WALL_EDGE: 0xe59a68, HEAVY: 0x6a3a5c, HEAVY_DARK: 0x4c2843, SLIME: 0xe0a02c, SLIME_DARK: 0x7a4418, GROUND: 0x6a3a20,
    },
    rocks: "stripes",
    sling: "cactuses",
    box: "crate",
    // `desertMachine`, the one before, is still in songs.ts
    theme: "desertCalabaceado",
    music: "desert",
    // Only the ship and its crew, far off and low down
    behind: (g, rng) => {
      stars(g, rng, 80, 520);
      const down = 48;
      // The dune that is being combed
      mound(g, 0x7d3f3a, -170, 960, 700, 76, 0.45);
      mound(g, 0x6e3630, -220, 1010, 1000, 96, 0.3);
      g.save().translateCanvas(0, down);
      const crash = drawCrash(g);
      g.restore();
      return (live, time) => {
        live.save().translateCanvas(0, down);
        crash(live, time);
        live.restore();
      };
    },
    trek: drawDesertPage,
    scene: (g, rng, wreck) => {
      stars(g, rng, 80, 520);
      g.fillStyle(0xffd9a0, 0.1).fillCircle(455, 330, 96).fillStyle(0xffe3b8, 0.75).fillCircle(455, 330, 62);
      g.fillStyle(0xe8bd8c, 0.6).fillCircle(435, 312, 12).fillCircle(475, 345, 17).fillCircle(462, 298, 7);
      // Flat-topped rocks on the horizon
      g.fillStyle(0x6b3040);
      for (const [x, w, h] of [[60, 130, 190], [215, 74, 120], [560, 150, 150]] as const) {
        g.fillPoints([[-0.5, 0], [-0.4, -1], [0.4, -1], [0.5, 0]].map(([a, b]) => new Phaser.Math.Vector2(x + a! * w, 850 + b! * h)), true);
      }
      mound(g, 0x7d3f3a, -160, 850, 560, 74, 0.6);
      mound(g, 0x8a4a3c, 170, 890, 620, 104, 0.35);
      mound(g, 0x6e3630, -220, 1000, 1000, 110, 0.35);
      g.fillStyle(0x4d2a33);
      for (const [x, y, s] of [[548, 842, 0.8], [330, 838, 0.55]] as const) {
        const post = (dx: number, dy: number, w: number, h: number) => g.fillRoundedRect(x + dx * s, y + dy * s, w * s, h * s, Math.min(w, h) * s * 0.5);
        post(-8, -92, 16, 100);
        post(-34, -58, 32, 11);
        post(-34, -78, 12, 30);
        post(4, -44, 30, 11);
        post(23, -70, 12, 36);
      }
      const crash = wreck ? drawCrash(g) : null;
      const grains = Array.from({ length: 22 }, () => ({ x: rng.between(0, WIDTH), y: rng.between(480, 1050), v: rng.realInRange(0.012, 0.035) }));
      return (live, time) => {
        crash?.(live, time);
        for (const s of grains) live.fillStyle(0xffdca0, 0.35).fillCircle((s.x + time * s.v) % WIDTH, s.y + Math.sin(time / 800 + s.x) * 6, 1.3);
      };
    },
  },
  ocean: {
    name: "Ocean",
    card: 700,
    sky: [0x0d5a78, 0x04162f],
    colors: {
      SPACE: 0x08304e, PLATFORM: 0x5d5790, PLATFORM_TOP: 0xf08fa0, ASTEROID: 0x3f7f86, ASTEROID_DARK: 0x2d6169,
      WALL: 0x35506e, WALL_EDGE: 0x8fd0e8, HEAVY: 0x8a4a78, HEAVY_DARK: 0x653357, SLIME: 0x35c79a, SLIME_DARK: 0x115c58, GROUND: 0x4a4a55,
    },
    rocks: "coral",
    sling: "coral",
    box: "chest",
    theme: "oceanTide",
    music: "ocean",
    // Every level is as deep as it is on the page, from the trench up to the shelf
    haze: 0.5,
    skyOf: waterOf,
    behind: (g, _rng, place) => drawDepth(g, place),
    climb: drawClimb,
    cover: drawRopedCard,
    // Its page is the climb, so this only shows in the gallery
    scene: (g, rng) => {
      // Light from above
      for (const [x, w, lean] of [[90, 60, 90], [230, 40, 70], [370, 80, 120], [520, 46, 60]] as const) {
        for (let i = 0; i < 4; i++) {
          const far = 420 + i * 130;
          g.fillStyle(0xbdf0ff, 0.022).fillPoints([[x, 0], [x + w, 0], [x + w + lean + i * 12, far], [x + lean - i * 12, far]].map(([a, b]) => new Phaser.Math.Vector2(a, b)), true);
        }
      }
      mound(g, 0x0a2b4a, 160, 1000, 640, 190, 0.55);
      mound(g, 0x09264a, -260, 1030, 1000, 150, 0.35);
      const kelp = [[34, 420, 0x14615a], [78, 300, 0x10524f], [516, 260, 0x10524f], [562, 470, 0x14615a], [596, 340, 0x10524f]] as const;
      const bubbles = Array.from({ length: 18 }, () => ({ x: rng.between(10, WIDTH - 10), y: rng.between(0, HEIGHT), r: rng.realInRange(2, 6.5), v: rng.realInRange(0.02, 0.05) }));
      return (live, time) => {
        for (const [x, tall, color] of kelp) {
          const at = (h: number) => x + Math.sin(h / 70 + time / 1500 + x) * (4 + h / 26);
          live.lineStyle(5, color).beginPath().moveTo(x, GROUND_Y);
          for (let h = 0; h <= tall; h += 14) live.lineTo(at(h), GROUND_Y - h);
          live.strokePath();
          for (let h = 24; h < tall; h += 26) leaf(live, color, at(h), GROUND_Y - h, 30, 7, h % 52 === 24 ? -0.6 : Math.PI + 0.6);
        }
        for (const b of bubbles) {
          const y = HEIGHT - ((HEIGHT - b.y + time * b.v) % HEIGHT);
          const bx = b.x + Math.sin(time / 700 + b.y) * 6;
          live.lineStyle(1.3, 0xc8f4ff, 0.45).strokeCircle(bx, y, b.r).fillStyle(0xffffff, 0.5).fillCircle(bx - b.r * 0.35, y - b.r * 0.35, b.r * 0.2);
        }
      };
    },
  },
  // As if drawn for an old computer: few colours, square stars and a glowing grid.
  retro: {
    name: "Retro",
    card: 700,
    sky: [0x05020f, 0x1c0638],
    colors: {
      SPACE: 0x05020f, PLATFORM: 0x3a1f7a, PLATFORM_TOP: 0x3df0e0, ASTEROID: 0x7a4ab8, ASTEROID_DARK: 0x55308a,
      WALL: 0x2a1a5e, WALL_EDGE: 0xff5ad0, HEAVY: 0xa03080, HEAVY_DARK: 0x701f5c, SLIME: 0x5cf05a, SLIME_DARK: 0x17602c, GROUND: 0x120428,
    },
    rocks: "craters",
    sling: "neon",
    box: "cube",
    theme: "themeLoud",
    music: "deepSpace",
    scene: (g, rng) => {
      for (let i = 0; i < 110; i++) {
        const s = rng.pick([3, 3, 3, 6]);
        g.fillStyle(rng.pick([0xffffff, 0x3df0e0, 0xff5ad0]), rng.pick([0.35, 0.7])).fillRect(rng.between(0, 199) * 3, rng.between(0, 250) * 3, s, s);
      }
      // A sun cut into strips, going down behind the grid
      const [x, y, r] = [WIDTH / 2, 800, 135];
      for (let dy = -r; dy < 0; dy += 3) {
        if (dy > -96 && (dy + 96) % 24 < (dy + 120) / 12) continue;
        const half = Math.round(Math.sqrt(r * r - dy * dy) / 3) * 3;
        g.fillStyle(dy < -90 ? 0xffb347 : dy < -45 ? 0xff7a5c : 0xe0489a, 0.55).fillRect(x - half, y + dy, half * 2, 3);
      }
      g.fillStyle(0x12032b).fillRect(0, y, WIDTH, HEIGHT - y);
      g.lineStyle(2, 0xb03cc8, 0.5);
      for (let i = -12; i <= 12; i++) g.lineBetween(x + i * 26, y, x + i * 105, HEIGHT);
      for (let i = 0; i < 9; i++) g.lineBetween(0, y + (i / 9) ** 1.9 * (HEIGHT - y), WIDTH, y + (i / 9) ** 1.9 * (HEIGHT - y));
    },
  },
} satisfies Record<string, Look>;

export const LOOKS: Record<string, Look> = ALL;
let current: Look = ALL.space;
export const look = () => current;

/** Everything drawn from now on has the look of this world. */
export function useLook(id = "space") {
  current = LOOKS[id] ?? ALL.space;
  Object.assign(COLORS, usual, current.colors);
}

/** Draws something with the look of another world, and goes back to the one there was. */
export function withLook<T>(id: string, make: () => T): T {
  const was = current;
  useLook(id);
  try {
    return make();
  } finally {
    current = was;
    Object.assign(COLORS, usual, was.colors);
  }
}

/** The one colour that stands for a world nobody has been to yet: the lighter one of its sky. */
export function plainColor(): number {
  const light = (c: number) => Phaser.Display.Color.ValueToColor(c).v;
  const [a, b] = current.sky;
  return light(a) >= light(b) ? a : b;
}

/** How far the things behind a level fade into the sky. */
const HAZE = 0.62;

/** The sky, from its top colour to its bottom one. */
function drawSky(g: G, alpha = 1, sky = current.sky) {
  const [a, b] = sky.map((c) => Phaser.Display.Color.ValueToColor(c)) as [Phaser.Display.Color, Phaser.Display.Color];
  const bands = 60;
  // Whole pixels, so see-through bands never overlap.
  const edge = (i: number) => Math.round((i * HEIGHT) / bands);
  for (let i = 0; i < bands; i++) {
    const c = Phaser.Display.Color.Interpolate.ColorWithColor(a, b, bands - 1, i);
    g.fillStyle(Phaser.Display.Color.GetColor(c.r, c.g, c.b), alpha).fillRect(0, edge(i), WIDTH, edge(i + 1) - edge(i));
  }
}

/** A picture of the world for its card, looking through a gap `height` tall that starts at the look's `card`. */
export function drawCard(scene: Phaser.Scene, x: number, y: number, width: number, height: number) {
  const scale = (width / WIDTH) * RES;
  const sky = scene.make.graphics({}, false).setScale(scale);
  const live = scene.make.graphics({}, false).setScale(scale);
  drawSky(sky);
  const rng = new Phaser.Math.RandomDataGenerator(["space-pups"]);
  const { cover } = current;
  if (cover) {
    stars(sky, rng, 34, height);
    cover(live);
  } else current.scene(sky, rng, true)?.(live, 0);
  const picture = scene.add.renderTexture(x, y, width * RES, height * RES).setScale(1 / RES);
  picture.draw([sky, live], 0, cover ? 0 : -current.card * scale);
  sky.destroy();
  live.destroy();
  return picture;
}

/** Screens taller or wider than the game carry on in the same colours, or in another one `above` it. */
export function matchPage(scene: Phaser.Scene, [top, bottom]: [number, number], above = top) {
  const css = (c: number) => `#${c.toString(16).padStart(6, "0")}`;
  // Beside the game it matches, and above it on a tall phone the sky goes on.
  document.body.style.background = `linear-gradient(${css(top)}, ${css(bottom)}) bottom / 100% min(100vh, ${(100 * HEIGHT) / WIDTH}vw) no-repeat ${css(above)}`;
  scene.cameras.main.setBackgroundColor(above);
}

/** What is behind everything else: the scenery of a world's page, the emptier sky of its `level`s (`place` says which one), or `plain` stars for pages that belong to no world. */
export function drawBackdrop(scene: Phaser.Scene, { moving = true, level = false, plain = false, wreck = true, view = { left: 0, top: 0, zoom: 1 }, place = { at: 0, count: 1 } } = {}) {
  const sky = (level && current.skyOf?.(place)) || current.sky;
  matchPage(scene, sky);
  // It stays the same size however closely a level is looked at
  const layer = (depth: number) => scene.add.graphics({ x: view.left, y: view.top }).setScale(1 / view.zoom).setDepth(depth);
  const g = layer(-10);
  drawSky(g, 1, sky);
  const rng = new Phaser.Math.RandomDataGenerator(["space-pups"]);
  if (plain) return stars(g, rng, 150);
  const move = level ? current.behind?.(g, rng, place) : current.scene(g, rng, wreck);
  if (!move) return;
  if (level) drawSky(layer(-8), current.haze ?? HAZE, sky);
  const live = layer(-9);
  const draw = (time: number) => {
    live.clear();
    move(live, time);
  };
  draw(0);
  if (!moving) return;
  scene.events.on("update", draw);
  scene.events.once("shutdown", () => scene.events.off("update", draw));
}
