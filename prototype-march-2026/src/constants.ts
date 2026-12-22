export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 720;

export const PHYSICS = {
  GRAVITY_Y: 1,
  PUP_RADIUS: 15,
  PUP_DENSITY: 0.002,
  PUP_RESTITUTION: 0.3,
  PUP_FRICTION: 0.5,
  PUP_WALK_SPEED: 80, // pixels per second for walking animation
};

export const LAUNCHER = {
  TUBE_LENGTH: 100,
  TUBE_WIDTH: 36,
  PLUNGER_MAX_PULL: 90,
  LAUNCH_MULTIPLIER: 0.45,
  DEFAULT_ANGLE: -Math.PI / 4, // 45° up-right
  MIN_ANGLE: -Math.PI * 0.85, // nearly straight up
  MAX_ANGLE: -Math.PI * 0.05, // nearly horizontal right
  TUBE_COLOR: 0x4488aa,
  TUBE_WALL_WIDTH: 4,
  PLUNGER_COLOR: 0x8b4513,
};

export const CHAIN = {
  LINK_RADIUS: 150,
  LINK_COLOR: 0x00ffff,
  LINK_WIDTH: 3,
  ORIGIN_COLOR: 0x00ff00,
  GOAL_COLOR: 0xffd700,
  ANCHOR_RADIUS: 15,
  // Leg tendrils (point toward surface, lift body up)
  LEG_COUNT: 6,
  LEG_LENGTH: 22,
  LEG_WIDTH: 2,
  BODY_LIFT: 18, // how far body center is lifted off surface
  // Arm tendrils (reach toward linked pups)
  ARM_LENGTH: 35,
  ARM_WIDTH: 2,
  // Per-pup tendril colors (cycle through these)
  TENDRIL_COLORS: [
    0x44ddff, // cyan
    0xff66aa, // pink
    0x66ff88, // green
    0xffaa44, // orange
    0xaa66ff, // purple
    0xff4466, // red
    0x44ffcc, // teal
    0xffdd44, // yellow
  ] as readonly number[],
  TENDRIL_LENGTH: 35, // kept for effective radius calculation
};

export const COLORS = {
  PUP_WAITING: 0xff8844,
  PUP_FLYING: 0xff6622,
  PUP_STUCK: 0xffaa66,
  PLATFORM: 0x666688,
  ASTEROID: 0x887766,
  WALL: 0x556655,
  BACKGROUND: 0x0a0a2e,
};

export const COLLISION = {
  PUP: 0x0001,
  SURFACE: 0x0002,
  ANCHOR: 0x0004,
};
