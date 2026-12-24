import Phaser from "phaser";
import { WORLD } from "../core/rules.ts";
import { PUZZLES } from "../puzzle/puzzles.ts";
import { drawBackdrop, look, useLook } from "../view/looks.ts";
import { playMusic } from "../view/music.ts";
import { COLORS, button, gooTitle, label, setupCamera } from "../view/theme.ts";

const LOOK = "space";
const CARD = { width: 520, height: 130, top: 330, gap: 158 };

/** Starts one of the test puzzles. GameScene plays it as a level being tried out, so nothing is won or used up. */
const playPuzzle = (scene: Phaser.Scene, n: number) => scene.scene.start("GameScene", { test: { file: PUZZLES[n]!, look: LOOK, puzzle: { n, last: n === PUZZLES.length - 1 } } });

/** The list of test puzzles, only in test versions of the game. */
export class PuzzleScene extends Phaser.Scene {
  constructor() {
    super("PuzzleScene");
  }

  /** With a number, goes straight to that puzzle. */
  create({ play }: { play?: number } = {}) {
    if (play !== undefined) return void playPuzzle(this, play);
    setupCamera(this);
    useLook(LOOK);
    drawBackdrop(this, { plain: true });
    playMusic(look().theme);
    const cx = WORLD.WIDTH / 2;
    button(this, 58, 40, 92, 46, "Back", () => this.scene.start("MenuScene", { index: true }));
    gooTitle(this, cx, 150, "Puzzle tests", 66);
    label(this, cx, 236, "Which pup goes where, and in what order?\nAim roughly, and take back a launch whenever you like.", 18, "#c6cffa", false);
    PUZZLES.forEach(({ name, about }, i) => {
      const y = CARD.top + CARD.height / 2 + i * CARD.gap;
      const { width, height } = CARD;
      const g = this.add.graphics().fillStyle(0x17174a, 0.92).fillRoundedRect(cx - width / 2, y - height / 2, width, height, 16);
      g.lineStyle(3, COLORS.SLIME, 0.8).strokeRoundedRect(cx - width / 2, y - height / 2, width, height, 16);
      label(this, cx - width / 2 + 24, y - 24, `${i + 1}. ${name}`, 31, "#ffe6cc").setOrigin(0, 0.5);
      label(this, cx - width / 2 + 24, y + 24, about, 17, "#c6cffa", false).setOrigin(0, 0.5).setAlign("left").setWordWrapWidth(width - 180);
      button(this, cx + width / 2 - 74, y, 108, 54, "Play", () => playPuzzle(this, i), true);
    });
  }
}
