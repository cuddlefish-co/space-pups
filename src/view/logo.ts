import Phaser from "phaser";
import { drawHead } from "./PupView.ts";
import { RES } from "./theme.ts";

type C = CanvasRenderingContext2D;
type Letter = "S" | "P" | "A" | "C" | "E" | "U";
/** The middle line of each stroke of a letter, in a box 64 wide and 100 tall. */
type Strokes = Record<Letter, string[]>;

const ROUND: Strokes = {
  S: ["M58 14 C48 -5 6 -5 6 24 C6 52 58 48 58 76 C58 105 14 105 5 86"],
  P: ["M6 100 L6 0 L30 0 C70 0 70 58 30 58 L6 58"],
  A: ["M5 100 L5 32 C5 -11 59 -11 59 32 L59 100", "M5 64 L59 64"],
  C: ["M60 20 C48 -8 5 -8 5 50 C5 108 48 108 60 80"],
  E: ["M56 0 L6 0 L6 100 L56 100", "M6 50 L46 50"],
  U: ["M5 0 L5 66 C5 112 59 112 59 66 L59 0"],
};

const PLATES: Strokes = {
  S: ["M66 4 L15 4 L4 15 L4 39 L15 50 L49 50 L60 61 L60 85 L49 96 L-2 96"],
  P: ["M4 109 L4 4 L49 4 L60 15 L60 47 L49 58 L4 58"],
  A: ["M4 109 L4 24 L24 4 L40 4 L60 24 L60 109", "M4 66 L60 66"],
  C: ["M66 4 L15 4 L4 15 L4 85 L15 96 L66 96"],
  E: ["M66 4 L4 4 L4 96 L66 96", "M4 50 L54 50"],
  U: ["M4 -9 L4 85 L15 96 L49 96 L60 85 L60 -9"],
};

/** Letters made of tentacles: the line of each one, and how thick it is along the way. */
const LIMBS: Record<Letter, Array<[line: string, ...thick: number[]]>> = {
  S: [["M0 80 C12 110 66 106 62 74 C58 48 6 56 6 26 C6 -8 60 -10 61 18 C61 34 42 34 43 21", 25, 27, 22, 8]],
  P: [["M8 106 C5 70 2 30 9 16 C22 -12 68 -6 66 28 C64 58 34 64 29 46 C27 35 40 30 44 39", 28, 25, 21, 8]],
  A: [["M66 106 C60 66 52 16 34 0", 28, 21], ["M2 106 C8 66 16 16 34 0", 28, 21], ["M12 74 C26 62 44 62 58 72", 14, 12]],
  C: [["M66 80 C54 110 4 112 4 54 C4 -8 58 -12 62 18 C63 35 43 35 45 21", 25, 28, 23, 8]],
  E: [["M62 88 C46 106 8 108 7 78 C6 46 2 14 20 4 C38 -5 64 -2 62 16 C60 29 45 27 47 16", 24, 27, 21, 8], ["M8 53 C26 43 54 42 55 55 C55 65 43 63 45 55", 19, 14, 7]],
  U: [["M-7 18 C-12 0 12 -8 12 16 C10 44 -2 104 33 104 C68 104 56 44 54 16 C54 -8 78 0 73 18", 8, 22, 28, 22, 8]],
};

function trace(c: C, strokes: string[], width: number, color: string | CanvasGradient) {
  c.lineWidth = width;
  c.strokeStyle = color;
  for (const s of strokes) c.stroke(new Path2D(s));
}

const fade = (c: C, ...colors: string[]) => {
  const fill = c.createLinearGradient(0, -14, 0, 114);
  colors.forEach((color, i) => fill.addColorStop(i / (colors.length - 1), color));
  return fill;
};

