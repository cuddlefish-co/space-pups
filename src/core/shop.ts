import type { LevelData, Special } from "./types.ts";

/** One-time items. The first four are worn by the next pup; the rest work at once. */
export type ItemId = "rocket" | "mega" | "goo" | "parasail" | "rewind" | "revive" | "freeze" | "bridge" | "hug";

export interface Item {
  id: ItemId;
  name: string;
  about: string;
  /** In stardust. */
  price: number;
  /** What it makes the next pup, for items that are worn. */
  boost?: Special;
}

export const ITEMS: Item[] = [
  { id: "rocket", name: "Strap-on rocket", about: "The next pup starts in a straight line", price: 6, boost: "rocket" },
  { id: "mega", name: "Mega pup", about: "The next pup links from twice as far", price: 8, boost: "mega" },
  { id: "goo", name: "Goo boots", about: "The next pup clings to what it touches", price: 5, boost: "sticky" },
  { id: "parasail", name: "Parasail", about: "Steer the next pup as it floats down", price: 6, boost: "glide" },
  { id: "rewind", name: "Rewind", about: "Take back the last launch", price: 5 },
  { id: "revive", name: "Pick-me-up", about: "Every dizzy pup feels better and gets a helmet", price: 8 },
  { id: "freeze", name: "Time freeze", about: "Moving things stop for ten seconds", price: 5 },
  { id: "bridge", name: "Star bridge", about: "Put a small platform where you like", price: 9 },
  { id: "hug", name: "Big hug", about: "All links stretch further for 8 seconds", price: 8 },
];
export const item = (id: ItemId): Item => ITEMS.find((i) => i.id === id)!;

/** Lasting upgrades, unlocked by the total number of stars won. */
export type PerkId = "trace" | "steer" | "lineup";
export const PERKS: Array<{ id: PerkId; name: string; about: string; stars: number }> = [
  { id: "trace", name: "Landing trace", about: "See landings after level 10 too", stars: 10 },
  { id: "steer", name: "Steerable helmets", about: "Nudge every pup left or right as it flies", stars: 18 },
  { id: "lineup", name: "Spare helmet", about: "One more helmet on every level", stars: 45 },
];
/** The trace is free for everyone on this many levels. */
export const FREE_TRACE = 10;

export type OutfitId = "none" | "party" | "bow" | "wool" | "crown";
export const OUTFITS: Array<{ id: OutfitId; name: string; stars: number }> = [
  { id: "none", name: "Nothing", stars: 0 },
  { id: "party", name: "Party hat", stars: 3 },
  { id: "bow", name: "Bow tie", stars: 16 },
  { id: "wool", name: "Wool hat", stars: 32 },
  { id: "crown", name: "Crown", stars: 60 },
];

/** Running out of helmets this often on one level earns a gift, one of these in turn. */
export const GIFT_AFTER = 3;
export const GIFTS: ItemId[] = ["bridge", "revive", "hug", "rewind"];

/** A level as it is with the player's lasting upgrades. */
export function equip(level: LevelData, perks: { lineup: boolean; steer: boolean }): LevelData {
  return {
    ...level,
    helmets: level.helmets + (perks.lineup ? 1 : 0),
    steerable: perks.steer,
  };
}
