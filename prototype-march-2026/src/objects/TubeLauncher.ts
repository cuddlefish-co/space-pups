import Phaser from "phaser";
import { Pup } from "./Pup";
import { LAUNCHER, PHYSICS } from "../constants";

/**
 * Pinball-style tube launcher. The tube can be aimed by dragging.
 * Pull the pup back into the tube to control power. Release to launch.
 */
export class TubeLauncher extends Phaser.Events.EventEmitter {
  private baseX: number;
  private baseY: number;
  private angle: number;
  private pullBack = 0;
  private currentPup: Pup | null = null;
  private isDragging = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private tubeGraphics: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super();
    this.baseX = x;
    this.baseY = y;
    this.angle = LAUNCHER.DEFAULT_ANGLE;

    this.tubeGraphics = scene.add.graphics();
    this.tubeGraphics.setDepth(2);
    this.drawTube();

    scene.input.on("pointerdown", this.onPointerDown, this);
    scene.input.on("pointermove", this.onPointerMove, this);
    scene.input.on("pointerup", this.onPointerUp, this);
  }

  loadPup(pup: Pup) {
    this.currentPup = pup;
    this.pullBack = 0;
    this.positionPupInTube();
    this.drawTube();
  }

  private positionPupInTube() {
    if (!this.currentPup) return;
    // Pup sits at tube opening minus pullback distance along tube axis
    const pos = LAUNCHER.TUBE_LENGTH - this.pullBack;
    const x = this.baseX + Math.cos(this.angle) * pos;
    const y = this.baseY + Math.sin(this.angle) * pos;
    this.currentPup.setPosition(x, y);
    this.currentPup.refreshTendrils();
  }

  private drawTube() {
    const g = this.tubeGraphics;
    g.clear();

    const cosA = Math.cos(this.angle);
    const sinA = Math.sin(this.angle);
    const perpX = -sinA;
    const perpY = cosA;
    const halfW = LAUNCHER.TUBE_WIDTH / 2;

    // Tube opening end
    const openX = this.baseX + cosA * LAUNCHER.TUBE_LENGTH;
    const openY = this.baseY + sinA * LAUNCHER.TUBE_LENGTH;

    // Two tube walls
    g.lineStyle(LAUNCHER.TUBE_WALL_WIDTH, LAUNCHER.TUBE_COLOR);
    g.lineBetween(
      this.baseX + perpX * halfW, this.baseY + perpY * halfW,
      openX + perpX * halfW, openY + perpY * halfW
    );
    g.lineBetween(
      this.baseX - perpX * halfW, this.baseY - perpY * halfW,
      openX - perpX * halfW, openY - perpY * halfW
    );

    // Back cap
    g.lineStyle(LAUNCHER.TUBE_WALL_WIDTH + 2, LAUNCHER.TUBE_COLOR);
    g.lineBetween(
      this.baseX + perpX * halfW, this.baseY + perpY * halfW,
      this.baseX - perpX * halfW, this.baseY - perpY * halfW
    );

    // Plunger (thick bar inside tube, moves with pullBack)
    if (this.pullBack > 0) {
      const plungerPos = LAUNCHER.TUBE_LENGTH - this.pullBack - PHYSICS.PUP_RADIUS;
      const plungerX = this.baseX + cosA * plungerPos;
      const plungerY = this.baseY + sinA * plungerPos;
      g.lineStyle(6, LAUNCHER.PLUNGER_COLOR);
      g.lineBetween(
        plungerX + perpX * (halfW - 4), plungerY + perpY * (halfW - 4),
        plungerX - perpX * (halfW - 4), plungerY - perpY * (halfW - 4)
      );
      // Plunger rod extending to the back
      g.lineStyle(3, LAUNCHER.PLUNGER_COLOR, 0.6);
      g.lineBetween(plungerX, plungerY, this.baseX, this.baseY);
    }

    // Small opening flare
    g.lineStyle(2, LAUNCHER.TUBE_COLOR, 0.5);
    g.lineBetween(
      openX + perpX * (halfW + 4), openY + perpY * (halfW + 4),
      openX + perpX * halfW, openY + perpY * halfW
    );
    g.lineBetween(
      openX - perpX * (halfW + 4), openY - perpY * (halfW + 4),
      openX - perpX * halfW, openY - perpY * halfW
    );
  }

  private onPointerDown(pointer: Phaser.Input.Pointer) {
    if (!this.currentPup) return;

    // Click anywhere near the tube (pup, opening or barrel) to grab it
    const distToPup = Phaser.Math.Distance.Between(
      pointer.worldX, pointer.worldY,
      this.currentPup.x, this.currentPup.y
    );
    const distToBase = Phaser.Math.Distance.Between(
      pointer.worldX, pointer.worldY,
      this.baseX, this.baseY
    );

    if (distToPup < LAUNCHER.TUBE_WIDTH + 20 || distToBase < LAUNCHER.TUBE_LENGTH + 10) {
      this.isDragging = true;
      this.dragStartX = pointer.worldX;
      this.dragStartY = pointer.worldY;
    }
  }

  private onPointerMove(pointer: Phaser.Input.Pointer) {
    if (!this.isDragging || !this.currentPup) return;

    const dx = pointer.worldX - this.dragStartX;
    const dy = pointer.worldY - this.dragStartY;
    const dist = Math.sqrt(dx * dx + dy * dy);

    // Slingshot: drag direction is opposite to fire direction.
    // Only update angle once the pointer has moved enough to avoid jitter.
    if (dist > 8) {
      let rawAngle = Math.atan2(dy, dx) + Math.PI;
      // Normalise to (-π, π]
      if (rawAngle > Math.PI) rawAngle -= 2 * Math.PI;
      this.angle = Phaser.Math.Clamp(rawAngle, LAUNCHER.MIN_ANGLE, LAUNCHER.MAX_ANGLE);
    }

    // Pull-back power = how far the pointer has moved from the click point
    this.pullBack = Phaser.Math.Clamp(dist, 0, LAUNCHER.PLUNGER_MAX_PULL);

    this.positionPupInTube();
    this.drawTube();
  }

  private onPointerUp() {
    if (!this.isDragging || !this.currentPup) return;
    this.isDragging = false;

    // Only launch if pulled back enough
    if (this.pullBack < 10) {
      this.pullBack = 0;
      this.positionPupInTube();
      this.drawTube();
      return;
    }

    const speed = this.pullBack * LAUNCHER.LAUNCH_MULTIPLIER;
    const vx = Math.cos(this.angle) * speed;
    const vy = Math.sin(this.angle) * speed;

    const pup = this.currentPup;
    this.currentPup = null;
    this.pullBack = 0;
    this.drawTube();

    pup.launch(vx, vy);
    this.emit("pup-launched", pup);
  }
}
