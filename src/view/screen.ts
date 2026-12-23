import Phaser from "phaser";
import { WORLD } from "../core/rules.ts";
import type { LevelData, Vec } from "../core/types.ts";
import { RES } from "./theme.ts";

/** The part of a level on screen. It always reaches down to the bottom. */
interface View {
  left: number;
  top: number;
  zoom: number;
}
const WHOLE: View = { left: 0, top: 0, zoom: 1 };
const views = new WeakMap<Phaser.Scene, View>();
/** Scenes that are making something for the screen right now, and not for the level. */
const busy = new WeakSet<Phaser.Scene>();

export const viewOf = (scene: Phaser.Scene): View => views.get(scene) ?? WHOLE;

/** Shows a level as large as its sides allow. The buttons and words made with `onScreen` stay the size they are. */
export function lookAt(scene: Phaser.Scene, [left, right]: NonNullable<LevelData["sides"]>) {
  const zoom = WORLD.WIDTH / (right - left);
  const top = WORLD.HEIGHT * (1 - 1 / zoom);
  views.set(scene, { left, top, zoom });
  const { main } = scene.cameras;
  main.setZoom(RES * zoom).setScroll(left, top);
  const screen = scene.cameras.add().setOrigin(0, 0).setZoom(RES);
  const sort = (made: Phaser.GameObjects.GameObject) => (busy.has(scene) ? main : screen).ignore(made);
  scene.sys.events.on(Phaser.Scenes.Events.ADDED_TO_SCENE, sort);
  scene.events.once("shutdown", () => {
    scene.sys.events.off(Phaser.Scenes.Events.ADDED_TO_SCENE, sort);
    views.delete(scene);
  });
}

/** Everything made by `make` belongs to the screen, over the level, wherever the level is looked at from. */
export function onScreen<T>(scene: Phaser.Scene, make: () => T): T {
  if (busy.has(scene)) return make();
  busy.add(scene);
  try {
    return make();
  } finally {
    busy.delete(scene);
  }
}

/** Where something in the level shows on the screen. */
export function toScreen(scene: Phaser.Scene, { x, y }: Vec): Vec {
  const { left, top, zoom } = viewOf(scene);
  return { x: (x - left) * zoom, y: (y - top) * zoom };
}

/** What place in the level is at a place on the screen. */
export function toLevel(scene: Phaser.Scene, { x, y }: Vec): Vec {
  const { left, top, zoom } = viewOf(scene);
  return { x: left + x / zoom, y: top + y / zoom };
}

/** Where in the level a pointer is, also while it is over a button. */
export const pointerIn = (scene: Phaser.Scene, p: Phaser.Input.Pointer): Vec => toLevel(scene, { x: p.x / RES, y: p.y / RES });
