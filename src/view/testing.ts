import { load, save } from "./storage.ts";
import type { TrackName } from "./music.ts";

/** True with `npm run dev`, on the website (`npm run build:site`) and in what `npm run build:test` makes, and never in `npm run build`, which is for the App Store. */
// The tests run without Vite, where there is no `env`.
export const TESTING = import.meta.env ? import.meta.env.DEV || import.meta.env.MODE === "site" || import.meta.env.MODE === "testing" : false;
/** True where the level builder and the gallery are: with `npm run dev` and on the website. */
export const TOOLS = import.meta.env ? import.meta.env.DEV || import.meta.env.MODE === "site" : false;

/** True where the settings have the dev mode switch: in every test version, and on TestFlight (`npm run build:testflight`), where it starts off. */
export const DEV_SWITCH = TESTING || (import.meta.env ? import.meta.env.MODE === "testflight" : false);

/**
 * Dev mode: every zone, level and ending can be played without winning the ones before, and the list of levels
 * shows how hard each one is. The shop shows everything, unlocked or not. On in a test version until it is switched off in the settings, and the other way round on TestFlight.
 */
// It was called anyLevel when that was all it did
export const devMode = () => DEV_SWITCH && load("devMode", load("anyLevel", TESTING));
export const setDevMode = (on: boolean) => save("devMode", on);

/** Songs to listen to in the settings: the one in use, and others to choose between, also for a part that is to come before it. */
export const BAJA_SONGS: ReadonlyArray<readonly [TrackName, string]> = [
  ["desertCalabaceado", "Calabaceado"], ["desertNorteno", "Norteño"], ["desertNocturne", "Nocturne"], ["desertProcession", "Procession"],
];
