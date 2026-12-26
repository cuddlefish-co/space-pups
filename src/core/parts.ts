/**
 * Pieces of the flying saucer that crashed in Baja Blastoff. On a level, a goal
 * with a `part` is one of these to collect, and one without is a sleeping pup.
 * To have more of them, add one here, its drawing in `src/view/parts.ts`, and a level that has it.
 */
export const PARTS = {
  fin: { name: "Tail fin", about: "Keeps the ship pointing the way it is going." },
  seat: { name: "Pilot's seat", about: "Very squashy. Everyone wants to sit in it." },
  wheel: { name: "Steering wheel", about: "The ship went rather straight without it." },
  light: { name: "Headlight", about: "For parking on the dark side of moons." },
  tank: { name: "Goo tank", about: "The ship runs on goo." },
  battery: { name: "Battery", about: "Starts the engine, most mornings." },
  dome: { name: "Dome glass", about: "Keeps the stars out of everyone's eyes." },
  leg: { name: "Landing leg", about: "The part that makes landings gentle." },
  engine: { name: "Engine", about: "It goes hummmm. Nobody takes off without it." },
  snacks: { name: "Used Sluice Spring", about: "Second-hand. The sluice has never been the same." },
} as const;

export type PartId = keyof typeof PARTS;
export const PART_IDS = Object.keys(PARTS) as PartId[];

/** What some pieces were before, for progress and levels saved back then. */
export const nowPart = (id: string): PartId => (id === "antenna" ? "snacks" : (id as PartId));
