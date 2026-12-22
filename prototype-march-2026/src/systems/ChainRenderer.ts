import Phaser from "phaser";
import { ChainGraph } from "./ChainGraph";
import { CHAIN } from "../constants";

export class ChainRenderer {
  private graphics: Phaser.GameObjects.Graphics;
  private graph: ChainGraph;

  constructor(scene: Phaser.Scene, graph: ChainGraph) {
    this.graph = graph;
    this.graphics = scene.add.graphics();
    this.graphics.setDepth(5);
  }

  redraw() {
    const g = this.graphics;
    g.clear();

    const links = this.graph.getLinks();

    for (const link of links) {
      const colorA = link.from.color ?? 0x44ddff;
      const colorB = link.to.color ?? 0xff66aa;

      const midX = (link.from.x + link.to.x) / 2;
      const midY = (link.from.y + link.to.y) / 2;

      // Draw 2-3 wavy tendrils from each pup toward the midpoint
      const tendrilCount = 2;
      const dx = link.to.x - link.from.x;
      const dy = link.to.y - link.from.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 1) continue;

      // Perpendicular direction for spreading tendrils
      const perpX = -dy / dist;
      const perpY = dx / dist;

      for (let t = 0; t < tendrilCount; t++) {
        const spread = (t - (tendrilCount - 1) / 2) * 8;

        // Tendril from A to midpoint (A's color)
        const a1X = link.from.x + perpX * spread;
        const a1Y = link.from.y + perpY * spread;
        const wavA = (Math.random() - 0.5) * 10;
        const ctrlAX = (a1X + midX) / 2 + perpX * wavA;
        const ctrlAY = (a1Y + midY) / 2 + perpY * wavA;

        g.lineStyle(CHAIN.ARM_WIDTH, colorA, 0.6);
        g.beginPath();
        g.moveTo(a1X, a1Y);
        g.lineTo(ctrlAX, ctrlAY);
        g.lineTo(midX + perpX * spread * 0.5, midY + perpY * spread * 0.5);
        g.strokePath();

        // Tendril from B to midpoint (B's color)
        const b1X = link.to.x + perpX * spread;
        const b1Y = link.to.y + perpY * spread;
        const wavB = (Math.random() - 0.5) * 10;
        const ctrlBX = (b1X + midX) / 2 + perpX * wavB;
        const ctrlBY = (b1Y + midY) / 2 + perpY * wavB;

        g.lineStyle(CHAIN.ARM_WIDTH, colorB, 0.6);
        g.beginPath();
        g.moveTo(b1X, b1Y);
        g.lineTo(ctrlBX, ctrlBY);
        g.lineTo(midX + perpX * spread * 0.5, midY + perpY * spread * 0.5);
        g.strokePath();
      }

      // Small clasp dot at the midpoint where they meet
      g.fillStyle(0xffffff, 0.4);
      g.fillCircle(midX, midY, 2.5);
    }
  }
}
