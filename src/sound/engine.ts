import type { EventType, Lead } from '../engine/types';
import { loudness, type Cue } from './cues';
import { LOOP_RATE } from './drawn';
import type { LoopId, SoundId } from './loops';
import { SOUNDS, type Heard } from './spatial';
import { statueLine, takesOf, type Statue } from './statues';

/*
 * All sound is synthesized here with Web Audio: there are no audio files.
 * Works on any BaseAudioContext, so it can also be rendered offline to check
 * levels.
 */

export interface Engine {
  /** `city` and `rain` are the background (0–1); `sites` is each kind of site as heard from here, with its pace (0–1), and `herd` the cows. */
  ambience: (a: { city: number; rain: number; herd: Heard; sites: Record<SoundId, Heard & { pace: number }> }) => void;
  play: (cue: Cue) => void;
  /** One of the bronze animals speaks, in place of anything it was still saying. */
  say: (statue: Statue, lead: Lead) => void;
  /** Fades out what a statue is saying. */
  hush: () => void;
  /** Fades everything in or out. */
  fade: (on: boolean) => void;
}

/** Overall loudness, and how long a fade takes to settle (seconds). */
const MASTER = 1;
/** Loudness of a frantic site right in front of you, and of the cows there. */
const SITE = 0.8;
const HERD = 0.6;
const STATUE = 0.8;
export const FADE = 0.08;

/** `loops` may still be on their way: each kind of site joins in when its loop is there. */
export function createEngine(ctx: BaseAudioContext, loops: Map<LoopId, Promise<Float32Array>>): Engine {
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -12;
  limiter.ratio.value = 12;
  limiter.connect(ctx.destination);
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(limiter);

  const buffer = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  /** Endless filtered noise. */
  const bed = (filters: [BiquadFilterType, number][]) => {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    let node: AudioNode = source;
    const made = filters.map(([type, freq]) => {
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = 0.5;
      node.connect(f);
      node = f;
      return f;
    });
    const gain = ctx.createGain();
    gain.gain.value = 0;
    node.connect(gain).connect(master);
    source.start();
    return { gain, filters: made };
  };
  const city = bed([['lowpass', 250], ['lowpass', 400]]);
  const rain = bed([['highpass', 1500], ['lowpass', 6500]]);

  /** A loop, playing silently until its gain is raised. */
  const player = (id: LoopId) => {
    const source = ctx.createBufferSource();
    source.loop = true;
    const arrive = ctx.createGain();
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const pan = ctx.createStereoPanner();
    source.connect(arrive).connect(gain).connect(pan).connect(master);
    void loops.get(id)?.then((drawn) => {
      const loop = ctx.createBuffer(1, drawn.length, LOOP_RATE);
      loop.getChannelData(0).set(drawn);
      source.buffer = loop;
      // it may come in while the sound is already on, so not all at once
      arrive.gain.setValueAtTime(0, ctx.currentTime);
      arrive.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.2);
      source.start();
    });
    return { source, gain, pan };
  };
  const sites = Object.fromEntries(SOUNDS.map((id) => [id, player(id)])) as Record<SoundId, ReturnType<typeof player>>;
  const herd = player('herd');

  /** Where the notes of the cue being played come out. */
  let out: AudioNode = master;
  /** One struck note that rings and dies away. */
  const note = (at: number, freq: number, length: number, level: number, type: OscillatorType = 'sine', slideTo = freq) => {
    const t = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo !== freq) osc.frequency.exponentialRampToValueAtTime(slideTo, t + length);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(g).connect(out);
    osc.start(t);
    osc.stop(t + length + 0.02);
  };

  /** One short sound per event. Bright and rising for good news, low and falling for bad, neutral for the rest. */
  const CUES: Record<EventType, (v: number) => void> = {
    BIG_UP: (v) => [523, 659, 784, 1047].forEach((f, i) => note(i * 0.08, f, 0.45, v * 0.22, 'triangle')),
    BIG_DOWN: (v) => [440, 330, 440, 330].forEach((f, i) => note(i * 0.2, f, 0.24, v * 0.2, 'triangle', f * 0.92)),
    NEW_HIGH: (v) => [1319, 1976, 2637].forEach((f, i) => note(i * 0.05, f, 1.1, v * 0.1)),
    NEW_LOW: (v) => [220, 165].forEach((f, i) => note(i * 0.22, f, 0.55, v * 0.3, 'triangle')),
    VOLUME_SPIKE: (v) => [0, 0.09, 0.18, 0.3].forEach((at) => {
        note(at, 170, 0.14, v * 0.32, 'sine', 80);
        note(at, 620, 0.07, v * 0.12, 'triangle', 380); // small speakers lose the drum itself
      }),
    HALT: (v) => [0, 0.16].forEach((at) => {
        note(at, 150, 0.2, v * 0.25, 'triangle', 110);
        note(at, 466, 0.16, v * 0.12, 'triangle', 415);
      }),
    RESUME: (v) => [392, 587].forEach((f, i) => note(i * 0.12, f, 0.35, v * 0.2, 'triangle')),
    DIVIDEND: (v) => [2093, 2794, 2349, 3136].forEach((f, i) => note(i * 0.07, f, 0.22, v * 0.09)),
  };

  /** What the statues can say, each drawn the first time it is needed. */
  const lines = new Map<string, AudioBuffer>();
  let laughs = 0;
  let speaking: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  const hush = () => {
    if (!speaking) return;
    speaking.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
    speaking.source.stop(ctx.currentTime + 0.8);
    speaking = null;
  };

  const ease = (p: AudioParam, to: number, seconds: number) => p.setTargetAtTime(to, ctx.currentTime, seconds);
  return {
    ambience: (a) => {
      // more trading: louder and a little brighter
      ease(city.gain.gain, a.city * 0.35, 0.3);
      ease(city.filters[1].frequency, 250 + a.city * 450, 0.8);
      ease(rain.gain.gain, a.rain * 0.06, 0.8);
      ease(herd.gain.gain, a.herd.gain * HERD, 0.15);
      ease(herd.pan.pan, a.herd.pan, 0.15);
      for (const id of SOUNDS) {
        const { gain, pan, pace } = a.sites[id];
        const site = sites[id];
        ease(site.gain.gain, gain * SITE, 0.15);
        ease(site.pan.pan, pan, 0.15);
        // a busy site also works faster
        ease(site.source.playbackRate, 0.85 + pace * 0.35, 0.5);
      }
    },
    play: (cue) => {
      const pan = ctx.createStereoPanner();
      pan.pan.value = cue.pan;
      pan.connect(master);
      out = pan;
      CUES[cue.type](loudness(cue));
    },
    say: (statue, lead) => {
      hush();
      const takes = takesOf(statue, lead);
      const take = takes > 1 ? laughs++ % takes : 0;
      const key = `${statue} ${lead} ${take}`;
      let line = lines.get(key);
      if (!line) {
        const drawn = statueLine(statue, lead, LOOP_RATE, take);
        line = ctx.createBuffer(1, drawn.length, LOOP_RATE);
        line.getChannelData(0).set(drawn);
        lines.set(key, line);
      }
      const source = ctx.createBufferSource();
      source.buffer = line;
      const gain = ctx.createGain();
      gain.gain.value = STATUE;
      source.connect(gain).connect(master);
      source.start();
      speaking = { source, gain };
    },
    hush,
    fade: (on) => ease(master.gain, on ? MASTER : 0, FADE),
  };
}
