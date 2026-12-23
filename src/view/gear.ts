import Phaser from "phaser";

type G = Phaser.GameObjects.Graphics;
const V = (x: number, y: number) => new Phaser.Math.Vector2(x, y);

// All of these fit a head around 0,0 with its eyes at 8.4 either side, and go inside a helmet.

/** A pilot's grey headset: a block on top, a large box on each ear, and a microphone. */
export function drawVulpine(g: G) {
  const [mid, dark, light] = [0xb4b3ae, 0x77766f, 0xd8d7d0];
  const band = Array.from({ length: 15 }, (_, i) => {
    const a = Math.PI * (1.08 + (0.84 * i) / 14);
    return V(Math.cos(a) * 20.4, Math.sin(a) * 16.5 - 1.5);
  });
  g.lineStyle(5, dark).strokePoints(band).lineStyle(3.2, mid).strokePoints(band);
  // The block, with a dark front
  g.fillStyle(mid).fillPoints([V(-9, -14), V(-7.5, -22), V(7.5, -22), V(9, -14)], true).fillStyle(light).fillRect(-7.5, -22, 15, 2);
  g.fillStyle(dark).fillRoundedRect(-6, -18.6, 12, 4.8, 1);
  for (const s of [-1, 1]) {
    const x = s * 21.4;
    g.fillStyle(dark).fillRoundedRect(x - 5.6, -9.6, 11.2, 19.2, 3).fillStyle(mid).fillRoundedRect(x - 4.6, -8.6, 9.2, 17.2, 2.4);
    g.fillStyle(light).fillRect(x - 3.4, -8, 6.8, 1.8).fillStyle(0x2b2a30).fillRoundedRect(x - s * 3 - 1.2, -4.6, 2.4, 9, 1);
    g.lineStyle(0.8, dark).strokeRect(x - 1 + s * 1.4 - 1.6, 3.4, 3.4, 4);
  }
  g.lineStyle(2, 0xe4e3dc).lineBetween(18.5, 5, 11.5, 11).lineStyle(3.8, 0x34333b).lineBetween(12, 11.2, 5, 12.2);
}

/** A green eyepiece full of readings, on an arm from a silver ring over one ear. */
export function drawScouter(g: G) {
  const [silver, dark, light] = [0xb9bbcd, 0x666a85, 0xe4e6f2];
  g.fillStyle(dark).fillRoundedRect(15.6, -11, 11, 20, 4.4).fillStyle(silver).fillRoundedRect(16.6, -10, 9, 18, 3.6);
  g.fillStyle(dark).fillRoundedRect(19.4, -6.4, 4, 10.8, 1.8).fillStyle(light).fillRoundedRect(17.6, -9.2, 6.6, 1.8, 0.9);
  g.fillStyle(dark).fillRect(13, -5, 6, 7.4).fillStyle(silver).fillRect(13, -4.2, 5.6, 5.8).lineStyle(0.8, dark).lineBetween(15.8, -4.2, 15.8, 1.6);
  const lens = [V(2.6, -5.4), V(5, -7.4), V(13.6, -7.4), V(15, -5.6), V(15, 3), V(12.6, 5.4), V(5, 5.4), V(2.6, 2.6)];
  const glow = 0xd6ee4e;
  g.fillStyle(0x2c5a18, 0.84).fillPoints(lens, true).lineStyle(1.3, glow).strokePoints(lens, true, true);
  g.fillStyle(glow).fillRect(5.4, -5.6, 2.6, 0.9).fillRect(8.8, -5.6, 1, 0.9).fillRect(10.6, -5.6, 2.2, 0.9);
  g.fillCircle(8.8, -0.9, 1.9).fillTriangle(4.4, -0.9, 6, -1.9, 6, 0.1).fillTriangle(13.2, -0.9, 11.6, -1.9, 11.6, 0.1).fillRect(6, 3, 3.8, 0.9).fillRect(10.8, 3, 1.6, 0.9);
}

/** A band of fine gold ribs between two silver rims, right round the eyes from ear to ear. */
export function drawForge(g: G) {
  const strip = (top: number, bottom: number, half: number) => {
    // It bends round the face, so its ends sit a little higher
    const edge = (y: number) => Array.from({ length: 13 }, (_, i) => V(half * (i / 6 - 1), y - 2.2 * (i / 6 - 1) ** 2));
    return [...edge(top), ...edge(bottom).reverse()];
  };
  g.fillStyle(0x474a5e).fillPoints(strip(-7.8, 5.8, 22.4), true).fillStyle(0xc9d2ea).fillPoints(strip(-7, 5, 21.8), true);
  g.fillStyle(0xf0c04a).fillPoints(strip(-4.6, 2.8, 21), true);
  g.lineStyle(0.9, 0x8a5c14);
  for (let x = -19.6; x <= 19.7; x += 2.8) {
    const up = 2.2 * (x / 21) ** 2;
    g.lineBetween(x, -4.6 - up, x, 2.8 - up);
  }
  g.fillStyle(0xffffff, 0.75).fillPoints(strip(-6.6, -5.6, 17), true);
  for (const s of [-1, 1]) g.fillStyle(0x474a5e).fillRoundedRect(s * 21.6 - 2.4, -7.6, 4.8, 9.4, 1.6).fillStyle(0xe4e9f7).fillRoundedRect(s * 21.6 - 1.4, -6.6, 2.8, 7.4, 1);
}
