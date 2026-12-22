import Phaser from "phaser";
import { COLORS, GAME_WIDTH, GAME_HEIGHT, CHAIN, PHYSICS } from "../constants";
import { TubeLauncher } from "../objects/TubeLauncher";
import { Pup } from "../objects/Pup";
import { LandscapeFeature } from "../objects/LandscapeFeature";
import { StickSystem } from "../systems/StickSystem";
import { ChainGraph, SurfaceNodeInfo } from "../systems/ChainGraph";
import { ChainRenderer } from "../systems/ChainRenderer";
import { level01 } from "../levels/level01";
import type { LevelData } from "../types";
import { PupState } from "../types";

export class GameScene extends Phaser.Scene {
  private launcher!: TubeLauncher;
  private stickSystem!: StickSystem;
  private chainGraph!: ChainGraph;
  private chainRenderer!: ChainRenderer;
  private levelData!: LevelData;
  private pupsRemaining = 0;
  private currentPup: Pup | null = null;
  private hasWon = false;
  private isFollowingPup = false;
  private homeX = 0;
  private homeY = 0;
  private pupMap = new Map<string, Pup>();
  private walkingBackPups: Pup[] = [];

  constructor() {
    super({ key: "GameScene" });
  }

  create() {
    this.levelData = level01;
    this.pupsRemaining = this.levelData.pupCount;
    this.hasWon = false;
    this.pupMap.clear();
    this.walkingBackPups = [];

    // Background
    this.cameras.main.setBackgroundColor(COLORS.BACKGROUND);

    // World and camera bounds
    const worldW = GAME_WIDTH * 3;
    const worldH = GAME_HEIGHT * 2;
    this.matter.world.setBounds(0, -worldH / 2, worldW, worldH * 1.5);
    this.cameras.main.setBounds(-200, -worldH / 2, worldW + 400, worldH * 1.5);

    this.homeX = (this.levelData.slingshot.x + this.levelData.goal.x) / 2;
    this.homeY = (this.levelData.slingshot.y + this.levelData.goal.y) / 2;
    this.cameras.main.centerOn(this.homeX, this.homeY);

    this.matter.world.setGravity(
      this.levelData.gravity.x,
      this.levelData.gravity.y
    );

    // Create landscape surfaces
    for (const surfaceDef of this.levelData.surfaces) {
      LandscapeFeature.create(this, surfaceDef);
    }

    // Create ground spanning the full world width
    LandscapeFeature.create(this, {
      type: "platform",
      x: GAME_WIDTH * 1.5,
      y: GAME_HEIGHT - 10,
      width: GAME_WIDTH * 3,
      height: 20,
    });

    // Systems
    this.chainGraph = new ChainGraph();
    this.chainRenderer = new ChainRenderer(this, this.chainGraph);
    this.stickSystem = new StickSystem(this);

    // Tube launcher (replaces slingshot)
    this.launcher = new TubeLauncher(
      this,
      this.levelData.slingshot.x,
      this.levelData.slingshot.y
    );

    // Origin and goal anchors
    this.createAnchor(
      "origin",
      this.levelData.origin.x,
      this.levelData.origin.y,
      CHAIN.ORIGIN_COLOR
    );
    this.createAnchor(
      "goal",
      this.levelData.goal.x,
      this.levelData.goal.y,
      CHAIN.GOAL_COLOR
    );

    // Initialize the linear chain with origin
    this.chainGraph.initAnchors();

    // Events
    this.launcher.on("pup-launched", this.onPupLaunched, this);
    this.stickSystem.on("pup-stuck", this.onPupStuck, this);

    // Start UI scene in parallel
    this.scene.launch("UIScene", {
      pupsRemaining: this.pupsRemaining,
      onRestart: () => this.scene.restart(),
    });

    // Load first pup
    this.loadNextPup();

  }

  private createAnchor(id: string, x: number, y: number, color: number) {
    const g = this.add.graphics();
    g.fillStyle(color, 0.8);
    g.fillCircle(x, y, CHAIN.ANCHOR_RADIUS);
    g.lineStyle(2, 0xffffff, 0.5);
    g.strokeCircle(x, y, CHAIN.ANCHOR_RADIUS);

    const ring = this.add.graphics();
    ring.lineStyle(2, color, 0.4);
    ring.strokeCircle(x, y, CHAIN.LINK_RADIUS);

    this.chainGraph.addNode(id, x, y);
  }

