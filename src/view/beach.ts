import { type Pose, headOf, pup } from "./diver.ts";
import { eyePlace } from "./PupView.ts";
import { drawSun } from "./repairs.ts";
import { type G, type P, at, blob, lerp, line, poly, rand, waves } from "./sea.ts";
import { mix } from "./tentacle.ts";
import { type Light, type Rider, farKites, ventanaLives } from "./ventana.ts";

// Where the crew ends up after all, instead of flying home: La Ventana on a sunny afternoon. Baja Joe's is across the water,
// some of them lie in the sun on this side with a margarita each, some ride kites on the bay, and two of them fish.

const { sin, cos, PI, max, min } = Math;
const W = 600;

/** The water's edge on the far side, in front of Baja Joe's, which `drawVentana` draws once with this light. */
export const SHORE = 560;
export const NOON: Light = { color: 0xffffff, much: 0, lamps: false };
export const SKY = 0x3f9ee0;
const HAZE = 0xbfe8f2, SEA_FAR = 0x3fb2c4, SEA_NEAR = 0x7fdcd2, SAND = 0xf0d4a4, WET = 0xcfa878;

/** The near edge of the water, where the beach in front begins. It is further out on the left. */
const front = (x: number) => 858 + x * 0.12 + sin(x / 70) * 8;

/** Out on the bay, far and near. */
const RIDERS: readonly Rider[] = [
  { y: 70, from: 60, to: 300, size: 0.4, high: 160, secs: 10, late: 5 },
  { y: 130, from: 560, to: 320, size: 0.5, high: 200, secs: 12, late: 1 },
  { y: 215, from: 250, to: 560, size: 0.62, high: 250, secs: 13, late: 8 },
];

/** Who lies in the sun: where their chairs are on the beach in front, and when they sip, in seconds. */
interface Sunbather { x: number; y: number; tone: number; sip: number; baby?: boolean }
const LOUNGERS: readonly Sunbather[] = [
  { x: 74, y: 1000, tone: 1, sip: 0.3 },
  { x: 172, y: 1032, tone: 2, sip: 2.1, baby: true },
  { x: 268, y: 1006, tone: 3, sip: 3.6 },
];
/** The two who fish, from the edge of the beach in front, with their backs to us. */
const FISHERS = [{ x: 468, tone: 0, cast: -1 }, { x: 540, tone: 1, cast: 1 }] as const;
/** When the one on the left gets a bite, in seconds from the cut. */
const BITE = 3.2;

/** The sky over the bay, and the sun high in it. */
export function drawBeachSky(g: G, time: number) {
  g.fillGradientStyle(SKY, SKY, HAZE, HAZE, 1).fillRect(0, 0, W, SHORE);
  drawSun(g, { x: 486, y: 150 }, 36, time, 1);
}

/** Dark glasses over both eyes, in the scale of `drawHead`. */
export const shades = (facing: () => number) => (g: G) => {
  const f = facing();
  const lenses = [-1, 1].map((s) => eyePlace(s, f));
  for (const { x, y, wide, tall } of lenses) {
    g.fillStyle(0x14142e).fillRoundedRect(x - wide * 0.78, y - tall * 0.58, wide * 1.56, tall * 1.16, 3);
    g.fillStyle(0xffffff, 0.45).fillRect(x - wide * 0.45, y - tall * 0.36, wide * 0.5, 1.4);
  }
  const [l, r] = lenses as [(typeof lenses)[0], (typeof lenses)[0]];
  line(g, 1.6, 0x14142e, [[l.x + l.wide * 0.7, l.y - 1], [r.x - r.wide * 0.7, r.y - 1]]);
};

/** A straw hat with a wide brim, in the scale of `drawHead`. */
const straw = (g: G) => {
  g.fillStyle(0xb98a45).fillEllipse(0, -12, 62, 12).fillStyle(0xe8c070).fillEllipse(0, -13, 58, 10);
  g.fillStyle(0xd9ae5c).fillEllipse(0, -20, 26, 18).fillStyle(0xe8c070).fillEllipse(0, -21, 22, 14);
  g.fillStyle(0xd0453f).fillRect(-11, -16.5, 22, 3);
};

