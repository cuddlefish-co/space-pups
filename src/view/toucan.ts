import { type G, type P, at, blob, clamp, ease, lerp, line, seg } from "./sea.ts";

// A toucan, from the front on its branch and from behind when it flies off. Its feet, or its middle in the air, are at 0,0.

const { sin, cos, PI, abs, hypot, max } = Math;
const INK = { rim: 0x14162a, body: 0x2d3049, wing: 0x424765, bib: 0xfff1c4, ring: 0x62c3ea, bill: 0xff9d2f, low: 0xf0742b, tip: 0x2d2636, red: 0xe2445c, feet: 0x7f93c4 };
/** How thick the line around it is. */
const RIM = 5;

/** A smooth shape with a line around it. */
function part(g: G, color: number, pts: readonly P[]) {
  const [mx, my] = [0, 1].map((k) => pts.reduce((sum, p) => sum + p[k]!, 0) / pts.length) as [number, number];
  blob(g, INK.rim, pts.map(([x, y]): P => { const d = hypot(x - mx, y - my) || 1; return [x + ((x - mx) / d) * RIM, y + ((y - my) / d) * RIM]; }));
  blob(g, color, pts);
}
const mirrored = (pts: readonly P[], s: number): P[] => pts.map(([x, y]) => [x * s, y]);

/** Its bill, out of the head at 0,0. `way` is -1 to the left, 1 to the right, and shorter the more it points at us or away. */
function bill(g: G, way: number, open: number) {
  g.save().scaleCanvas(way < 0 ? min1(way) : max1(way), 1);
  at(g, 30, 10, 1, open * 0.24, () => part(g, INK.low, [[0, -6], [70, -2], [122, 12], [86, 20], [0, 20]]));
  at(g, 30, 0, 1, -open * 0.12, () => {
    part(g, INK.bill, [[0, -32], [62, -48], [124, -34], [160, 8], [152, 30], [128, 12], [66, 8], [0, 10]]);
    blob(g, INK.tip, [[128, -31], [148, -16], [161, 8], [152, 30], [134, 12], [124, -8]]);
    g.fillStyle(0xffffff, 0.35).fillEllipse(62, -32, 70, 10);
  });
  g.restore();
}
const max1 = (way: number) => max(0.3, way), min1 = (way: number) => -max(0.3, -way);

/** Looking from side to side as birds do: still, and then all at once somewhere else. */
const snaps = (t: number, moves: ReadonlyArray<readonly [at: number, to: number]>) => moves.reduce((now, [when, to]) => lerp(now, to, ease(seg(t, when, when + 0.14))), moves[0]![1]);

/** On its branch, turned towards us. `branch` draws what it sits on, which its tail hangs behind. */
export function drawToucan(g: G, t: number, branch: () => void) {
  part(g, INK.body, [[10, -40], [58, -40], [84, 120], [66, 142], [40, 132]]);
  branch();
  const breath = sin(t * 2.2) * 2;
  part(g, INK.body, [[-14, -262], [46, -236], [84, -140], [66, -36], [18, 2], [-40, -6], [-76, -80], [-72, -190]]);
  blob(g, INK.red, [[-46, -40], [0, -34], [14, -10], [-14, 2], [-42, -8]]);
  blob(g, INK.bib, [[-56, -236], [0, -236], [22, -186], [4, -128], [-34, -112], [-66, -136], [-72, -190]]);
  part(g, INK.wing, [[34, -206], [78, -150], [84, -66], [62, 18], [36, -30], [18, -120]]);
  for (const x of [-28, 14]) g.fillStyle(INK.rim).fillEllipse(x, 6, 38 + RIM, 22 + RIM).fillStyle(INK.feet).fillEllipse(x, 6, 38, 22);
  const way = snaps(t, [[0, -1], [0.9, 0.42], [3.5, -1]]), tilt = snaps(t, [[0, 0], [1.7, 0.2], [2.4, -0.08], [3.5, 0]]);
  const open = sin(seg(t, 2.6, 2.82) * PI) + sin(seg(t, 2.88, 3.12) * PI);
  at(g, -8, -262 + breath, 1, tilt, () => {
    g.fillStyle(INK.rim).fillEllipse(0, 0, 128 + RIM * 2, 122 + RIM * 2).fillStyle(INK.body).fillEllipse(0, 0, 128, 122);
    g.fillStyle(INK.bib).fillEllipse(way * 14, 34, 96, 52);
    // One eye from the side, and both when it looks at us
    const wide = 34 * (1 - abs(way));
    const shut = sin(seg(t % 2.1, 1.3, 1.46) * PI);
    for (const s of wide > 2 ? [-1, 1] : [1]) {
      const x = -way * 4 + s * wide * 1.35;
      g.fillStyle(INK.ring).fillCircle(x, -12, 20).fillStyle(0x0d0e18).fillEllipse(x, -12, 23, 23 * (1 - 0.92 * shut)).fillStyle(0xffffff, 1 - shut).fillCircle(x - 4, -16, 4.4);
    }
    bill(g, way, open);
  });
}

