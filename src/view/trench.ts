import { SIGHTINGS } from "../core/dive.ts";
import { WORLD } from "../core/rules.ts";
import { type Face, type Pose, beam, eyeshine, headOf, headlamp, pup, saucer } from "./diver.ts";
import { type G, type P, at, clamp, ease, glow, lerp, line, mud, poly, puffs, rand, seg, starlight, stream } from "./sea.ts";
import { ANIMALS, amphipod } from "./seaLife.ts";
import { closeUp } from "./quick.ts";
import { mix } from "./tentacle.ts";

// The fall down the trench and everything at the bottom of it, in one view without a cut. All times are in seconds since it went over the edge.

const { WIDTH: W, HEIGHT: H } = WORLD;
const { sin, cos, PI, max, min, exp, floor } = Math;

/** When it hits a wall, and which one: -1 is the left. */
export const BANGS = [{ at: 1.9, side: 1 }, { at: 3.7, side: -1 }, { at: 5.4, side: 1 }, { at: 7.2, side: -1 }] as const;
export const DROP = {
  /** They see the bottom coming. */
  brace: 8.5, hit: 10.5, stuck: 11.1,
  /** It pulls at the rock by itself, and gives up. */
  try: 11.9, tired: 13.2,
  /** Out they come, this far apart. */
  out: 13.6, apart: 0.55,
  heaves: [17.2, 18.1, 19], free: 19.3,
  /** Its light has gone. */
  dark: 24.6,
  /** One of them switches on a headlamp, looks at the others, and then turns it up to where they have to go. */
  lamp: 29.4, lookUp: 31.2, end: 33.4,
} as const;

const SPEED = 190, SLOW = 8.4;
/** How far the canyon has gone by. It stops when the bottom is in view. */
function fallen(t: number) {
  const d = clamp((t - SLOW) / 1.6) * 1.6;
  return SPEED * (min(t, SLOW) + d - (d * d) / 3.2);
}
const BOTTOM = 880, DEEPEST = fallen(20);
/** Where the saucer is on the screen while the canyon goes by. */
const RIDE = 470;

/** How far a wall comes in, `down` the canyon. There is a ledge wherever the saucer hits. */
function inset(side: number, down: number) {
  let w = 74 + (rand(floor(down / 46) + (side > 0 ? 90 : 0)) - 0.5) * 34 + sin(down / 130 + side) * 14;
  for (const bang of BANGS) if (bang.side === side) w += 62 * exp(-(((down - RIDE - fallen(bang.at)) / 62) ** 2));
  return w;
}
const HALF = 92;
const touching = ({ at: when, side }: (typeof BANGS)[number]) => {
  const w = inset(side, RIDE + fallen(when)) + HALF * 1.1 - 6;
  return side < 0 ? w : W - w;
};
/** From wall to wall, and then to the middle for the landing. */
const PATH: ReadonlyArray<P> = [[0, 270], ...BANGS.map((b): P => [b.at, touching(b)]), [9.4, 300], [DROP.hit, 300]];

/** Under the rock, and where the pups stand to pull it out. */
const STUCK = { x: 392, y: 838, size: 1.45 };
const PULLERS = [214, 174, 134, 94, 58] as const;
const TINY = PULLERS.length - 1;