/** Every point along a limb, with how thick it is there and which way it goes. */
function limb([line, ...thick]: (typeof LIMBS)[Letter][number]) {
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", line);
  const long = path.getTotalLength();
  return Array.from({ length: Math.ceil(long * 2) + 1 }, (_, i) => {
    const d = Math.min(long, i / 2);
    const [p, q] = [path.getPointAtLength(Math.max(0, d - 0.5)), path.getPointAtLength(Math.min(long, d + 0.5))];
    const at = (d / long) * (thick.length - 1);
    const k = Math.min(thick.length - 2, Math.floor(at));
    return { d, x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, r: (thick[k]! + (thick[k + 1]! - thick[k]!) * (at - k)) / 2, way: Math.atan2(q.y - p.y, q.x - p.x) };
  });
}

interface Style {
  name: string;
  /** The room between the middle lines of two letters. */
  gap: number;
  /** Draws a letter in passes, so that no letter's outline covers its neighbour. */
  passes: number;
  draw: (c: C, letter: Letter, pass: number) => void;
  /** Leans to the right. */
  slant?: number;
  /** Where pups look out of the letters. */
  heads?: Partial<Record<Letter, { x: number; y: number; size: number }>>;
}

/** Ways to write the name of the game. */
export const LOGOS = {
  tentacles: {
    name: "Tentacles", gap: 30, passes: 2,
    draw(c, letter, pass) {
      const dot = (x: number, y: number, r: number) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); };
      if (!pass) {
        c.fillStyle = "#12300f";
        for (const l of LIMBS[letter]) for (const { x, y, r } of limb(l)) dot(x, y, r + 5);
        return;
      }
      const skin = fade(c, "#dcf29c", "#96cf58", "#5b9d3a");
      for (const l of LIMBS[letter]) {
        const points = limb(l);
        c.fillStyle = skin;
        for (const { x, y, r } of points) dot(x, y, r);
        // A shine along one side, and suckers along the other
        c.fillStyle = "#f4ffd0";
        for (const { x, y, r, way } of points) if (r > 5) dot(x + Math.sin(way) * r * 0.55, y - Math.cos(way) * r * 0.55, r * 0.13);
        let next = 9;
        for (const { d, x, y, r, way } of points) {
          if (d < next) continue;
          next = d + r * 1.05;
          const [sx, sy] = [x - Math.sin(way) * r * 0.42, y + Math.cos(way) * r * 0.42];
          c.fillStyle = "#3f7a2c";
          dot(sx, sy, r * 0.32);
          c.fillStyle = "#e9f7c0";
          dot(sx, sy, r * 0.2);
        }
      }
    },
  },
  hideout: {
    name: "Hideout", gap: 37, passes: 2,
    draw(c, letter, pass) {
      c.lineCap = c.lineJoin = "round";
      const strokes = ROUND[letter];
      if (!pass) {
        c.save();
        c.translate(0, 7);
        trace(c, strokes, 44, "#1d1048");
        c.restore();
        trace(c, strokes, 44, "#1d1048");
        return;
      }
      trace(c, strokes, 33, "#d9703a");
      c.save();
      c.translate(0, -3);
      trace(c, strokes, 28, fade(c, "#fff1d6", "#ffc58a", "#ff9a55"));
      c.restore();
    },
    // One fills the top of the A, and one looks out over the edge of the U.
    heads: { A: { x: 32, y: 35, size: 1.4 }, U: { x: 32, y: 14, size: 1.4 } },
  },
  saucer: {
    name: "Saucer steel", gap: 36, passes: 3, slant: -0.12,
    draw(c, letter, pass) {
      c.lineCap = "butt";
      c.lineJoin = "miter";
      const strokes = PLATES[letter];
      if (pass === 0) {
        // Its thickness, going away down to the right
        for (let i = 9; i >= 0; i--) {
          c.save();
          c.translate(i * 0.7, i);
          trace(c, strokes, 35, "#14102e");
          c.restore();
        }
        return;
      }
      if (pass === 1) {
        c.save();
        c.translate(3.5, 5);
        trace(c, strokes, 26, "#4a4f78");
        c.restore();
        trace(c, strokes, 27, fade(c, "#f4f7ff", "#b4bbda", "#ffffff", "#8a91b8", "#c3cae6"));
        return;
      }
      trace(c, strokes, 9, "#262a4c");
      c.save();
      // Lights in a groove along the middle
      c.shadowColor = "#7dff8e";
      c.shadowBlur = 14;
      c.lineCap = "round";
      c.setLineDash([0.1, 13]);
      c.lineDashOffset = -6;
      trace(c, strokes, 5.6, "#b6ffbf");
      c.restore();
    },
  },
  rainbow: {
    name: "Rainbow rings", gap: 36, passes: 7,
    draw(c, letter, pass) {
      c.lineCap = c.lineJoin = "round";
      const [width, color] = ([[40, "#ffffff"], [34, "#ff3b3b"], [28, "#ff9a1f"], [22, "#ffee33"], [16, "#46e83c"], [10, "#2aa5ff"], [4.5, "#7a4dff"]] as const)[pass]!;
      trace(c, ROUND[letter], width, color);
    },
  },
} satisfies Record<string, Style>;
export type LogoId = keyof typeof LOGOS;
export const LOGO_IDS = Object.keys(LOGOS) as LogoId[];