/** From behind, still on its branch. `crouch` is how far it is down to jump, from 0 to 1. */
export function drawToucanBack(g: G, t: number, crouch: number) {
  at(g, 0, 10 * crouch, 1, 0, () => {
    g.scaleCanvas(1 + 0.06 * crouch, 1 - 0.12 * crouch);
    const way = snaps(t, [[0, -1], [1.7, 0.8], [3.1, -0.7], [4.9, 0.9], [6.3, -0.8]]);
    at(g, 0, -232 + sin(t * 2.2) * 2, 1, 0, () => {
      bill(g, way, sin(seg(t, 3.7, 3.95) * PI));
      g.fillStyle(INK.rim).fillEllipse(0, 0, 124 + RIM * 2, 118 + RIM * 2).fillStyle(INK.body).fillEllipse(0, 0, 124, 118).fillStyle(INK.wing).fillEllipse(-14, -34, 46, 14);
    });
    for (const x of [-26, 26]) g.fillStyle(INK.feet).fillEllipse(x, 4, 34, 20);
    part(g, INK.body, [[-24, -40], [24, -40], [30, 118], [0, 132], [-30, 118]]);
    part(g, INK.body, [[0, -216], [56, -190], [74, -110], [48, -28], [0, -8], [-48, -28], [-74, -110], [-56, -190]]);
    g.fillStyle(INK.bib).fillEllipse(0, -26, 54, 30).fillStyle(INK.red).fillEllipse(0, -8, 40, 14);
    for (const s of [-1, 1]) part(g, INK.wing, mirrored([[20, -196], [66, -176], [80, -100], [44, -26], [18, -60], [8, -130]], s));
  });
}

/** In the air, from behind. `up` is where its wings are: 1 all the way up, -1 all the way down. */
export function drawToucanFlight(g: G, up: number, way: number) {
  at(g, 0, -62, 1, 0, () => bill(g, way, 0));
  for (const s of [-1, 1]) {
    const tip = -up * 150;
    part(g, INK.wing, mirrored([[14, -30], [84, -34 + tip * 0.42], [164, -16 + tip * 0.9], [214, 6 + tip], [186, 34 + tip * 0.86], [104, 44 + tip * 0.4], [20, 36]], s));
    for (const k of [0.5, 0.72]) line(g, 4, INK.rim, [[s * 200 * k, 26 + tip * k * 0.8], [s * 200 * (k + 0.05), 4 + tip * k * 0.84]], 0.6);
  }
  part(g, INK.body, [[-18, 40], [18, 40], [34, 128], [0, 138], [-34, 128]]);
  g.fillStyle(INK.rim).fillEllipse(0, 8, 92 + RIM * 2, 128 + RIM * 2).fillStyle(INK.body).fillEllipse(0, 8, 92, 128);
  g.fillStyle(INK.bib).fillEllipse(0, 58, 46, 26).fillStyle(INK.red).fillEllipse(0, 72, 34, 12);
  g.fillStyle(INK.rim).fillEllipse(0, -62, 84 + RIM * 2, 78 + RIM * 2).fillStyle(INK.body).fillEllipse(0, -62, 84, 78);
}

/** The way it flies: a few beats, and then a glide. */
export const wingsAt = (s: number) => cos(s * 17) * clamp(0.25 + 0.95 * cos(s * 2.1) ** 2);
