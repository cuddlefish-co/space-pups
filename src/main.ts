import Phaser from "phaser";
import { WORLD } from "./core/rules.ts";
import { COLORS, RES, loadLettering } from "./view/theme.ts";
import { keepProgress } from "./view/native.ts";
import { quickShapes } from "./view/quick.ts";
import { MenuScene } from "./scenes/MenuScene.ts";
import { GameScene } from "./scenes/GameScene.ts";
import { ShopScene } from "./scenes/ShopScene.ts";
import { PausedScene, StoryScene } from "./scenes/StoryScene.ts";
import { BuilderScene } from "./builder/BuilderScene.ts";
import { bench } from "./view/library.ts";

quickShapes();

// The game still works in plain lettering if the drippy kind won't load.
Promise.allSettled([loadLettering(), keepProgress()]).then(() => {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    width: WORLD.WIDTH * RES,
    height: WORLD.HEIGHT * RES,
    backgroundColor: COLORS.SPACE,
    parent: "game",
    // The ground sits at the bottom of the screen, and any room to spare is sky.
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_HORIZONTALLY },
    // A reload while building goes straight back to the level on the table.
    scene: bench()?.open ? [BuilderScene, MenuScene, GameScene, ShopScene, StoryScene, PausedScene] : [MenuScene, GameScene, ShopScene, StoryScene, PausedScene, BuilderScene],
  });

  if (import.meta.env.DEV) Object.assign(window, { game });
});
