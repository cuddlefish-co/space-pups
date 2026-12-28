import { LEVELS } from "../core/levels.ts";
import { GIFTS, GIFT_AFTER, HINT_PRICE, OUTFITS, PERKS, type ItemId, type OutfitId, type PerkId, item } from "../core/shop.ts";

export const PREFIX = "space-pups:";

/** Something that turns up in the shop once enough stars are won. */
export type Unlock = { perk: (typeof PERKS)[number] } | { outfit: (typeof OUTFITS)[number] };

/** Somewhere else that progress is written to as well. */
let copy: ((key: string, value: string | null) => void) | null = null;
export const alsoSave = (to: typeof copy) => { copy = to; };

/** Used for the rest of the visit when the browser blocks storage. */
const memory = new Map<string, unknown>();

/** Saved progress. Falls back to defaults if there is none. */
export function load<T>(key: string, fallback: T): T {
  if (memory.has(key)) return memory.get(key) as T;
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function save(key: string, value: unknown) {
  copy?.(PREFIX + key, JSON.stringify(value));
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
    memory.delete(key);
  } catch {
    memory.set(key, value);
  }
}

/** Everything the player has won, bought, chosen for the pups or been shown. The sound setting and anything made in the level builder are not part of it. */
const PROGRESS = ["stars", "dust", "bag", "perks", "outfit", "met", "tries", "gifts", "parts", "trace", "story", "shipStory", "diveStory", "jungleStory", "found", "outfits", "hints", "bestDust"];

/** Back to how it was before the first launch. */
export function resetProgress() {
  for (const key of PROGRESS) {
    copy?.(PREFIX + key, null);
    memory.delete(key);
    try {
      localStorage.removeItem(PREFIX + key);
    } catch {
      // Then there is nothing stored either
    }
  }
}

/** What some levels were called before, so stars won back then still count. */
const ONCE: Record<string, string> = {
  "Mushroom Hop": "Boing", "Drifting Logs": "Drifters", Headwind: "Solar Wind", "Shifting Sands": "Eggshells", "Dust Devils": "Solar Flares", "Sea Legs": "Moonwalk", "Double Trouble": "Sleepyheads",
};

/** Best stars by level name, so reordering levels keeps progress. */
export function bestStars(level: string): number {
  const all = load<Record<string, number>>("stars", {});
  return all[level] ?? all[ONCE[level] ?? ""] ?? 0;
}

export function recordStars(level: string, stars: number) {
  const all = { ...load<Record<string, number>>("stars", {}) };
  all[level] = Math.max(bestStars(level), stars);
  save("stars", all);
}

export function totalStars(): number {
  return LEVELS.reduce((sum, l) => sum + bestStars(l.name), 0);
}

/** The most stardust picked up in one go on a level, out of `all`. Three stars always meant all of it, also before this was kept. */
export const bestDust = (level: string, all: number): number => (bestStars(level) === 3 ? all : Math.min(all, load<Record<string, number>>("bestDust", {})[level] ?? 0));
export function recordDust(level: string, specks: number) {
  const best = load<Record<string, number>>("bestDust", {});
  if (specks > (best[level] ?? 0)) save("bestDust", { ...best, [level]: specks });
}

export const dust = () => load("dust", 0);
export const addDust = (n: number) => save("dust", dust() + n);

/** Empty to begin with. */
const bag = () => load<Partial<Record<ItemId, number>>>("bag", {});
export const owned = (id: ItemId) => bag()[id] ?? 0;
export function give(id: ItemId, n = 1) {
  save("bag", { ...bag(), [id]: Math.max(0, owned(id) + n) });
}

/** Items caught in the level that hides them. */
export const caught = (id: ItemId) => load<ItemId[]>("found", []).includes(id);
export function keepFind(id: ItemId) {
  save("found", [...load<ItemId[]>("found", []), id]);
  give(id);
}
/** Whether the player has ever had one. Until then it is a secret, and can't be bought either. */
export const discovered = (id: ItemId) => caught(id) || id in bag();

/** Swap stardust for an item. False if there isn't enough. */
export function buy(id: ItemId): boolean {
  const { price } = item(id);
  if (dust() < price) return false;
  addDust(-price);
  give(id);
  return true;
}

export const unlocked = (id: PerkId) => totalStars() >= PERKS.find((p) => p.id === id)!.stars;
/** Unlocked upgrades work until the player switches them off. */
export const perkOn = (id: PerkId) => unlocked(id) && load<Partial<Record<PerkId, boolean>>>("perks", {})[id] !== false;
export function setPerk(id: PerkId, on: boolean) {
  save("perks", { ...load<Partial<Record<PerkId, boolean>>>("perks", {}), [id]: on });
}

/** Whether to show where a pup will land. On in every level until the player switches it off. */
export const tracing = () => load("trace", true);
export const setTracing = (on: boolean) => save("trace", on);

export const outfit = () => load<OutfitId>("outfit", "none");
const bought = () => load<OutfitId[]>("outfits", []);
/** Whatever is being worn counts too, as outfits used to be free. */
export const hasOutfit = (id: OutfitId) => id === "none" || id === outfit() || bought().includes(id);
/** Put on something the player has. */
export function setOutfit(id: OutfitId) {
  save("outfits", [...new Set([...bought(), outfit(), id])]);
  save("outfit", id);
}
/** Swap stardust for an outfit and put it on. False if there isn't enough. */
export function buyOutfit(id: OutfitId): boolean {
  const { price } = OUTFITS.find((o) => o.id === id)!;
  if (dust() < price) return false;
  addDust(-price);
  setOutfit(id);
  return true;
}

/** Whether the hint of a level was paid for. It can be read again as often as the player likes. */
export const hasHint = (level: string) => load<string[]>("hints", []).includes(level);
/** Swap stardust for a level's hint. False if there isn't enough. */
export function buyHint(level: string): boolean {
  if (dust() < HINT_PRICE) return false;
  addDust(-HINT_PRICE);
  save("hints", [...load<string[]>("hints", []), level]);
  return true;
}

/** Types of pup that have been introduced. */
export const met = (type: string) => load<string[]>("met", []).includes(type);
export const meet = (types: string[]) => save("met", [...new Set([...load<string[]>("met", []), ...types])]);

/** What became available between two star totals. */
export function newlyUnlocked(before: number, after: number): Unlock[] {
  const fresh = ({ stars }: { stars: number }) => stars > before && stars <= after;
  return [...PERKS.filter(fresh).map((perk) => ({ perk })), ...OUTFITS.filter(fresh).map((outfit) => ({ outfit }))];
}

/** Count running out of helmets on a level, or start again at none. */
export function countTry(level: string, reset = false) {
  const all = load<Record<string, number>>("tries", {});
  save("tries", { ...all, [level]: reset ? 0 : (all[level] ?? 0) + 1 });
}

/** Whether a level was ever won or lost. */
export const played = (level: string) => bestStars(level) > 0 || level in load<Record<string, number>>("tries", {});

/** A present for someone who keeps trying, once every few tries. */
export function claimGift(level: string): ItemId | null {
  if ((load<Record<string, number>>("tries", {})[level] ?? 0) < GIFT_AFTER) return null;
  countTry(level, true);
  const n = load("gifts", 0);
  save("gifts", n + 1);
  const id = GIFTS[n % GIFTS.length]!;
  give(id);
  return id;
}