/** A margarita, standing on `y`: salt on the rim and a slice of lime. */
export function margarita(g: G, x: number, y: number, size: number) {
  at(g, x, y, size, 0, () => {
    g.fillStyle(0xdff4f2, 0.9).fillEllipse(0, 0, 11, 3);
    line(g, 1.6, 0xdff4f2, [[0, 0], [0, -9]], 0.95);
    poly(g, 0xdff4f2, [[-10, -19], [10, -19], [2, -9], [-2, -9]], 0.6);
    poly(g, 0xcbe86a, [[-8.4, -17.6], [8.4, -17.6], [1.8, -10], [-1.8, -10]]);
    for (let i = 0; i < 7; i++) g.fillStyle(0xffffff).fillCircle(-10 + i * 3.3, -19.2, 0.9);
    g.fillStyle(0x5aa83a).fillCircle(8.6, -19.4, 4).fillStyle(0xb8e070).fillCircle(8.6, -19.4, 3).fillStyle(0x5aa83a).fillRect(8.2, -22, 0.8, 5.2);
  });
}

/** A low chair to lie back in, as seen from the side, with its seat at `y` and its back on the left. */
function lounger(g: G, x: number, y: number) {
  for (const a of [-14, 8]) line(g, 2.4, 0x8a8fa8, [[x + a, y - 2], [x + a, y + 8]]);
  g.fillStyle(0x000000, 0.12).fillEllipse(x - 6, y + 9, 56, 8);
  // Back and seat, in stripes
  const frame: P[] = [[x - 30, y - 22], [x - 14, y], [x + 12, y]];
  line(g, 6.4, 0x2f4f8a, frame);
  line(g, 4.4, 0xffffff, frame);
  for (let i = 0; i < 6; i++) {
    const [[ax, ay], [bx, by]] = i < 3 ? [frame[0]!, frame[1]!] : [frame[1]!, frame[2]!], u = ((i % 3) + 0.5) / 3;
    g.fillStyle(0x3f9ee0).fillCircle(lerp(ax, bx, u), lerp(ay, by, u), 2.2);
  }
}

/** Lying back in the sun with a drink, which it lifts now and then. */
function sunbather(g: G, t: number, { x, y, tone, sip, baby = false }: Sunbather) {
  lounger(g, x, y);
  const size = baby ? 1.1 : 0.92, turn = -1.12;
  // Its head against the back of the chair
  const top = { x: x - 22, y: y - 13 }, long = -headOf({ x: 0, feet: 0, size, baby }).y;
  const feet = { x: top.x - long * sin(turn), y: top.y + long * cos(turn) };
  // How far it has the glass up to its mouth, every few seconds
  const lift = max(0, sin(((t + sip) / 5) * PI * 2) - 0.75) * 4;
  const glass = { x: lerp(x - 2, top.x + 14, lift), y: lerp(y - 14, top.y + 10, lift) + sin(t * 1.3 + sip) };
  // In the turned picture of the pup, where the glass is
  const [dx, dy] = [glass.x - feet.x, glass.y - feet.y];
  const to = { x: dx * cos(-turn) - dy * sin(-turn), y: dx * sin(-turn) + dy * cos(-turn) };
  const pose: Pose = { x: 0, feet: 0, size, tone, baby, t, facing: 0.2, lean: sin(t * 0.8 + sip) * 0.04, hat: shades(() => 0.2) };
  const head = headOf(pose);
  g.save().translateCanvas(feet.x, feet.y).rotateCanvas(turn);
  pup(g, { ...pose, reaches: [{ to: { x: to.x, y: to.y - 4 }, side: 1, bend: { x: (head.x + to.x) / 2 + 9, y: (head.y + to.y) / 2 + 8 } }] });
  g.restore();
  margarita(g, glass.x, glass.y, 0.8);
}

