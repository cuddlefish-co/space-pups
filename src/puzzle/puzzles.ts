import type { LevelFile } from "../core/levelFile.ts";
import type { SurfaceDef, Vec } from "../core/types.ts";

/**
 * Test levels where the plan is hard and the aim is easy. Each has a fixed set of pups, and pads that
 * move pieces of the level once the right pup sits on them, so what lands first decides what can land next.
 * They are not part of `levels/`, so nothing about the acts, stars or crew counts them.
 * `node tools/check-puzzles.ts` tries every order and says which ones work.
 */
export interface Puzzle extends LevelFile {
  /** What to know about the pads here, for the list of puzzles. */
  about: string;
}

/** A cell with a floor to land on, closed at the top and the sides, so the way in is up through the bottom. Its walls are too springy even for sticky pups. `at` is where a pup in it sits. */
function cell({ x, y }: Vec, slides?: SurfaceDef["slides"]): SurfaceDef[] {
  const own = slides && { slides };
  return [
    { type: "platform", x, y: y + 30, width: 50, height: 10, ...own },
    { type: "wall", x, y: y - 27, width: 72, height: 12, bouncy: true, ...own },
    { type: "wall", x: x - 32, y: y + 9, width: 8, height: 60, bouncy: true, ...own },
    { type: "wall", x: x + 32, y: y + 9, width: 8, height: 60, bouncy: true, ...own },
  ];
}

/** Closes a cell from below. */
const gate = ({ x, y }: Vec, slides: SurfaceDef["slides"]): SurfaceDef => ({ type: "wall", x, y: y + 54, width: 64, height: 12, bouncy: true, slides });
/** Just big enough for one pup, who sits at `x`, `y`. */
const perch = ({ x, y }: Vec): SurfaceDef => ({ type: "platform", x, y: y + 30, width: 30, height: 10 });

const COLUMN: Vec[] = [{ x: 410, y: 957 }, { x: 432, y: 905 }];

export const PUZZLES: Puzzle[] = [
  {
    name: "Tip the Scales",
    about: "The heavy pup's weight moves a gate.",
    hint: "Only the heavy pup is heavy enough for the scale.",
    puzzle: true,
    sides: [120, 480],
    helmets: 3,
    par: 3,
    specials: ["heavy", null, null],
    goals: [{ x: 255, y: 800 }],
    sleepers: [...COLUMN, { x: 436, y: 850 }],
    surfaces: [
      perch({ x: 255, y: 800 }), ...COLUMN.map(perch), perch({ x: 436, y: 850 }),
      ...cell({ x: 312, y: 830 }), ...cell({ x: 376, y: 830 }),
      gate({ x: 376, y: 830 }, [{ pad: 1, x: -64, y: 0 }]),
      { type: "platform", x: 185, y: 925, width: 76, height: 12, pad: { id: 1, by: "heavy" }, slides: [{ pad: 1, x: 0, y: 34 }] },
    ],
  },
  {
    name: "Loose Pieces",
    about: "Magnet pups pull the pieces of their own colour.",
    hint: "A collar on the plate of its colour pulls every piece of that colour along.",
    puzzle: true,
    sides: [120, 480],
    helmets: 4,
    par: 4,
    magnets: [],
    colors: [0, 1, 0, 1],
    goals: [{ x: 312, y: 741 }],
    sleepers: [...COLUMN, { x: 438, y: 860 }, { x: 436, y: 808 }],
    surfaces: [
      { type: "platform", x: 312, y: 769, width: 30, height: 6 },
      ...COLUMN.map(perch), perch({ x: 438, y: 860 }), perch({ x: 436, y: 808 }),
      ...cell({ x: 230, y: 805 }, [{ pad: 1, x: 82, y: 0 }]),
      ...cell({ x: 376, y: 805 }),
      gate({ x: 376, y: 805 }, [{ pad: 1, x: -64, y: 0 }]),
      // The blue plate is in a pit by the side, under a red lid
      { type: "platform", x: 160, y: 1000, width: 76, height: 12, pad: { id: 1, by: "blue" } },
      { type: "wall", x: 203, y: 985, width: 8, height: 60, bouncy: true },
      { type: "wall", x: 163, y: 940, width: 86, height: 12, bouncy: true, slides: [{ pad: 2, x: 67, y: -81 }] },
      { type: "platform", x: 245, y: 935, width: 56, height: 12, pad: { id: 2, by: "red" } },
    ],
  },
  {
    name: "Hold Still",
    about: "A sticky pup holds a moving piece where it is.",
    hint: "Whatever the sticky pup clings to stays where it is. Only springy walls shake it off.",
    puzzle: true,
    sides: [120, 480],
    helmets: 4,
    par: 4,
    specials: ["sticky", "heavy", null, "heavy"],
    goals: [{ x: 250, y: 790 }],
    sleepers: [...COLUMN, { x: 438, y: 860 }, { x: 430, y: 808 }],
    surfaces: [
      perch({ x: 250, y: 790 }),
      ...COLUMN.map(perch), perch({ x: 438, y: 860 }), perch({ x: 430, y: 808 }),
      { type: "platform", x: 304, y: 885, width: 50, height: 10, slides: [{ pad: 1, x: 0, y: -110 }, { pad: 2, x: 0, y: -160 }] },
      ...cell({ x: 370, y: 805 }),
      gate({ x: 370, y: 805 }, [{ pad: 2, x: -64, y: 0 }]),
      { type: "platform", x: 215, y: 945, width: 60, height: 12, pad: { id: 1, by: "heavy" }, slides: [{ pad: 1, x: 0, y: 24 }] },
      { type: "platform", x: 165, y: 865, width: 60, height: 12, pad: { id: 2, by: "heavy" }, slides: [{ pad: 2, x: 0, y: 24 }] },
    ],
  },
];
