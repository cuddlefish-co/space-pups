import Phaser from "phaser";
import { PupState } from "../types";
import { PHYSICS, COLORS, COLLISION, CHAIN, GAME_HEIGHT } from "../constants";

let nextColorIndex = 0;

export class Pup extends Phaser.Physics.Matter.Image {
  pupState: PupState = PupState.WAITING;
  readonly tendrilColor: number;
  private legGraphics: Phaser.GameObjects.Graphics | null = null;
  private faceGraphics: Phaser.GameObjects.Graphics | null = null;
  private surfaceAngle = -Math.PI / 2;
  private faceDirection = -Math.PI / 2; // direction the face looks

  constructor(scene: Phaser.Scene, x: number, y: number) {
    const key = "pup_circle";
    if (!scene.textures.exists(key)) {
      const g = scene.add.graphics();
      g.fillStyle(0xffffff);
      g.fillCircle(PHYSICS.PUP_RADIUS, PHYSICS.PUP_RADIUS, PHYSICS.PUP_RADIUS);
      g.generateTexture(key, PHYSICS.PUP_RADIUS * 2, PHYSICS.PUP_RADIUS * 2);
      g.destroy();
    }

    super(scene.matter.world, x, y, key);

    this.tendrilColor =
      CHAIN.TENDRIL_COLORS[nextColorIndex % CHAIN.TENDRIL_COLORS.length] ?? 0x44ddff;
    nextColorIndex++;

    this.setCircle(PHYSICS.PUP_RADIUS);
    this.setDensity(PHYSICS.PUP_DENSITY);
    this.setBounce(PHYSICS.PUP_RESTITUTION);
    this.setFriction(PHYSICS.PUP_FRICTION);
    this.setTint(COLORS.PUP_WAITING);
    this.setCollisionCategory(COLLISION.PUP);
    this.setCollidesWith([COLLISION.SURFACE]);

    this.setData("isPup", true);
    this.setData("pupRef", this);

    this.setSensor(true);
    this.setStatic(true);

    scene.add.existing(this);

    // Face visible immediately (even while waiting in launcher)
    this.drawFace();
  }

  launch(velocityX: number, velocityY: number) {
    this.pupState = PupState.FLYING;
    this.setTint(COLORS.PUP_FLYING);
    this.setSensor(false);
    this.setStatic(false);
    this.setVelocity(velocityX, velocityY);
    this.faceDirection = Math.atan2(velocityY, velocityX);
    this.drawFace();
  }

  /** Called each frame from GameScene.update() while pup is flying */
  updateFlightFace() {
    if (this.pupState !== PupState.FLYING) return;
    const body = this.body as MatterJS.BodyType;
    const vx = body.velocity.x;
    const vy = body.velocity.y;
    if (Math.abs(vx) > 0.5 || Math.abs(vy) > 0.5) {
      this.faceDirection = Math.atan2(vy, vx);
    }
    this.drawFace();
  }

  stick(surfaceInfo?: {
    type: "platform" | "asteroid";
    cx: number;
    cy: number;
    width?: number;
    height?: number;
    radius?: number;
  }) {
    this.pupState = PupState.STUCK;
    this.setTint(COLORS.PUP_STUCK);
    this.setStatic(true);

    if (surfaceInfo) {
      this.surfaceAngle = Math.atan2(
        surfaceInfo.cy - this.y,
        surfaceInfo.cx - this.x
      );

      if (surfaceInfo.type === "platform") {
        this.surfaceAngle = surfaceInfo.cy > this.y ? Math.PI / 2 : -Math.PI / 2;
      }

      const liftX = -Math.cos(this.surfaceAngle) * CHAIN.BODY_LIFT;
      const liftY = -Math.sin(this.surfaceAngle) * CHAIN.BODY_LIFT;
      this.setPosition(this.x + liftX, this.y + liftY);
    }

    this.faceDirection = this.surfaceAngle + Math.PI;
    this.drawLegs();
    this.drawFace();
  }