function rideAt(t: number) {
  const { hit, stuck, free, heaves } = DROP;
  const size = lerp(1.1, STUCK.size, ease(seg(t, 8, hit)));
  let x: number, y: number, turn: number;
  if (t < hit) {
    let i = 1;
    while (i < PATH.length - 1 && t > PATH[i]![0]) i++;
    const [a, b] = [PATH[i - 1]!, PATH[i]!];
    x = lerp(a[1], b[1], i > BANGS.length ? ease(seg(t, a[0], b[0])) : seg(t, a[0], b[0]));
    y = lerp(-150, RIDE, 1 - (1 - min(1, t / 1.6)) ** 2) + (STUCK.y - RIDE) * seg(t, SLOW, hit) ** 1.7;
    turn = lerp(-0.8, 0, ease(t / 2.2)) * cos(t * 2.3) + sin(t * 1.3) * 0.05 * (1 - seg(t, 9, hit));
    for (const b of BANGS) if (t > b.at) turn -= b.side * 0.62 * sin(min(PI * 4, (t - b.at) * 5.5)) * exp(-1.9 * (t - b.at));
  } else {
    // It bounces once and slides under the rock
    const k = seg(t, hit, stuck);
    x = lerp(300, STUCK.x, 1 - (1 - k) ** 2);
    y = STUCK.y - sin(k * PI) * 26;
    turn = 0.09 - sin(k * PI) * 0.2;
    if (t > DROP.try && t < DROP.tired) {
      const pull = sin(seg(t, DROP.try, DROP.tired) * PI);
      x += sin(t * 61) * 2.4 * pull - 7 * pull;
      turn += 0.05 * pull + sin(t * 47) * 0.008 * pull;
    }
    // The fewer there are on board, the more it wants to go up
    turn += 0.02 * outBy(t);
    for (const h of heaves) x -= 7 * ease(seg(t, h, h + 0.3));
    if (t > free) {
      const s = t - free;
      x = lerp(x, 318, ease(s / 0.6)) + sin(s * 1.1) * 14 * seg(s, 0.5, 2);
      turn = lerp(turn, 0, ease(s / 0.7)) + sin(s * 2) * 0.09 * seg(s, 0.2, 1);
      y -= 1130 * seg(s, 0.1, 5.1) ** 1.55;
    }
  }
  return { x, y, turn, size: size * (t > free ? lerp(1, 0.5, seg(t, free, DROP.dark)) : 1) };
}
/** How many have got out by then. */
const outBy = (t: number) => max(0, min(5, floor((t - DROP.out) / DROP.apart) + 1));

function rock(g: G, y: number, t: number) {
  // It sits on the rim of the saucer until that is gone
  const dropped = seg(t, DROP.free + 0.05, DROP.free + 0.3) ** 2, bump = sin(seg(t, DROP.stuck - 0.12, DROP.stuck + 0.25) * PI) * 6;
  at(g, 534, y - bump + dropped * 24, 1, -0.05 + dropped * 0.05, () => {
    poly(g, 0x565c88, [[-92, -62], [-80, -118], [-38, -166], [34, -186], [130, -170], [130, 22], [20, 22], [4, -14], [-34, -44]]);
    poly(g, 0x343a60, [[-90, -58], [-74, -110], [-34, -156], [36, -176], [130, -160], [130, 22], [20, 22], [4, -14], [-34, -44]]);
    poly(g, 0x282d4e, [[-34, -44], [10, -70], [48, -150], [130, -128], [130, 22], [20, 22], [4, -14]]);
    line(g, 2, 0x1d2140, [[-40, -138], [-24, -104], [-42, -78]]);
    line(g, 2, 0x1d2140, [[60, -120], [52, -84], [74, -50]]);
  });
}

const looks = (t: number): Face[] => {
  if (t < 1.3) return ["gasp", "gasp", "gasp"];
  if (BANGS.some((b) => t > b.at - 0.05 && t < b.at + 0.5)) return ["teeth", "gasp", "teeth"];
  if (t < 7.8) return ["drip", "open", "open"];
  if (t < DROP.brace) return ["gasp", "drip", "gasp"];
  if (t < DROP.stuck + 0.5) return ["brace", "brace", "brace"];
  if (t < DROP.try) return ["open", "drip", "open"];
  return t < DROP.tired ? ["teeth", "teeth", "teeth"] : ["drip", "open", "drip"];
};