/** The one in use. The gallery shows the others, which are kept for later. */
export const LOGO: LogoId = "rainbow";

const WIDE = 64;
const SPACE = 46;
/** Room round the letters for outlines. */
const EDGE = 34;

/** SPACE PUPS in letters of its own, `width` wide, on one line or two. */
export function drawLogo(scene: Phaser.Scene, x: number, y: number, width: number, { lines = ["SPACE", "PUPS"], id = LOGO }: { lines?: string[]; id?: LogoId } = {}) {
  const style: Style = LOGOS[id];
  const long = (line: string) => [...line].reduce((sum, ch) => sum + (ch === " " ? SPACE : WIDE + style.gap), -style.gap);
  const full = Math.max(...lines.map(long));
  // Shorter lines are written bigger, so that all of them are equally wide.
  let down = 0;
  const rows = lines.map((line) => {
    const scale = Math.min(1.2, full / long(line));
    const row = { line, scale, left: (full - long(line) * scale) / 2, top: down };
    down += 100 * scale + style.gap + 14;
    return row;
  });
  const tall = down - style.gap - 14;
  const scale = width / full;
  const spots = rows.flatMap(({ line, scale: big, left, top }) => {
    let at = left;
    return [...line].flatMap((ch) => {
      const spot = { letter: ch as Letter, x: at, y: top, big };
      at += (ch === " " ? SPACE : WIDE + style.gap) * big;
      return ch === " " ? [] : [spot];
    });
  });

  const key = `logo ${id} ${lines.join("/")} ${width}`;
  if (!scene.textures.exists(key)) {
    const px = scale * RES;
    const texture = scene.textures.createCanvas(key, Math.ceil((full + EDGE * 2) * px), Math.ceil((tall + EDGE * 2) * px))!;
    const c = texture.getContext();
    for (let pass = 0; pass < style.passes; pass++) {
      for (const spot of spots) {
        c.setTransform(px, 0, 0, px, (EDGE + spot.x) * px, (EDGE + spot.y) * px);
        c.scale(spot.big, spot.big);
        if (style.slant) c.transform(1, 0, style.slant, 1, -style.slant * 50, 0);
        c.save();
        style.draw(c, spot.letter, pass);
        c.restore();
      }
    }
    texture.refresh();
  }
  const logo = scene.add.container(x, y, [scene.add.image(0, 0, key).setScale(1 / RES)]);
  for (const { letter, x: left, y: top, big } of spots) {
    const head = style.heads?.[letter];
    if (!head) continue;
    const g = scene.add.graphics({ x: (left + head.x * big - full / 2) * scale, y: (top + head.y * big - tall / 2) * scale }).setScale(head.size * big * scale);
    drawHead(g, null, false, letter === "U" ? "asleep" : "open");
    logo.add(g);
  }
  return logo.setData("tall", tall * scale);
}
