import type { LevelData } from "../types";

export const level01: LevelData = {
  id: 1,
  name: "First Contact",
  gravity: { x: 0, y: 0.85 },
  slingshot: { x: 150, y: 500 },
  pupCount: 10,
  origin: { x: 120, y: 550 },
  goal: { x: 1100, y: 350 },
  surfaces: [
    // Starting platform (near slingshot)
    { type: "platform", x: 150, y: 580, width: 200, height: 20 },
    // Stepping stone platforms
    { type: "platform", x: 400, y: 520, width: 220, height: 20 },
    { type: "platform", x: 620, y: 460, width: 200, height: 20 },
    // Floating asteroid
    { type: "asteroid", x: 820, y: 400, radius: 55 },
    // Goal platform
    { type: "platform", x: 1050, y: 380, width: 180, height: 20 },
  ],
};
