import Phaser from "phaser";
import { Pup } from "../objects/Pup";
import { PupState } from "../types";

export class StickSystem extends Phaser.Events.EventEmitter {
  constructor(scene: Phaser.Scene) {
    super();

    scene.matter.world.on(
      "collisionstart",
      (event: Phaser.Physics.Matter.Events.CollisionStartEvent) => {
        for (const pair of event.pairs) {
          this.handleCollision(pair);
        }
      }
    );
  }

  private handleCollision(pair: Phaser.Types.Physics.Matter.MatterCollisionPair) {
    const bodyA = pair.bodyA as MatterJS.BodyType;
    const bodyB = pair.bodyB as MatterJS.BodyType;

    // Find which is the pup and which is the surface
    let pupBody: MatterJS.BodyType | null = null;
    let surfaceBody: MatterJS.BodyType | null = null;

    if (bodyA.label === "surface" && this.isPupBody(bodyB)) {
      pupBody = bodyB;
      surfaceBody = bodyA;
    } else if (bodyB.label === "surface" && this.isPupBody(bodyA)) {
      pupBody = bodyA;
      surfaceBody = bodyB;
    }

    if (!pupBody || !surfaceBody) return;

    // Get the Pup game object
    const pup = this.getPupFromBody(pupBody);
    if (!pup || pup.pupState !== PupState.FLYING) return;

    // Mark as stuck and notify (GameScene calls pup.stick() with surface info)
    pup.pupState = PupState.STUCK;
    this.emit("pup-stuck", pup, surfaceBody);
  }

  private isPupBody(body: MatterJS.BodyType): boolean {
    const gameObject = body.gameObject as Phaser.GameObjects.GameObject | null;
    return gameObject?.getData?.("isPup") === true;
  }

  private getPupFromBody(body: MatterJS.BodyType): Pup | null {
    const gameObject = body.gameObject as Phaser.GameObjects.GameObject | null;
    return (gameObject?.getData?.("pupRef") as Pup) ?? null;
  }
}