  /**
   * Animate the pup walking back to origin (non-blocking).
   * The pup drops to ground level then walks horizontally.
   */
  walkBack(targetX: number, onComplete: () => void) {
    this.pupState = PupState.WALKING_BACK;
    this.setTint(COLORS.PUP_WAITING);
    this.setStatic(true);
    this.setSensor(true);
    this.legGraphics?.destroy();
    this.legGraphics = null;

    const groundY = GAME_HEIGHT - 10 - PHYSICS.PUP_RADIUS - CHAIN.BODY_LIFT;
    this.faceDirection = targetX < this.x ? Math.PI : 0; // face walk direction

    // Phase 1: fall to ground
    const dropDist = Math.max(0, groundY - this.y);
    const dropDuration = dropDist > 5 ? (dropDist / PHYSICS.PUP_WALK_SPEED) * 1000 : 0;

    // Phase 2: walk horizontally to origin
    const walkDist = Math.abs(targetX - this.x);
    const walkDuration = (walkDist / PHYSICS.PUP_WALK_SPEED) * 1000;

    const self = this;

    if (dropDuration > 0) {
      this.scene.tweens.add({
        targets: { t: 0 },
        t: 1,
        duration: dropDuration,
        ease: "Linear",
        onUpdate: function (this: void, _tween: Phaser.Tweens.Tween, target: { t: number }) {
          const y = self.y + (groundY - self.y) * target.t;
          self.setPosition(self.x, y);
          self.drawFace();
        },
        onComplete: () => this.walkHorizontal(targetX, groundY, walkDuration, onComplete),
      });
    } else {
      this.setPosition(this.x, groundY);
      this.walkHorizontal(targetX, groundY, walkDuration, onComplete);
    }
  }

  private walkHorizontal(targetX: number, y: number, duration: number, onComplete: () => void) {
    if (duration < 50) {
      this.destroy();
      onComplete();
      return;
    }

    const startX = this.x;
    const self = this;

    this.scene.tweens.add({
      targets: { t: 0 },
      t: 1,
      duration,
      ease: "Linear",
      onUpdate: function (this: void, _tween: Phaser.Tweens.Tween, target: { t: number }) {
        const x = startX + (targetX - startX) * target.t;
        self.setPosition(x, y);
        self.drawFace();
      },
      onComplete: () => {
        this.destroy();
        onComplete();
      },
    });
  }

  private drawLegs() {
    this.legGraphics?.destroy();
    const g = this.scene.add.graphics();
    g.setDepth(4);

    // 6 legs fan 117° around the surface-facing side — all legs point mostly toward the surface
    const legSpread = Math.PI * 0.65;
    const startAngle = this.surfaceAngle - legSpread / 2;
    const angleStep = legSpread / (CHAIN.LEG_COUNT - 1);

    // "Down" in surface-relative terms = toward the surface (surfaceAngle direction)
    const downX = Math.cos(this.surfaceAngle);
    const downY = Math.sin(this.surfaceAngle);

    for (let i = 0; i < CHAIN.LEG_COUNT; i++) {
      const angle = startAngle + angleStep * i;
      const footX = this.x + Math.cos(angle) * (PHYSICS.PUP_RADIUS + CHAIN.LEG_LENGTH);
      const footY = this.y + Math.sin(angle) * (PHYSICS.PUP_RADIUS + CHAIN.LEG_LENGTH);
      const kneeX = this.x + Math.cos(angle) * PHYSICS.PUP_RADIUS;
      const kneeY = this.y + Math.sin(angle) * PHYSICS.PUP_RADIUS;

      // Outward perpendicular bend — outer legs bend further out
      const bendDir = i < CHAIN.LEG_COUNT / 2 ? -1 : 1;
      const outwardAmt = 4 + Math.abs(i - (CHAIN.LEG_COUNT - 1) / 2) * 2.5;
      const perpX = Math.cos(angle + Math.PI / 2) * outwardAmt * bendDir;
      const perpY = Math.sin(angle + Math.PI / 2) * outwardAmt * bendDir;
      // Gravity droop: pull the knee-bend toward the surface on all legs
      const droopAmt = 5;
      const midX = (kneeX + footX) / 2 + perpX + downX * droopAmt;
      const midY = (kneeY + footY) / 2 + perpY + downY * droopAmt;

      g.lineStyle(CHAIN.LEG_WIDTH, this.tendrilColor, 0.75);
      g.beginPath();
      g.moveTo(kneeX, kneeY);
      g.lineTo(midX, midY);
      g.lineTo(footX, footY);
      g.strokePath();

      g.fillStyle(this.tendrilColor, 0.6);
      g.fillCircle(footX, footY, 2.5);
    }

    this.legGraphics = g;
  }