  private loadNextPup() {
    if (this.pupsRemaining <= 0 || this.hasWon) return;

    this.currentPup = new Pup(
      this,
      this.levelData.slingshot.x,
      this.levelData.slingshot.y - 30
    );
    this.launcher.loadPup(this.currentPup);
  }

  private onPupLaunched(pup: Pup) {
    this.pupsRemaining--;
    this.events.emit("pupsChanged", this.pupsRemaining);
    this.isFollowingPup = false;

    // Safety timeout: if pup is still flying after 8 seconds, it's lost
    this.time.delayedCall(8000, () => {
      if (pup.pupState === PupState.FLYING) {
        this.onPupLost(pup);
      }
    });
  }

  private onPupStuck(pup: Pup, surfaceBody: MatterJS.BodyType) {
    // Too close to launcher — treat as lost
    const dx = pup.x - this.levelData.slingshot.x;
    const dy = pup.y - this.levelData.slingshot.y;
    const travelDist = Math.sqrt(dx * dx + dy * dy);
    if (travelDist < 60) {
      this.onPupLost(pup);
      return;
    }

    // Ground landing detection — if the surface is the ground, walk back
    const bodyPos = surfaceBody.position;
    if (bodyPos.y > GAME_HEIGHT - 30) {
      this.onPupLost(pup);
      return;
    }

    // Stick the pup to the surface
    const surfaceInfo = (surfaceBody as any).surfaceInfo as SurfaceNodeInfo | undefined;
    pup.stick(surfaceInfo);

    const nodeId = `pup_${Date.now()}`;
    this.chainGraph.addNode(nodeId, pup.x, pup.y, pup.tendrilColor, surfaceInfo);

    // Try to insert into the linear chain (must be near the frontier)
    this.chainGraph.insertIntoChain(nodeId);

    // Even if the pup didn't join the chain, it stays stuck on the surface
    // with tendrils visible. It just won't contribute to the chain.
    this.pupMap.set(nodeId, pup);
    this.chainRenderer.redraw();

    // Re-space all pups in the chain on their surfaces
    const walkDuration = this.respacePups();

    const delay = Math.max(walkDuration + 200, 400);
    this.stopFollowing();

    this.time.delayedCall(delay, () => {
      this.chainGraph.validateChain();
      this.chainRenderer.redraw();

      if (this.chainGraph.checkWin()) {
        this.hasWon = true;
        this.events.emit("levelComplete");
        return;
      }

      this.panHome(1000);
      this.time.delayedCall(1200, () => this.loadNextPup());
    });
  }

  /**
   * Re-space all pups on each surface to maximize coverage.
   * Respects linear chain ordering.
   */
  private respacePups(): number {
    const effectiveR = CHAIN.LINK_RADIUS + CHAIN.TENDRIL_LENGTH * 2;

    // Group pup nodes by surface
    const surfaceGroups = new Map<string, string[]>();
    for (const [nodeId] of this.pupMap) {
      const node = this.chainGraph.getNode(nodeId);
      if (!node?.surfaceInfo) continue;
      const key = `${node.surfaceInfo.type}_${node.surfaceInfo.cx}_${node.surfaceInfo.cy}`;
      if (!surfaceGroups.has(key)) surfaceGroups.set(key, []);
      surfaceGroups.get(key)!.push(nodeId);
    }

    // Sort each group by chain order to maintain linear chain constraint
    const chainOrder = this.chainGraph.getChainOrder();
    for (const [, nodeIds] of surfaceGroups) {
      nodeIds.sort((a, b) => chainOrder.indexOf(a) - chainOrder.indexOf(b));
    }

    const movements: Array<{
      nodeId: string;
      pup: Pup;
      tx: number;
      ty: number;
      surfaceAngle: number;
    }> = [];

    for (const [, nodeIds] of surfaceGroups) {
      const firstNode = this.chainGraph.getNode(nodeIds[0]!)!;
      const info = firstNode.surfaceInfo!;

      if (info.type === "platform") {
        this.computePlatformTargets(nodeIds, info, effectiveR, movements);
      } else if (info.type === "asteroid") {
        this.computeAsteroidTargets(nodeIds, info, effectiveR, movements);
      }
    }

    // Animate walks
    let maxDuration = 0;
    for (const m of movements) {
      const dist = Math.sqrt((m.tx - m.pup.x) ** 2 + (m.ty - m.pup.y) ** 2);
      if (dist < 3) continue;

      const duration = (dist / PHYSICS.PUP_WALK_SPEED) * 1000;
      maxDuration = Math.max(maxDuration, duration);

      const startX = m.pup.x;
      const startY = m.pup.y;
      const proxy = { t: 0 };

      this.tweens.add({
        targets: proxy,
        t: 1,
        duration,
        ease: "Linear",
        onUpdate: () => {
          const x = startX + (m.tx - startX) * proxy.t;
          const y = startY + (m.ty - startY) * proxy.t;
          m.pup.setPosition(x, y);
          m.pup.setSurfaceAngle(m.surfaceAngle);
          m.pup.refreshTendrils();
          this.chainGraph.updateNodePosition(m.nodeId, x, y);
          this.chainRenderer.redraw();
        },
      });
    }

    return maxDuration;
  }

