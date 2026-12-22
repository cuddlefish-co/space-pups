import Phaser from "phaser";
import { GAME_WIDTH } from "../constants";

export class UIScene extends Phaser.Scene {
  private pupCountText!: Phaser.GameObjects.Text;
  private messageText!: Phaser.GameObjects.Text;
  private onRestart!: () => void;

  constructor() {
    super({ key: "UIScene" });
  }

  create(data: { pupsRemaining: number; onRestart: () => void }) {
    this.onRestart = data.onRestart;

    // Pup counter
    this.pupCountText = this.add
      .text(20, 20, `Pups: ${data.pupsRemaining}`, {
        fontSize: "24px",
        color: "#ffaa66",
        fontFamily: "monospace",
      })
      .setScrollFactor(0);

    // Center message (win/lose)
    this.messageText = this.add
      .text(GAME_WIDTH / 2, 200, "", {
        fontSize: "48px",
        color: "#ffffff",
        fontFamily: "monospace",
        align: "center",
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setVisible(false);

    // Restart button
    this.add
      .text(GAME_WIDTH - 20, 20, "[Restart]", {
        fontSize: "20px",
        color: "#aaaaaa",
        fontFamily: "monospace",
      })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true })
      .on("pointerdown", () => this.restart());

    // Listen to GameScene events
    const gameScene = this.scene.get("GameScene");

    gameScene.events.on("pupsChanged", (count: number) => {
      this.pupCountText.setText(`Pups: ${count}`);
    });

    gameScene.events.on("levelComplete", () => {
      this.messageText.setText("Chain Complete!").setColor("#00ff00").setVisible(true);
      this.showRestartPrompt("Play Again");
    });

    gameScene.events.on("levelFailed", () => {
      this.messageText.setText("No Pups Left!").setColor("#ff4444").setVisible(true);
      this.showRestartPrompt("Try Again");
    });
  }

  private showRestartPrompt(label: string) {
    this.add
      .text(GAME_WIDTH / 2, 280, `[ ${label} ]`, {
        fontSize: "28px",
        color: "#ffffff",
        fontFamily: "monospace",
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true })
      .on("pointerdown", () => this.restart());
  }

  private restart() {
    this.scene.stop();
    this.onRestart();
  }
}
