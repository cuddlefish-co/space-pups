/**
 * THE CARDINAL RULE: space pups do not die, and there is no violence.
 *
 * Every pup is always somewhere safe: in the lineup, in flight, holding on, or
 * sitting dizzy next to the lineup after a miss from high up. Nothing may hurt, eat, burn or
 * destroy a pup. Hazards tickle, bounce, whirl or delay, and running out of time
 * costs a star, never a pup. New mechanics must follow this, in what they
 * show and say as well as what they do. `test/rules.test.ts` counts the pups.
 */

import type { LevelData, PupKind, Special, SurfaceDef } from "./types.ts";

/** Tuning shared by the game, the aim preview and the level checker. */
export const WORLD = { WIDTH: 600, HEIGHT: 1100, GROUND_Y: 1070 };
/** The left and right side of a level. */
export const sidesOf = ({ sides }: Pick<LevelData, "sides">): [number, number] => sides ?? [0, WORLD.WIDTH];
/** The highest place in a level that is `y` or more down the screen, below the buttons and words at the top. */
export const under = (level: Pick<LevelData, "sides">, y: number) => {
  const [left, right] = sidesOf(level);
  return WORLD.HEIGHT - ((WORLD.HEIGHT - y) * (right - left)) / WORLD.WIDTH;
};

/** The bottom of every level: a short sling standing on the ground, with the lineup to the right of it. */
export const BASE = {
  LAUNCHER: { x: 300, y: 1015 },
  /** Half the width of the mat under the sling. */
  GAP: 40,
  /** The body of the pup who holds the first link, up on a block next to the sling. */
  ORIGIN: { x: 376, y: 1009 },
};

export const PUP = {
  RADIUS: 12,
  /** How far legs hold the body off the surface. */
  LIFT: 13,
};

/**
 * How far apart two pups can be and still link. Each stretches one tentacle to the
 * middle, so none gets much longer than the ones it stands on.
 */
export const REACH = 66;
export const LONG_REACH = 100;
/** Babies have short arms. Nobody can link to one from further away than this. */
export const BABY_REACH = 50;
/** A piece of the ship can't reach out at all, so a pup has to get this close to hold it. */
export const PART_REACH = 44;
/** A big hug stretches every link by this much. */
export const HUG_STRETCH = 1.4;

/** Vines and ropes: pups hang on where they touch one, and climb instead of walking. */
export const hangs = (s: SurfaceDef) => s.type === "vine" || s.type === "rope";

/** Whether a pup is this kind of special, by itself or thanks to an item. */
export const has = (kind: PupKind, special: Special) => kind.special === special || kind.boost === special;

/** Things that are launched like pups, but aren't: goo and ropes. */
export const isThing = (kind: PupKind) => has(kind, "goo") || has(kind, "line");

export const LAUNCH = {
  /** Pointing closer to the pup than this doesn't turn the sling. */
  NEAR: 60,
  /** How hard a pull is: less than MIN_PULL cancels, PULL is full power. */
  MIN_PULL: 14,
  PULL: 220,
  /** How far the pointer goes for full power, in pixels of the whole screen, so it is as far for a finger in every level. Longer makes aiming finer. */
  TRAVEL: 420,
  /** How much slower power grows at the start of a pull than at the end, so short hops are easy to aim. 0 would be a straight line. */
  CURVE: 1.6,
  /** Pulls that begin near an edge of the screen reach full power sooner, but never sooner than this. */
  MIN_ROOM: 50,
  MIN_SPEED: 3, // pixels per tick
  /** Enough to reach the top of the screen from the sling. */
  MAX_SPEED: 26,
  MIN_ANGLE: -Math.PI * 0.94,
  MAX_ANGLE: -Math.PI * 0.06,
  DEFAULT_ANGLE: -Math.PI / 2,
};

/** Takes the shake out of a hand that is aiming (`Steady` in flight.ts). */
export const STEADY = {
  /** How closely the aim follows a hand that is nearly still, in Hz. Lower is calmer, and slower. */
  CALM: 1.5,
  /** How much closer it follows for each pixel a second the hand moves, so that a quick pull doesn't lag. */
  QUICK: 0.015,
  /** How quickly it notices that the hand sped up or slowed down, in Hz. */
  NOTICE: 1.5,
};

export const FLIGHT = {
  TICK_MS: 1000 / 60,
  GRAVITY: 0.2778, // pixels per tick² at level gravity 1
  DRAG: 0.99,
  WALL_BOUNCE: 0.65,
  /** The cushions at the sides of the screen. */
  EDGE_BOUNCE: 0.6,
  /** A hit slower than this doesn't bounce. Each one in a row off the same wall, or within BOUNCE_SOON ticks, has to be faster by as much again. */
  BOUNCE_MIN: 1.2,
  BOUNCE_SOON: 15,
  /** Ticks a pup with no bounce left can lie on top of a wall before it tumbles off. */
  BOUNCE_REST: 15,
  MAX_TICKS: 480,
  /** A pup that misses without ever getting higher above the ground than this lands on its feet and walks back to the lineup. From higher up it gets dizzy. */
  SOFT_FALL: 200,
  /** Babies: how much faster they set off, how little they slow down, and what a bounce leaves them. */
  BABY_SPEED: 1.15,
  BABY_DRAG: 0.997,
  BABY_BOUNCE: 0.95,
  BABY_TICKS: 900,
  ICE_DRAG: 0.983,
  /** How far the gravity of heavy asteroids and black holes extends. */
  PULL_RANGE: 230,
  HEAVY_GRAVITY: 1.25,
  /** How fast pups come down in space, compared with everywhere else. Speed goes with the square root of gravity. */
  MOON_FALL: 0.5,
  /** Trampolines give at least MIN and at most MAX speed back. */
  BOUNCY_BOOST: 1.25,
  BOUNCY_MIN: 12.5,
  BOUNCY_MAX: 17,
  WORMHOLE_RADIUS: 26,
  /** Ticks a rocket pup flies straight before it falls like any other. */
  ROCKET_BURN: 38,
  /** Parasails: fastest fall, fastest sideways steering, and how quickly it responds. */
  GLIDE_FALL: 2.6,
  GLIDE_SPEED: 5,
  GLIDE_TURN: 0.06,
  GLIDE_TICKS: 900,
};

/** Times in ticks, 60 to the second. */
export const TIMING = {
  CRUMBLE: 720,
  REGROW: 240,
  /** How often pups look for a better place to stand while things move. */
  RETHINK: 30,
  FREEZE: 600,
  /** How long a piece of a puzzle takes to slide into place. */
  SLIDE: 70,
};

/** Puzzles: how far from a piece on a rail a pup with a collar still moves it, and how many pixels it goes each tick. */
export const MAGNET = { REACH: 110, SPEED: 1.5 };