  private computePlatformTargets(
    nodeIds: string[],
    info: SurfaceNodeInfo,
    effectiveR: number,
    movements: Array<{ nodeId: string; pup: Pup; tx: number; ty: number; surfaceAngle: number }>
  ) {
    const w = info.width ?? 100;
    const h = info.height ?? 20;
    const surfaceY = info.cy - h / 2 - PHYSICS.PUP_RADIUS - CHAIN.BODY_LIFT;
    const minSX = info.cx - w / 2 + PHYSICS.PUP_RADIUS;
    const maxSX = info.cx + w / 2 - PHYSICS.PUP_RADIUS;

    for (const nid of nodeIds) {
      const pup = this.pupMap.get(nid);
      if (!pup) continue;

      const neighborIds = this.chainGraph.getNeighborIds(nid);
      if (neighborIds.length === 0) continue; // orphaned — don't move

      // Constrain x to surface bounds and within effectiveR of every chain neighbor
      let lower = minSX;
      let upper = maxSX;
      for (const nbrId of neighborIds) {
        const nbr = this.chainGraph.getNode(nbrId);
        if (!nbr) continue;
        const dy = surfaceY - nbr.y;
        if (Math.abs(dy) >= effectiveR) continue;
        const maxDx = Math.sqrt(effectiveR * effectiveR - dy * dy);
        lower = Math.max(lower, nbr.x - maxDx);
        upper = Math.min(upper, nbr.x + maxDx);
      }
      if (lower > upper) continue;

      let tx: number;
      if (neighborIds.length >= 2) {
        // Bridging pup: walk to midpoint between neighbors to optimise the link
        let sumX = 0;
        for (const nbrId of neighborIds) {
          const nbr = this.chainGraph.getNode(nbrId);
          if (nbr) sumX += nbr.x;
        }
        tx = Math.max(lower, Math.min(upper, sumX / neighborIds.length));
      } else {
        // Frontier pup (one neighbor): extend as far toward the goal as possible
        tx = upper;
      }

      movements.push({ nodeId: nid, pup, tx, ty: surfaceY, surfaceAngle: Math.PI / 2 });
    }
  }

