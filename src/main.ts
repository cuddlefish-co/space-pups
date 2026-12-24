import Phaser from "phaser";
import { WORLD } from "./core/rules.ts";
import { COLORS, RES, loadLettering } from "./view/theme.ts";
import { keepProgress } from "./view/native.ts";
import { quickShapes } from "./view/quick.ts";
import { MenuScene } from "./scenes/MenuScene.ts";
import { DiveScene } from "./scenes/DiveScene.ts";
import { GameScene } from "./scenes/GameScene.ts";
import { SettingsScene } from "./scenes/SettingsScene.ts";
import { ShopScene } from "./scenes/ShopScene.ts";
import { PausedScene } from "./scenes/Cutscene.ts";
import { RepairScene } from "./scenes/RepairScene.ts";
import { ReturnScene } from "./scenes/ReturnScene.ts";
import { ShipScene } from "./scenes/ShipScene.ts";
import { StoryScene } from "./scenes/StoryScene.ts";
import { bench } from "./view/library.ts";

quickShapes();

// The game still works in plain lettering if the drippy kind won't load.
Promise.allSettled([loadLettering(), keepProgress()]).then(async () => {
  const scenes = [MenuScene, GameScene, ShopScene, SettingsScene, StoryScene, ShipScene, DiveScene, ReturnScene, RepairScene, PausedScene];
  // The level builder and the gallery are for making the game, so they are only there with `npm run dev` and on the website.
  const tools = import.meta.env.DEV || import.meta.env.MODE === "site" ? [(await import("./builder/BuilderScene.ts")).BuilderScene, (await import("./gallery/GalleryScene.ts")).GalleryScene] : [];
  // A reload goes straight back to the gallery, or to the level on the builder's table.
  const [builder, gallery] = tools;
  const first = location.hash === "#gallery" ? gallery : bench()?.open ? builder : undefined;
  // Puzzles are being tried out, so only test versions and the website have them.
  const trials = import.meta.env.DEV || import.meta.env.MODE === "site" || import.meta.env.MODE === "testing" ? [(await import("./scenes/PuzzleScene.ts")).PuzzleScene] : [];
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    width: WORLD.WIDTH * RES,
    height: WORLD.HEIGHT * RES,
    backgroundColor: COLORS.SPACE,
    parent: "game",
    // The ground sits at the bottom of the screen, and any room to spare is sky.
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_HORIZONTALLY },
    scene: first ? [first, ...scenes, ...trials, ...tools.filter((t) => t !== first)] : [...scenes, ...trials, ...tools],
  });

  if (import.meta.env.DEV) Object.assign(window, { game });
});
