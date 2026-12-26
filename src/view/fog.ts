import type Phaser from "phaser";
import { WORLD } from "../core/rules.ts";
import { plainColor } from "./looks.ts";
import { type P, poly } from "./sea.ts";
import { mix } from "./tentacle.ts";

// What hides the part of a zone's page that the player hasn't got to yet, so that it stays a surprise. It is in front of the
// page and behind the levels.

const { WIDTH: W, HEIGHT: H } = WORLD;
const { sin } = Math;

/** In how many layers it thins out at its edge, and how far each one goes past the one before. */
const LAYERS = 11, STEP = 6;

/**
 * Hides everything on a page past `edge`: what is under it, or what is above it with `up`. It thins out just outside of that.
 * Returns what to call when the page moves, with where on the screen the page is and the colours at the top and the bottom of the
 * screen. It gives back those colours as they are with the fog.
 */
export function drawFog(scene: Phaser.Scene, edge: number, up: boolean): (top: number, colors: [number, number]) => [number, number] {
  const color = mix(plainColor(), 0x0a0a2e, 0.55);
  const g = scene.add.graphics().setDepth(-5);
  const way = up ? 1 : -1;
  /** Off the screen, on the side that is hidden. */
  const out = up ? -20 : H + 20;
  let from = 0;
  const draw = (time: number) => {
    g.clear();
    const t = time / 1000;
    if (up ? from + LAYERS * STEP + 20 < 0 : from - LAYERS * STEP - 20 > H) return;
    for (let i = LAYERS; i > 0; i--) {
      const y = (x: number) => from + way * (i * STEP + sin(x / 71 + t * 0.35 + i * 0.5) * 5 + sin(x / 29 - t * 0.5 + i) * 2.5);
      poly(g, color, [...Array.from({ length: 32 }, (_, k): P => [k * 20 - 10, y(k * 20 - 10)]), [W + 20, out], [-20, out]], 0.24);
    }
    if (up ? from > 0 : from < H) g.fillStyle(color).fillRect(0, up ? 0 : Math.max(0, from), W, up ? Math.min(H, from) : H - Math.max(0, from));
  };
  scene.events.on("update", draw);
  scene.events.once("shutdown", () => scene.events.off("update", draw));
  return (top, [above, below]) => {
    from = top + edge;
    draw(scene.time.now);
    const hidden = (y: number) => (up ? y < from : y > from);
    return [hidden(0) || (!up && hidden(156)) ? color : above, hidden(H) ? color : below];
  };
}
