/**
 * The instruments. A track is given somewhere to play and a start time, and returns a function
 * that schedules everything up to a given time.
 */
export type Track = (out: Out, start: number) => (until: number) => void;

export interface Out {
  ctx: BaseAudioContext;
  /** Straight to the speakers. */
  dry: AudioNode;
  /** Through a long echo, for a sense of size. */
  wet: AudioNode;
  /** Called when the track is switched off. */
  onStop: Array<(fade: number) => void>;
}

export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export interface Note {
  type: OscillatorType;
  midi: number;
  at: number;
  length: number;
  volume: number;
  attack: number;
  release: number;
  /** Softens everything above this frequency. */
  cutoff?: number;
  vibrato?: number;
  /** Slide in from this note. */
  from?: number;
  /** How long the slide takes. */
  slide?: number;
}

export function play({ ctx }: Out, to: AudioNode[], n: Note) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const end = n.at + n.length + n.release;
  osc.type = n.type;
  osc.frequency.setValueAtTime(hz(n.from ?? n.midi), n.at);
  if (n.from !== undefined) osc.frequency.exponentialRampToValueAtTime(hz(n.midi), n.at + (n.slide ?? 0.09));
  gain.gain.setValueAtTime(0, n.at);
  gain.gain.linearRampToValueAtTime(n.volume, n.at + n.attack);
  gain.gain.setValueAtTime(n.volume, n.at + Math.max(n.attack, n.length));
  gain.gain.linearRampToValueAtTime(0, Math.max(end, n.at + n.attack + n.release));
  if (n.vibrato) {
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = 5.4;
    depth.gain.setValueAtTime(0, n.at);
    depth.gain.linearRampToValueAtTime(n.vibrato, n.at + 0.35);
    lfo.connect(depth).connect(osc.detune);
    lfo.start(n.at);
    lfo.stop(end + 0.1);
  }
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = n.cutoff ?? 6000;
  osc.connect(filter).connect(gain);
  for (const node of to) gain.connect(node);
  osc.start(n.at);
  osc.stop(Math.max(end, n.at + n.attack + n.release) + 0.05);
}

/** A burst of noise for drums. */
export function hit({ ctx }: Out, to: AudioNode[], at: number, length: number, volume: number, tone: number) {
  const source = ctx.createBufferSource();
  const buffer = ctx.createBuffer(1, Math.ceil(length * ctx.sampleRate), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2.5;
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = tone;
  filter.Q.value = 0.6;
  const gain = ctx.createGain();
  gain.gain.value = volume;
  source.connect(filter).connect(gain);
  for (const node of to) gain.connect(node);
  source.start(at);
}
