import Phaser from "phaser";
import { COLORS, COLLISION } from "../constants";
import type { SurfaceDef } from "../types";

export class LandscapeFeature {
  static create(
    scene: Phaser.Scene,
    def: SurfaceDef
  ): MatterJS.BodyType {
    const color =
      def.type === "platform"
        ? COLORS.PLATFORM
        : def.type === "asteroid"
          ? COLORS.ASTEROID
          : COLORS.WALL;

    if (def.type === "asteroid" && def.radius) {
      // Circle surface
      const g = scene.add.graphics();
      g.fillStyle(color);
      g.fillCircle(def.x, def.y, def.radius);
      g.lineStyle(2, 0xffffff, 0.15);
      g.strokeCircle(def.x, def.y, def.radius);

      const body = scene.matter.add.circle(def.x, def.y, def.radius, {
        isStatic: true,
        label: "surface",
        collisionFilter: {
          category: COLLISION.SURFACE,
          mask: COLLISION.PUP,
        },
      });
      (body as any).surfaceInfo = {
        type: "asteroid" as const,
        cx: def.x,
        cy: def.y,
        radius: def.radius,
      };
      return body;
    }

    // Rectangle surface
    const w = def.width ?? 100;
    const h = def.height ?? 20;

    const g = scene.add.graphics();
    g.fillStyle(color);
    g.fillRect(def.x - w / 2, def.y - h / 2, w, h);
    g.lineStyle(1, 0xffffff, 0.1);
    g.strokeRect(def.x - w / 2, def.y - h / 2, w, h);

    const body = scene.matter.add.rectangle(def.x, def.y, w, h, {
      isStatic: true,
      angle: def.angle ?? 0,
      label: "surface",
      collisionFilter: {
        category: COLLISION.SURFACE,
        mask: COLLISION.PUP,
      },
    });
    (body as any).surfaceInfo = {
      type: "platform" as const,
      cx: def.x,
      cy: def.y,
      width: w,
      height: h,
    };
    return body;
  }
}