  private drawFace() {
    this.faceGraphics?.destroy();
    if (!this.scene) return;
    const g = this.scene.add.graphics();
    g.setDepth(6);

    const r = PHYSICS.PUP_RADIUS;
    const cx = this.x;
    const cy = this.y;
    const faceAngle = this.faceDirection;

    // Eyes
    const eyeOffset = r * 0.35;
    const eyeRadius = r * 0.18;
    const eyePerp = faceAngle + Math.PI / 2;

    const eye1X = cx + Math.cos(faceAngle) * eyeOffset * 0.6 + Math.cos(eyePerp) * eyeOffset;
    const eye1Y = cy + Math.sin(faceAngle) * eyeOffset * 0.6 + Math.sin(eyePerp) * eyeOffset;
    const eye2X = cx + Math.cos(faceAngle) * eyeOffset * 0.6 - Math.cos(eyePerp) * eyeOffset;
    const eye2Y = cy + Math.sin(faceAngle) * eyeOffset * 0.6 - Math.sin(eyePerp) * eyeOffset;

    g.fillStyle(0x000000, 0.9);
    g.fillCircle(eye1X, eye1Y, eyeRadius);
    g.fillCircle(eye2X, eye2Y, eyeRadius);

    g.fillStyle(0xffffff, 0.8);
    g.fillCircle(eye1X + eyeRadius * 0.3, eye1Y - eyeRadius * 0.3, eyeRadius * 0.4);
    g.fillCircle(eye2X + eyeRadius * 0.3, eye2Y - eyeRadius * 0.3, eyeRadius * 0.4);

    // Smile arc
    const smileOffset = r * 0.15;
    const smileCX = cx + Math.cos(faceAngle) * smileOffset;
    const smileCY = cy + Math.sin(faceAngle) * smileOffset;
    const smileR = r * 0.35;

    g.lineStyle(1.5, 0x000000, 0.8);
    g.beginPath();
    const smileStart = faceAngle + Math.PI / 2 - 0.3;
    const smileEnd = faceAngle - Math.PI / 2 + 0.3;
    const steps = 8;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const a = smileStart + (smileEnd - smileStart) * t;
      const sx = smileCX + Math.cos(a) * smileR;
      const sy = smileCY + Math.sin(a) * smileR;
      if (i === 0) g.moveTo(sx, sy);
      else g.lineTo(sx, sy);
    }
    g.strokePath();

    this.faceGraphics = g;
  }

  refreshTendrils() {
    if (this.pupState === PupState.STUCK) {
      this.drawLegs();
    }
    this.drawFace();
  }

  setSurfaceAngle(angle: number) {
    this.surfaceAngle = angle;
    this.faceDirection = angle + Math.PI;
  }

  getSurfaceAngle(): number {
    return this.surfaceAngle;
  }

  destroy(fromScene?: boolean) {
    this.legGraphics?.destroy();
    this.faceGraphics?.destroy();
    super.destroy(fromScene);
  }
}