/** Nothing but eyes in the dark for a while, and then a headlamp. */
function night(g: G, t: number) {
  const { dark, lamp, lookUp, end } = DROP, bed = BOTTOM, zoom = 2.05;
  const wide = W + 40;
  g.fillStyle(0x000000).fillRect(-20, -20, wide, H + 40);
  closeUp(zoom);
  g.save().translateCanvas(W / 2, H / 2).scaleCanvas(zoom, zoom).translateCanvas(-152, -(H + 10 - H / 2 / zoom));
  // It flickers once before it stays on
  const on = t > lamp && (t < lamp + 0.09 || t > lamp + 0.45);
  const up = ease(seg(t, lookUp, lookUp + 0.9));
  const crew = PULLERS.map((x, i): Pose => {
    const first = i === 0, late = i * 0.07;
    // They look about, each in its own time, until there is something to see
    const facing = t < lamp ? sin(t * 1.1 + i * 2.3) * 0.8 : first ? lerp(-1, 1, up) : 1;
    const dazzled = t > lamp && t < lamp + 1 + late * 2;
    const tip = first ? 0.05 - 0.3 * up : -0.34 * ease(seg(t, lookUp + 0.35 + late, lookUp + 1.1 + late));
    return { x, feet: bed + 48 + (i % 2) * 7, size: 1.12, helmet: true, baby: i === TINY, tone: i, t: t + i, eyes: !first && dazzled ? "brace" : "open", facing, tip, walk: t * 2.5 + i };
  });
  if (on) {
    const [first, ...others] = crew as [Pose, ...Pose[]];
    mud(g, bed, 0x33334c, 0x1a1b2e, 7, 2);
    mud(g, bed + 24, 0x3f3f5e, 0x20213a, 5, 5);
    // What it doesn't shine on is hardly there
    for (const pose of others) pup(g, pose);
    g.fillStyle(0x000000, 0.12 + 0.4 * up).fillRect(-20, -20, wide, H + 40);
    pup(g, first);
    const { x, y, k } = headOf(first), from = headlamp(g, first), a = lerp(PI - 0.1, PI * 1.5 + 0.42, up);
    glow(g, x, y, 60 * k, 0xffe9a8, 0.16);
    for (let i = 0; i < 5; i++) {
      const w = 0.4 - i * 0.065;
      poly(g, 0xfff3c0, [[from.x, from.y], [from.x + cos(a - w) * 620, from.y + sin(a - w) * 620], [from.x + cos(a + w) * 620, from.y + sin(a + w) * 620]], 0.05);
    }
    // Specks sink through the light
    for (let i = 0; i < 90; i++) {
      const sx = rand(i * 3) * 320 - 5 + sin(t * 0.6 + i) * 4, sy = 570 + ((rand(i * 7) * 420 + t * (5 + rand(i) * 6)) % 420);
      const off = Math.atan2(sin(Math.atan2(sy - from.y, sx - from.x) - a), cos(Math.atan2(sy - from.y, sx - from.x) - a));
      const lit = clamp((0.4 - Math.abs(off)) / 0.2);
      if (lit) g.fillStyle(0xfff6d8, 0.6 * lit).fillCircle(sx, sy, 0.5 + rand(i * 5) * 0.8);
    }
    glow(g, from.x, from.y, 15, 0xfff3c0, 0.9);
    g.fillStyle(0xffffff).fillCircle(from.x, from.y, 3);
  } else crew.forEach((pose, i) => {
    // One pair after another, and now and then a blink
    const open = ease(seg(t, dark + 0.8 + [0.9, 0, 1.6, 2.1, 0.4][i]!, dark + 1 + [0.9, 0, 1.6, 2.1, 0.4][i]!));
    const blink = (t + i * 0.83) % (2.1 + i * 0.27);
    eyeshine(g, pose, open * (blink < 0.16 ? Math.abs(blink - 0.08) / 0.08 : 1));
  });
  g.restore();
  closeUp(1);
  const out = seg(t, end - 0.45, end - 0.05);
  if (out) g.fillStyle(0x000000, out).fillRect(-20, -20, wide, H + 40);
}