/** Two rods out over the water, one of them with a bite. */
function fishing(g: G, t: number, since: number) {
  // How hard the fish pulls, and how far it is out of the water
  const pull = since < BITE ? 0 : min(1, (since - BITE) * 3) * max(0, 1 - (since - BITE - 2.2) * 2);
  const out = min(1, max(0, (since - BITE - 0.5) / 1.1));
  FISHERS.forEach(({ x, tone, cast }, i) => {
    const feet = front(x) + 18, bite = i === 0 ? pull : 0;
    const pose: Pose = { x, feet, size: 0.95, tone, eyes: "back", t, lean: -cast * 0.04 - bite * 0.12, ...(i === 1 && { hat: straw }) };
    const head = headOf(pose);
    const hand: P = [head.x + cast * 6, head.y + 18];
    const bend = bite * 22;
    const tip: P = [hand[0] + cast * 40 - (i === 0 ? bend * 0.6 : 0), hand[1] - 62 + bend];
    // Where its line goes into the water
    const float: P = [tip[0] + cast * 26, front(x) - 44 - i * 14 + sin(t * 2 + i) * 1.5 + bite * 6];
    pup(g, { ...pose, hold: hand });
    line(g, 2.6, 0x6d4630, [hand, [lerp(hand[0], tip[0], 0.5) + cast * bend * 0.1, lerp(hand[1], tip[1], 0.5)], tip]);
    if (i === 0 && out > 0) {
      // Up out of the water on the end of the line, wriggling
      const fish: P = [lerp(float[0], tip[0], out * 0.7), lerp(float[1], tip[1] + 22, out) - sin(out * PI) * 20];
      line(g, 0.9, 0xffffff, [tip, fish], 0.85);
      at(g, fish[0], fish[1], 0.5, PI / 2 + sin(t * 18) * 0.5, () => {
        blob(g, 0xc0d4e0, [[-14, 0], [-4, -6], [8, -4], [14, 0], [8, 4], [-4, 6]]);
        poly(g, 0x8faac0, [[12, 0], [22, -7], [20, 0], [22, 7]]);
        g.fillStyle(0x14142e).fillCircle(-8, -1, 1.6);
      });
      if (out < 0.25) for (let n = 0; n < 5; n++) g.fillStyle(0xffffff, 0.8 * (1 - out * 4)).fillCircle(float[0] + (rand(n) - 0.5) * 20, float[1] - rand(n * 3) * 12 * (out * 4 + 0.3), 2.2);
    } else {
      line(g, 0.9, 0xffffff, [tip, float], 0.75);
      g.fillStyle(0xffffff).fillCircle(float[0], float[1], 2.6).fillStyle(0xe04a3c).fillCircle(float[0], float[1] + 1, 2.4);
      g.fillStyle(0xffffff, 0.5).fillEllipse(float[0], float[1] + 3, 12, 2.4);
    }
  });
  // A bucket between them, with a tail in it
  const [bx, by] = [504, front(504) + 30];
  g.fillStyle(0x000000, 0.12).fillEllipse(bx, by + 2, 30, 6);
  poly(g, 0x3f7fd0, [[bx - 12, by - 20], [bx + 12, by - 20], [bx + 9, by], [bx - 9, by]]);
  g.fillStyle(0x2a5796).fillEllipse(bx, by - 20, 24, 6);
  poly(g, 0x9fb8c8, [[bx - 2, by - 22], [bx - 9, by - 31], [bx + 1, by - 28]]);
}

/** Everything that moves over the water and on the near beach. `since` is how long it is since the cut, in seconds. */
export function drawBeachLife(g: G, t: number, since: number) {
  // The bay, with the beach in front of it
  g.fillGradientStyle(SEA_FAR, SEA_FAR, SEA_NEAR, SEA_NEAR, 1).fillRect(0, SHORE + 2, W, 380);
  for (let i = 0; i < 22; i++) {
    const y = SHORE + 14 + rand(i * 3) * 300, x = ((rand(i) * W + t * (6 + rand(i * 5) * 8)) % (W + 40)) - 20;
    g.fillStyle(0xffffff, 0.35 + 0.25 * sin(t * 2 + i)).fillRect(x, y, 8 + rand(i * 7) * 16, 1.4);
  }
  waves(g, t, SHORE + 1, 0x9fe6e0, 2, SHORE + 8);
  farKites(g, t, SHORE + 30, 330, 590, 5);
  ventanaLives(g, t, SHORE, RIDERS, false);
  const edge = (d: number): P[] => Array.from({ length: 31 }, (_, i): P => { const x = (i / 30) * (W + 40) - 20; return [x, front(x) + d + sin(x / 23 + t * 1.4) * 1.6]; });
  poly(g, 0xffffff, [...edge(-3), [W + 20, 1120], [-20, 1120]], 0.7);
  poly(g, WET, [...edge(0), [W + 20, 1120], [-20, 1120]]);
  poly(g, SAND, [...edge(12), [W + 20, 1120], [-20, 1120]]);
  poly(g, mix(SAND, 0xffffff, 0.3), [...edge(40), [W + 20, 1120], [-20, 1120]], 0.5);
  for (let i = 0; i < 18; i++) g.fillStyle(0xd9b27e, 0.7).fillEllipse(rand(i * 2) * W, front(rand(i * 2) * W) + 30 + rand(i * 9) * 180, 8, 2.4);
  fishing(g, t, since);
  for (const one of LOUNGERS) sunbather(g, t, one);
}
