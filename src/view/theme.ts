import Phaser from "phaser";
import creepster from "@fontsource/creepster/files/creepster-latin-400-normal.woff2?inline";
import { goop } from "./goo.ts";

/** Canvas pixels per world unit, so it stays sharp on phone screens. */
export const RES = 2;

/** Some of these change with the world. See looks.ts. */
export const COLORS = {
  SPACE: 0x0a0a2e,
  ACCENT: 0xff9a55,
  CREAM: 0xffe6cc,
  GLORP: 0x9cc968,
  GLORP_DARK: 0x5b9040,
  GLORP_LIGHT: 0xd2e6a0,
  EYE: 0x05060a,
  PLATFORM: 0x666688,
  PLATFORM_TOP: 0x9a9acb,
  ASTEROID: 0x887766,
  ASTEROID_DARK: 0x6b5c4e,
  WALL: 0x2f6f73,
  WALL_EDGE: 0x7fe3dc,
  /** Slime is only for looks. The sticky goo in levels is purple. */
  SLIME: 0x6fbf3a,
  SLIME_DARK: 0x2c5a24,
  GROUND: 0x24451f,
  GOO: 0xb45cff,
  GOO_DARK: 0x7a2fc4,
  ICE: 0xa9e8ff,
  ICE_TOP: 0xf0fcff,
  HEAVY: 0xa0563c,
  HEAVY_DARK: 0x74382a,
  ORIGIN: 0x44ee77,
  STAR: 0xffd700,
  GOAL: 0xff9ecb,
  /** Every pup is green all over. Only the shade differs a little. */
  PUPS: [0x7fb850, 0x6fab4c, 0x8fc45a, 0x74b264],
  /** Magnets, and the collars of the pups they pull. */
  MAGNETS: [0x44ddff, 0xff4646],
  /** The skin of the pups that wear those collars. */
  MAGNET_PUPS: [0x4fa8ee, 0xe2574f],
};

/** Drippy lettering for anything big enough to read in it, and a plain face for small print. */
const SPOOKY = "Creepster";
const PLAIN = '"Avenir Next", "Trebuchet MS", system-ui, sans-serif';
const SPOOKY_FROM = 19;

/** The lettering has to be there before Phaser draws any text with it. */
export async function loadLettering() {
  const face = new FontFace(SPOOKY, `url(${creepster})`);
  document.fonts.add(await face.load());
}

/** World coordinates stay the same whatever RES is. */
export function setupCamera(scene: Phaser.Scene) {
  scene.cameras.main.setOrigin(0, 0).setZoom(RES).setBackgroundColor(COLORS.SPACE);
}

export function label(
  scene: Phaser.Scene, x: number, y: number, text: string, size: number, color = "#ffffff",
  spooky = size >= SPOOKY_FROM,
): Phaser.GameObjects.Text {
  return scene.add
    .text(x, y, text, {
      fontFamily: spooky ? `${SPOOKY}, ${PLAIN}` : PLAIN,
      fontSize: `${spooky ? size * 1.1 : size}px`,
      fontStyle: spooky ? "normal" : "bold",
      letterSpacing: spooky ? 0.6 : 0,
      padding: { x: 2, y: 3 },
      color,
      align: "center",
    })
    .setResolution(RES)
    .setOrigin(0.5);
}

export function button(
  scene: Phaser.Scene, x: number, y: number, w: number, h: number,
  text: string, onClick: () => void, primary = false,
): Phaser.GameObjects.Container {
  const bg = scene.add.graphics();
  const paint = (hover: boolean) => {
    bg.clear();
    bg.fillStyle(primary ? COLORS.ACCENT : 0x23235c, hover ? 1 : 0.88);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 12);
    bg.lineStyle(2, primary ? COLORS.CREAM : 0x6666aa, hover ? 1 : 0.6);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 12);
    goop(bg, { x: -w / 2 + 8, y: h / 2 - 1.5, length: w - 16, color: primary ? COLORS.ACCENT : 0x4a4a92, longest: 11, seed: Math.round(x + y * 3 + w), gap: 19 });
  };
  paint(false);
  const caption = label(scene, 0, 0, text, Math.min(22, h * 0.48), primary ? "#24140c" : "#ffffff");
  const zone = scene.add.zone(0, 0, w, h).setInteractive({ useHandCursor: true });
  zone.on("pointerover", () => paint(true));
  zone.on("pointerout", () => paint(false));
  zone.on("pointerup", onClick);
  return scene.add.container(x, y, [bg, caption, zone]).setData("caption", caption);
}

/** Big lettering the colour of slime. */
export function gooTitle(scene: Phaser.Scene, x: number, y: number, text: string, size: number) {
  const title = label(scene, x, y, text, size).setStroke("#173513", size * 0.11);
  const { height } = title;
  const fill = title.context.createLinearGradient(0, height * 0.15, 0, height * 0.85);
  fill.addColorStop(0, "#d8f59a");
  fill.addColorStop(0.55, "#8fd64a");
  fill.addColorStop(1, "#5fae30");
  title.setFill(fill);
  return title;
}

export function starShape(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number) {
  const pts: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const d = i % 2 ? r * 0.48 : r;
    pts.push(new Phaser.Math.Vector2(x + Math.cos(a) * d, y + Math.sin(a) * d));
  }
  g.fillPoints(pts, true);
}
