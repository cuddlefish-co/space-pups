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

/** A glob of slime in a trough. On, it has oozed over to the right and left the trough full and dripping; off, it is a dull lump at the left. */
export function toggle(scene: Phaser.Scene, x: number, y: number, isOn: () => boolean, onFlip: () => void): Phaser.GameObjects.Container {
  const [half, blob] = [50, 23];
  const g = scene.add.graphics();
  /** `on` runs from 0 to 1, and `jelly` is how squashed the glob is. */
  const at = { on: isOn() ? 1 : 0, jelly: 0 };
  const wave = (px: number, seed: number) => Math.sin(px * 0.13 + seed) * 1.5 + Math.sin(px * 0.31 + seed * 2) * 0.8;
  const drips = [{ x: -33, wide: 5, long: 15 }, { x: -13, wide: 4, long: 8 }, { x: 6, wide: 4.5, long: 19 }, { x: 30, wide: 6, long: 13 }];
  /** Everything between two ends, as thick above and below as `up` and `down` say. */
  const body = (from: number, to: number, up: (px: number) => number, down: (px: number) => number) => {
    const points: Phaser.Math.Vector2[] = [];
    const steps = Math.ceil((to - from) / 1.2);
    const px = (i: number) => from + ((to - from) * i) / steps;
    for (let i = 0; i <= steps; i++) points.push(new Phaser.Math.Vector2(px(i), -up(px(i))));
    for (let i = steps; i >= 0; i--) points.push(new Phaser.Math.Vector2(px(i), down(px(i))));
    return points;
  };
  /** Half the height of a round end or glob at a place. */
  const round = (px: number, cx: number, rx: number, ry: number) => (Math.abs(px - cx) < rx ? ry * Math.sqrt(1 - ((px - cx) / rx) ** 2) : 0);
  const capsule = (px: number, from: number, to: number, r: number) => (px < from + r ? round(px, from + r, r, r) : px > to - r ? round(px, to - r, r, r) : r);
  const mix = (from: number, to: number) => {
    const c = Phaser.Display.Color.Interpolate.ColorWithColor(Phaser.Display.Color.ValueToColor(from), Phaser.Display.Color.ValueToColor(to), 100, Phaser.Math.Clamp(at.on, 0, 1) * 100);
    return Phaser.Display.Color.GetColor(c.r, c.g, c.b);
  };
  const paint = (time: number) => {
    const slot = (px: number, seed: number) => { const r = capsule(px, -half, half, 17); return r + (r / 17) * wave(px, seed); };
    g.clear();
    const trough = body(-half, half, (px) => slot(px, 1), (px) => slot(px, 4));
    g.fillStyle(0x070720).fillPoints(trough, true).lineStyle(2, 0x4a4a92, 0.9).strokePoints(trough, true);

    const cx = (at.on - 0.5) * 2 * (half - blob + 3);
    const squash = Math.max(-0.45, at.jelly);
    const [rx, ry] = [blob * (1 + squash * 0.3) + Math.sin(time / 700) * 0.5, blob * (1 - squash * 0.22) - Math.sin(time / 700) * 0.5];
    // Lumpy, more so when it is off, with a sagging bit underneath
    const off = 1 - Phaser.Math.Clamp(at.on, 0, 1);
    const glob = (px: number, seed: number) => { const r = round(px, cx, rx, ry); return r * (0.94 + 0.05 * Math.sin((px - cx) * 0.24 + seed)); };
    const sag = (px: number) => off * (8 + Math.sin(time / 1000)) * Math.exp(-(((px - cx + 5) / 5) ** 4)) + off * 4 * Math.exp(-(((px - cx - 9) / 4) ** 4));
    const [left, right] = [Math.min(cx - rx, -half + 3), cx + rx];
    // The trail thins out as the glob goes back
    const trail = (px: number, seed: number) => { const r = capsule(px, left, Math.max(cx, left + 28), 13.5) * Math.min(1, at.on * 1.6); return r + (r / 13.5) * wave(px, seed); };
    const up = (px: number) => Math.max(trail(px, 2), glob(px, 2));
    const down = (px: number) => {
      const edge = Math.max(trail(px, 5), glob(px, 5));
      let hang = 0;
      for (const [i, d] of drips.entries()) {
        const long = d.long * Phaser.Math.Clamp((at.on - 0.25 - i * 0.12) * 2.6, 0, 1) * (1 + 0.2 * Math.sin(time / 900 + i * 2.1));
        hang = Math.max(hang, long * Math.exp(-(((px - d.x) / d.wide) ** 4)));
      }
      return edge + (px < cx + rx - 3 ? hang + sag(px) : 0);
    };
    const slime = body(left, right, up, down);
    g.fillStyle(mix(0x4d6b4c, COLORS.SLIME)).fillPoints(slime, true);
    g.lineStyle(2.5, mix(0x24382a, COLORS.SLIME_DARK)).strokePoints(slime, true);
    // Wet shine along the trail, on the glob and on the longer drips
    const shine = mix(0x86a57c, 0xc9f58c);
    if (at.on > 0.6) g.lineStyle(3, shine, 0.8).lineBetween(-half + 14, -7, cx - rx - 5, -7.5);
    g.fillStyle(shine).fillEllipse(cx - rx * 0.32, -ry * 0.48, rx * 0.75, ry * 0.36);
    g.fillStyle(0xffffff, 0.35 + 0.5 * Phaser.Math.Clamp(at.on, 0, 1)).fillEllipse(cx - rx * 0.45, -ry * 0.52, rx * 0.26, ry * 0.16);
    g.fillStyle(mix(0x385239, 0x4c9428)).fillCircle(cx + rx * 0.35, ry * 0.3, 3).fillCircle(cx + rx * 0.02, ry * 0.55, 1.8);
  };
  const tick = (time: number) => paint(time);
  paint(0);
  scene.events.on("update", tick);
  g.once("destroy", () => scene.events.off("update", tick));
  // Bigger than it looks, for fingers
  const zone = scene.add.zone(0, 0, half * 2 + 34, 86).setInteractive({ useHandCursor: true });
  zone.on("pointerup", () => {
    onFlip();
    scene.tweens.killTweensOf(at);
    scene.tweens.add({ targets: at, on: isOn() ? 1 : 0, duration: 340, ease: "Cubic.easeInOut" });
    // Stretched on the way, then it wobbles to rest
    scene.tweens.add({ targets: at, jelly: 1, duration: 170, ease: "Sine.easeOut", onComplete: () => scene.tweens.add({ targets: at, jelly: 0, duration: 750, ease: "Elastic.easeOut" }) });
  });
  return scene.add.container(x, y, [g, zone]);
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
