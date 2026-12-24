import Phaser from "phaser";
import { RES } from "./theme.ts";

type G = Phaser.GameObjects.Graphics;

/** How far a drawn curve may stray from the true one, in screen pixels. */
const STRAY = 0.12;
/** How much larger than usual everything shows. */
let larger = 1;
/** For a scene that goes very near to small things, so that they stay round. Put it back to 1 afterwards. */
export const closeUp = (scale: number) => void (larger = Math.max(1, scale));
const corners = (r: number) => Math.max(8, Math.min(64, Math.ceil(Math.PI / Math.acos(1 - Math.min(0.5, STRAY / Math.max(0.3, r * RES * larger))))));

/**
 * Phaser turns every circle, ellipse and rounded box into a path of about a hundred points
 * and works out how to fill it again on every frame. They are all plain convex shapes, so
 * filling them as a fan of a few triangles looks the same and takes a fraction of the time.
 */
export function quickShapes() {
  const own = Phaser.GameObjects.Graphics.prototype;
  const { fillEllipse, fillRoundedRect } = own;
  const webgl = (g: G) => g.scene.sys.renderer.type === Phaser.WEBGL;
  const fan = (g: G, points: number[]) => {
    for (let i = 4; i < points.length; i += 2) g.fillTriangle(points[0]!, points[1]!, points[i - 2]!, points[i - 1]!, points[i]!, points[i + 1]!);
    return g;
  };
  const round = (points: number[], x: number, y: number, rx: number, ry: number, from: number, turn: number, steps: number) => {
    for (let i = 0; i <= steps; i++) {
      const a = from + (turn * i) / steps;
      points.push(x + Math.cos(a) * rx, y + Math.sin(a) * ry);
    }
  };
  own.fillCircle = function (x, y, r) {
    return this.fillEllipse(x, y, r * 2, r * 2);
  };
  own.fillEllipse = function (x, y, w, h, smoothness) {
    if (!webgl(this)) return fillEllipse.call(this, x, y, w, h, smoothness);
    const n = corners(Math.max(w, h) / 2);
    const points: number[] = [];
    round(points, x, y, w / 2, h / 2, 0, Math.PI * 2 * (1 - 1 / n), n - 1);
    return fan(this, points);
  };
  own.fillRoundedRect = function (x, y, w, h, radius = 20) {
    // Phaser's own way for corners of different sizes, or ones that curve inwards
    if (!webgl(this) || typeof radius !== "number" || radius < 0) return fillRoundedRect.call(this, x, y, w, h, radius);
    const r = Math.min(radius, Math.abs(w) / 2, Math.abs(h) / 2);
    const steps = Math.max(2, Math.ceil(corners(r) / 4));
    const points: number[] = [];
    const q = Math.PI / 2;
    round(points, x + w - r, y + h - r, r, r, 0, q, steps);
    round(points, x + r, y + h - r, r, r, q, q, steps);
    round(points, x + r, y + r, r, r, q * 2, q, steps);
    round(points, x + w - r, y + r, r, r, q * 3, q, steps);
    return fan(this, points);
  };
}
