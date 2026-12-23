/**
 * Makes clean audio sound like a game from 1991 turned up far too loud: few
 * samples a second, few steps of volume, and everything past the limit cut
 * flat, as when a small speaker is overdriven.
 */
const RATE = 11025; // samples per second, as old sound cards had
const STEPS = 40; // volume levels each way
const DRIVE = 5.5; // how far past the limit the average sound is pushed
/** Peak of the result. Cut flat like this it sounds loud at any level, so this keeps it as loud as the other themes. */
const LEVEL = 0.114;

export function blowOut(x: Float32Array, sampleRate: number): Float32Array {
  const out = new Float32Array(x.length);
  let sum = 0;
  for (const v of x) sum += v * v;
  const gain = DRIVE / (Math.sqrt(sum / x.length) * 4 || 1);

  // Take a sample now and then and hold it, which adds the gritty ringing.
  const every = sampleRate / RATE;
  let next = 0;
  let held = 0;
  let low = 0;
  let [a, b, high] = [0, 0, 0];
  const smooth = 1 - Math.exp((-2 * Math.PI * 6000) / sampleRate);
  const thump = 1 - Math.exp((-2 * Math.PI * 190) / sampleRate);
  for (let i = 0; i < x.length; i++) {
    if (i >= next) {
      next += every;
      const hiss = (Math.random() - 0.5) * 0.05;
      // Cut the top sooner than the bottom, like a cone hitting its frame.
      const cut = Math.max(-1, Math.min(0.82, x[i]! * gain + hiss));
      held = Math.round(cut * STEPS) / STEPS;
    }
    // A small speaker: dull on top, and no very deep notes.
    a += smooth * (held - a);
    b += smooth * (a - b);
    low += thump * (b - low);
    high = (b - low) * 1.5; // what the missing bass took away, given back as loudness
    out[i] = Math.max(-1, Math.min(1, high)) * LEVEL;
  }
  return out;
}
