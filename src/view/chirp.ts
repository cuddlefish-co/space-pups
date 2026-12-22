import type { PupKind } from "../core/types.ts";
import { has } from "../core/rules.ts";

/**
 * The pups' voices: short wet chirps, worked out sample by sample. Every pup
 * has its own pitch, speed, curl at the end and number of trailing droplets.
 */
export const CHIRPS = ["gurgle", "sadGurgle", "squish", "droplet", "gulp"] as const;
export type ChirpName = (typeof CHIRPS)[number];

/** Most pups gurgle and babies squish. Droplet and gulp are kept for kinds of pup still to come. */
export const chirpOf = (kind: PupKind): ChirpName => (has(kind, "baby") ? "squish" : "gurgle");

/** How many pups can sound different from each other. */
export const VOICES = 24;
export const CHIRP_RATE = 32000;

/** Spreads voices out evenly, so neighbours in the lineup never sound alike. */
const spread = (voice: number, by: number) => (voice * by + 0.17) % 1;

/** Moves through some values evenly as `u` goes from 0 to 1, by ratio, as pitch is heard. */
function glide(u: number, values: number[]) {
  const at = Math.max(0, Math.min(1, u)) * (values.length - 1);
  const i = Math.min(values.length - 2, Math.floor(at));
  const smooth = (1 - Math.cos((at - i) * Math.PI)) / 2;
  return values[i]! * (values[i + 1]! / values[i]!) ** smooth;
}

export function chirp(name: ChirpName, voice: number): Float32Array<ArrayBuffer> {
  const pitch = 2 ** ((spread(voice, 0.618) * 13 - 6) / 12);
  const slow = 0.85 + spread(voice, 0.382) * 0.4;
  /** Ends going up like a question, or down. */
  const curl = 0.8 + spread(voice, 0.755) * 0.55;
  const out = new Float32Array(Math.ceil((name === "sadGurgle" ? 0.95 : 0.42) * CHIRP_RATE));
  let seed = voice * 7919 + 17;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;

  /** One sound from a throat: a sliding pitch, with the overtones nearest to `mouth` let through. */
  const sing = (from: number, length: number, volume: number, pitches: number[], { mouth = [1200], flutter = 0, wobble = 0, fade = 2.2, bubbles = [34, 34] } = {}) => {
    const long = length * slow;
    let phase = 0;
    let bubble = 0;
    for (let i = 0; i < long * CHIRP_RATE; i++) {
      const t = i / CHIRP_RATE;
      const u = t / long;
      bubble += (2 * Math.PI * glide(u, bubbles)) / CHIRP_RATE;
      const f = glide(u, pitches) * pitch * (1 + wobble * Math.sin(bubble));
      phase += (2 * Math.PI * f) / CHIRP_RATE;
      const open = mouth.length > 1 ? glide(u, mouth) : mouth[0]!;
      let v = 0;
      for (let h = 1; h <= 5; h++) v += (Math.sin(phase * h) / h ** 1.3) * (0.12 + Math.exp(-(((f * h - open) / 620) ** 2)));
      const loud = Math.min(1, t / 0.004) * (1 - u) ** (fade - 1) * Math.min(1, (1 - u) * 12) * (1 - flutter * (0.5 + 0.5 * Math.sin(bubble)));
      const at = Math.round(from * slow * CHIRP_RATE) + i;
      if (at < out.length) out[at]! += v * loud * volume;
    }
  };
  /** Lips and slime: noise through a narrow gap that opens up. */
  const smack = (from: number, length: number, volume: number, gap: number[]) => {
    let [low, band] = [0, 0];
    const long = length * slow;
    for (let i = 0; i < long * CHIRP_RATE; i++) {
      const u = i / (long * CHIRP_RATE);
      const f = 2 * Math.sin((Math.PI * glide(u, gap)) / CHIRP_RATE);
      low += f * band;
      band += f * (noise() - low - 0.35 * band);
      const at = Math.round(from * slow * CHIRP_RATE) + i;
      if (at < out.length) out[at]! += band * volume * Math.sin(Math.PI * u) ** 0.7 * (0.6 + 0.4 * Math.sin(u * 40));
    }
  };

  let end: number;
  if (name === "droplet") {
    smack(0, 0.012, 0.35, [2200, 3000]);
    sing(0.004, 0.075, 0.8, [520, 700, 1350], { fade: 1.8 });
    sing(0.085, 0.09, 1, [640, 900, 1750 * curl], { fade: 1.8 });
    end = 0.175;
  } else if (name === "gulp") {
    smack(0, 0.03, 0.25, [500, 1100]);
    sing(0, 0.19, 1, [560, 310, 420, 1150 * curl], { mouth: [500, 700, 2100], fade: 1.35 });
    end = 0.19;
  } else if (name === "squish") {
    smack(0, 0.07, 0.75, [700, 1500, 3400]);
    sing(0.05, 0.13, 0.9, [820, 1600, 1250 * curl], { mouth: [1000, 2300], fade: 1.6 });
    end = 0.18;
  } else if (name === "sadGurgle") {
    // A little "oh", then a long bubbly sigh that sinks and slows down.
    sing(0, 0.13, 0.75, [620, 800, 690], { mouth: [900, 1300], flutter: 0.5, wobble: 0.06, fade: 1.5 });
    sing(0.15, 0.46, 1, [740, 660, 470, 330, 270], { mouth: [1300, 800, 450], flutter: 0.75, wobble: 0.11, fade: 1.45, bubbles: [26, 17, 9] });
    end = 0.6;
  } else {
    smack(0, 0.02, 0.3, [900, 1800]);
    sing(0, 0.24, 1, [430, 620, 900, 1150 * curl], { mouth: [700, 1700], flutter: 0.8, wobble: 0.13, fade: 1.5 });
    end = 0.23;
  }
  // A last droplet or two, or none.
  if (name === "sadGurgle") sing(end, 0.05, 0.16, [420, 700], { mouth: [700] });
  else for (let i = 0; i < voice % 3; i++) sing(end + i * 0.035, 0.028, 0.22, [1500, 2400 + i * 500], { mouth: [2400] });

  // The same loudness for everyone.
  let sum = 0;
  let peak = 0;
  for (const v of out) {
    sum += v * v;
    peak = Math.max(peak, Math.abs(v));
  }
  const gain = Math.min(0.9 / peak, 0.084 / Math.sqrt(sum / CHIRP_RATE));
  return out.map((v) => v * gain);
}
