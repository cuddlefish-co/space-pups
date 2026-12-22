import assert from "node:assert/strict";
import { test } from "node:test";
import { CHIRPS, CHIRP_RATE, VOICES, chirp } from "../src/view/chirp.ts";

/** How long it can be heard, in seconds. */
const heard = (x: Float32Array) => (x.findLastIndex((v) => Math.abs(v) > 0.02) + 1) / CHIRP_RATE;

test("every chirp is short, clean and about as loud as the others", () => {
  for (const name of CHIRPS) for (let voice = 0; voice < VOICES; voice++) {
    const x = chirp(name, voice);
    const peak = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    assert.ok(x.every(Number.isFinite), `${name} ${voice}`);
    assert.ok(peak > 0.25 && peak <= 0.91, `${name} ${voice} peaks at ${peak}`);
    assert.ok(heard(x) > 0.1 && heard(x) < (name === "sadGurgle" ? 0.9 : 0.4), `${name} ${voice} lasts ${heard(x)}`);
    assert.ok(Math.abs(x.at(-1)!) < 0.02, `${name} ${voice} is cut off`);
  }
});

test("every pup has its own voice, and keeps it", () => {
  for (const name of CHIRPS) {
    assert.deepEqual(chirp(name, 5), chirp(name, 5));
    const all = Array.from({ length: VOICES }, (_, v) => chirp(name, v).slice(0, 4000).join());
    assert.equal(new Set(all).size, VOICES);
  }
});