  private computeAsteroidTargets(
    nodeIds: string[],
    info: SurfaceNodeInfo,
    effectiveR: number,
    movements: Array<{ nodeId: string; pup: Pup; tx: number; ty: number; surfaceAngle: number }>
  ) {
    const astR = (info.radius ?? 40) + PHYSICS.PUP_RADIUS + CHAIN.BODY_LIFT;

    for (const nid of nodeIds) {
      const node = this.chainGraph.getNode(nid)!;
      const pup = this.pupMap.get(nid);
      if (!pup) continue;

      const neighborIds = this.chainGraph.getNeighborIds(nid);
      if (neighborIds.length === 0) continue; // orphaned — don't move

      // Choose ideal surface angle: midpoint of neighbors (bridging) or toward goal (frontier)
      let idealAngle: number;
      if (neighborIds.length >= 2) {
        let sumX = 0, sumY = 0;
        for (const nbrId of neighborIds) {
          const nbr = this.chainGraph.getNode(nbrId);
          if (nbr) { sumX += nbr.x; sumY += nbr.y; }
        }
        idealAngle = Math.atan2(sumY / neighborIds.length - info.cy, sumX / neighborIds.length - info.cx);
      } else {
        // Frontier: rotate toward the goal
        idealAngle = Math.atan2(this.levelData.goal.y - info.cy, this.levelData.goal.x - info.cx);
      }

      // Walk from current angle toward ideal, stopping where any neighbor link would break
      const currentAngle = Math.atan2(node.y - info.cy, node.x - info.cx);
      let angleDiff = idealAngle - currentAngle;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      const direction = angleDiff >= 0 ? 1 : -1;

      const angleStep = 0.03 * direction;
      let bestAngle = currentAngle;

      for (
        let testAngle = currentAngle + angleStep;
        Math.abs(testAngle - currentAngle) < Math.abs(angleDiff);
        testAngle += angleStep
      ) {
        const testX = info.cx + Math.cos(testAngle) * astR;
        const testY = info.cy + Math.sin(testAngle) * astR;

        let allValid = true;
        for (const nbrId of neighborIds) {
          const nbr = this.chainGraph.getNode(nbrId);
          if (!nbr) continue;
          const dist = Math.sqrt((testX - nbr.x) ** 2 + (testY - nbr.y) ** 2);
          if (dist > effectiveR) { allValid = false; break; }
        }
        if (!allValid) break;
        bestAngle = testAngle;
      }

      const tx = info.cx + Math.cos(bestAngle) * astR;
      const ty = info.cy + Math.sin(bestAngle) * astR;
      movements.push({
        nodeId: nid,
        pup,
        tx,
        ty,
        surfaceAngle: Math.atan2(info.cy - ty, info.cx - tx),
      });
    }
  }

  /**
   * Handle a lost pup: animate walk-back to origin, non-blocking.
   * Immediately loads the next pup.
   */
  private onPupLost(pup: Pup) {
    this.stopFollowing();

    // Prevent double-handling
    if (pup.pupState === PupState.WALKING_BACK) return;

    this.walkingBackPups.push(pup);
    pup.walkBack(this.levelData.origin.x, () => {
      this.walkingBackPups = this.walkingBackPups.filter((p) => p !== pup);
    });

    // Non-blocking: immediately continue the game
    if (this.pupsRemaining <= 0 && !this.hasWon) {
      this.time.delayedCall(1000, () => {
        this.events.emit("levelFailed");
      });
    } else {
      this.panHome(800);
      this.time.delayedCall(400, () => this.loadNextPup());
    }
  }

  private stopFollowing() {
    if (this.isFollowingPup) {
      this.cameras.main.stopFollow();
      this.isFollowingPup = false;
    }
  }

  private panHome(duration: number) {
    this.cameras.main.pan(this.homeX, this.homeY, duration, "Power2");
  }

  update() {
    if (!this.currentPup) return;

    // Update face direction during flight
    if (this.currentPup.pupState === PupState.FLYING) {
      this.currentPup.updateFlightFace();

      // Lost if pup leaves the generous world bounds
      if (
        this.currentPup.x < -200 ||
        this.currentPup.x > GAME_WIDTH * 3 + 200 ||
        this.currentPup.y > GAME_HEIGHT + 200
      ) {
        this.onPupLost(this.currentPup);
        return;
      }

      // Only follow the pup if it leaves the visible camera area
      const cam = this.cameras.main;
      const margin = 40;
      const pupX = this.currentPup.x;
      const pupY = this.currentPup.y;
      const inView =
        pupX > cam.scrollX + margin &&
        pupX < cam.scrollX + cam.width - margin &&
        pupY > cam.scrollY + margin &&
        pupY < cam.scrollY + cam.height - margin;

      if (!inView && !this.isFollowingPup) {
        this.cameras.main.startFollow(this.currentPup, false, 0.08, 0.08);
        this.isFollowingPup = true;
      }
    }
  }
}