export function trench(g: G, t: number) {
  const { brace, hit, stuck, free, dark } = DROP;
  if (t > dark) return night(g, t);
  const by = fallen(t), bed = BOTTOM + DEEPEST - by;
  const { x, y, turn, size } = rideAt(t);
  // Nearer for the landing, so that everyone can be seen holding on
  const near = ease(seg(t, brace - 0.4, brace + 0.6)) * (1 - ease(seg(t, stuck, stuck + 0.8)));
  // And again while they work at getting it out
  const work = ease(seg(t, stuck + 0.2, DROP.try + 0.8)) * (1 - ease(seg(t, free + 0.4, free + 2.2)));
  const zoom = 1 + near * 0.75 + work * 0.16;
  const middle = { x: lerp(W / 2, x, near), y: min(lerp(lerp(H / 2, y - 10, near), 760, work), H + 10 - H / 2 / zoom) };
  g.save().translateCanvas(W / 2, H / 2).scaleCanvas(zoom, zoom).translateCanvas(-middle.x, -middle.y);

  // As black as space, with points of light that could be stars
  for (let i = 0; i < 50; i++) g.fillStyle(mix(0x060a22, 0x04050f, i / 49)).fillRect(-20, i * 22, W + 40, 23);
  starlight(g, t, by);
  for (const [color, extra] of [[0x0c1430, 0], [0x080e22, -34]] as const) for (const side of [-1, 1]) {
    const edge = Array.from({ length: 52 }, (_, i): P => { const top = -46 - (by % 23) + i * 23, w = inset(side, top + by) + extra + (extra ? sin((top + by) / 60) * 10 : 0); return [side < 0 ? w : W - w, top]; });
    const out = side < 0 ? -40 : W + 40;
    poly(g, color, [...edge, [out, H + 60], [out, -60]]);
  }

  // The animals are lights at first, until the saucer gets near them. Whoever is still in view when it lands stays there
  for (const { what, depth, x: sx, y: sy, size: big, turn: tilt = 0, flip } of SIGHTINGS.trench ?? []) {
    const met = ((depth - 4900) / 2500) * 10;
    const here = { x: sx + sin(t * 0.5 + depth) * 14, y: sy - (by - fallen(met)) + sin(t * 0.9 + depth) * 5 };
    if (here.y < -150 || here.y > H + 80) continue;
    const lit = ease(seg(here.y, 1010, 850));
    if (lit < 1) { glow(g, here.x, here.y, 34 * (1 - lit), 0x9fe6ff, 0.75); g.fillStyle(0xffffff, 1 - lit).fillCircle(here.x, here.y, 3.4); }
    if (lit > 0.03) at(g, here.x, here.y, big * lit, tilt, () => ANIMALS[what](g, t + depth), flip);
  }

  // What the saucer knocks off the walls
  for (const [i, { at: when, side }] of BANGS.entries()) {
    const s = t - when;
    if (s < 0 || s > 2.6) continue;
    const from = side < 0 ? inset(side, RIDE + fallen(when)) : W - inset(side, RIDE + fallen(when));
    const up = by - fallen(when);
    puffs(g, s / 1.1, from - side * 10, RIDE - up, 12, 60, 0x4a5078);
    for (let k = 0; k < 9; k++) {
      const n = i * 20 + k, r = 3 + rand(n) * 8;
      at(g, from - side * (s * (20 + rand(n + 5) * 70)), RIDE + (rand(n + 9) - 0.5) * 50 - up + s * (60 + rand(n + 3) * 150), 1, s * (rand(n) - 0.5) * 6, () => poly(g, 0x3a4068, [[-r, -r * 0.6], [r * 0.4, -r], [r, 0], [r * 0.3, r * 0.8], [-r * 0.8, r * 0.6]]));
    }
  }

  const n = outBy(t), light = t > free ? 1 - ease(seg(t, free + 1.6, dark - 0.3)) : 1;
  if (bed < H + 40) mud(g, bed, 0x4a4a68, 0x2a2b45, 7, 2);
  const reach = t < hit ? max(20, min(640, (bed - y) / size + 6)) : (bed - y) / size + 6;
  const beamOn = () => at(g, x, y, size, t > free ? turn * 0.6 : turn * 0.7, () => beam(g, reach, t > free ? 150 / size : lerp(96, 230, reach / 640), 0.17 * seg(t, 1.2, 2) * light));
  if (t > 1.2 && t < hit) beamOn();
  if (t < hit) stream(g, t, x, y - 30, 5, 230, 90, 5);
  if (t < free) saucerAt();
  if (bed < H + 40) {
    rock(g, bed - 2, t);
    mud(g, bed + 24, 0x55557a, 0x30314e, 5, 5);
    puffs(g, seg(t, hit, hit + 1.5), 310, bed + 6, 36, 250, 0x7d7ca0);
    puffs(g, seg(t, stuck - 0.05, stuck + 1), 480, bed, 12, 70, 0x5a5f88);
    puffs(g, seg(t, free + 0.25, free + 1.4), 520, bed + 6, 22, 110, 0x7d7ca0);
    // Busy the whole time, whatever happens around them
    for (let i = 0; i < 9; i++) {
      const go = i % 2 ? -1 : 1, ax = ((((40 + i * 71 + go * t * (5 + rand(i) * 5)) % 660) + 660) % 660) - 30, ay = bed + 98 + rand(i) * 86;
      at(g, ax, ay, 1.25, 0, () => amphipod(g, t + i), go < 0);
    }
  }
  pups();
  // The dark closes in as the only light there is goes up
  if (light < 1) g.fillStyle(0x000000, (1 - light) ** 1.3).fillRect(-20, -20, W + 40, H + 40);
  if (t >= free) {
    beamOn();
    saucerAt();
  }

  function saucerAt() {
    const aboard = looks(t);
    const duck = ease(seg(t, brace, brace + 0.35)) * (1 - ease(seg(t, stuck + 0.3, stuck + 0.9)));
    // The first two come up from below deck, and the last three are the ones at the window
    const faces = [n < 5 ? aboard[0]! : null, n < 4 ? aboard[1]! : null, n < 3 ? aboard[2]! : null];
    at(g, x, y, size, turn, () => saucer(g, t, { faces, look: t > stuck + 0.5 && t < DROP.out ? (sin(t * 3) > 0 ? 1 : -1) : 0, hatch: ease(seg(t, DROP.out - 0.35, DROP.out - 0.1)), duck }));
    if (t > DROP.try && t < DROP.tired) stream(g, t, x - 60, y + 20, 6, 90, 120, 5);
    if (t > free) stream(g, t, x, y - 30 * size, 10, 120 * size, 90 * size, 5);
  }

  /** They climb out, pull all together, fall over backwards, and can only look on. */
  function pups() {
    if (t < DROP.out) return;
    const rim: P = [x - HALF * size * cos(turn) + 5, y - HALF * size * sin(turn) + 3];
    const crew = PULLERS.map((home, i) => {
      const s = t - DROP.out - i * DROP.apart;
      if (s < 0) return null;
      const door = { x: STUCK.x - 58, y: STUCK.y + 26 };
      const hop = clamp(s / 0.42), walk = ease(clamp((s - 0.42) / (i === TINY ? 0.8 : 0.95)));
      const row = bed + 48 + (i % 2) * 7;
      let px = hop < 1 ? lerp(door.x, 288, hop) : lerp(288, home, walk);
      let feet = hop < 1 ? lerp(door.y, row, hop * hop) - sin(hop * PI) * 34 : row;
      let lean = 0, eyes: Face = "open", tip = 0;
      const pulling = t > DROP.heaves[0] - 0.35 && t < free;
      if (pulling) {
        const h = DROP.heaves.reduce((sum, w) => sum + sin(seg(t, w, w + 0.75) * PI), 0);
        lean = -0.35 - 0.55 * h;
        px -= 8 * h;
        eyes = h > 0.2 ? "teeth" : "drip";
      }
      const s2 = t - free;
      if (s2 > 0) {
        // Over backwards, and up again
        const over = sin(clamp(s2 / 0.95) * PI);
        lean = -0.9 * over;
        px -= 12 * over;
        feet -= sin(clamp(s2 / 0.4) * PI) * 16;
        eyes = s2 < 1.1 ? "gasp" : (["gasp", "drip", "gasp", "teeth", "drip"] as const)[i]!;
        tip = -0.42 * ease(seg(s2, 0.9, 1.7 + i * 0.12));
      }
      const pose: Pose = { x: px, feet, size: 1.12, helmet: true, baby: i === TINY, tone: i, t: t + i, eyes, lean, tip, facing: walk < 1 && hop >= 1 ? -1 : 1, hang: hop < 1 || (s2 > 0 && s2 < 0.6), walk: (hop >= 1 && walk < 1 ? t * 13 : t * 2.5) + i };
      if (s2 > 2 && i === 0) Object.assign(pose, { arms: "hail", side: 1 });
      return pose;
    });
    crew.forEach((one, i) => {
      if (!one) return;
      const pulling = t > DROP.heaves[0] - 0.35 && t < free;
      const next = crew[i - 1];
      const hold: P | undefined = !pulling ? undefined : i === 0 ? rim : next ? [next.x + (next.lean ?? 0) * 14 - 5, next.feet - 24] : undefined;
      pup(g, { ...one, hold });
    });
  }
  g.restore();
}
