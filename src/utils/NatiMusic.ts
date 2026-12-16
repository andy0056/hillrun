// Nati dhun: the music of a run. A light Nati groove in a lilting 12/8, 100 to 110 BPM as the
// run speeds up (the dance warms up). Bansuri-like lead, santoor, tanpura, soft dholak and chimta;
// the scale follows the valley. Pure Web Audio, no samples, and the same seed always plays the same.
// Each tune is varied every time it comes round, so nothing repeats exactly for long.

export interface NatiMusic {
  /** Books every note between two audio-clock times. Call it a little ahead of time, in order. */
  schedule(t0: number, t1: number): void;
  /** 0 Kullu, 1 Shimla, 2 Spiti. Takes effect at the next 4-bar line. */
  setZone(zone: number): void;
  /** 0..1: how many of the layers play, and the tempo. Glides over a few seconds. */
  setIntensity(x: number): void;
  stop(fadeSeconds: number): void;
}

type Section = 'INTRO' | 'A' | 'A2' | 'B' | 'BRK' | 'A3' | 'B2';
type Layer = 'lead' | 'sant' | 'perc' | 'chik' | 'tan' | 'drone' | 'build';
type Stroke = 'na' | 'ge' | 'gamak' | 'nagara' | 'chik';
// [pentatonic degree or rest, length in triplet steps]
type Score = Array<[number | null, number]>;
interface Step { s: number; d: number; deg: number }
interface Tune { call: Step[]; resp: Step[]; alt: Step[]; tihai: Step[] }
interface Note extends Step { orn: number; slur: boolean }
interface LeadNote { s: number; end: number; bi: number; f: number; fu: number; fl: number; orn: number; slur: boolean; v: number; rb: number; db: number }
/** Notes played in one breath */
interface Breath { s: number; bi: number; notes: LeadNote[]; rOff: number; rel: number }
interface Phrase { groups: Breath[]; sant: Array<{ s: number; f: number; v: number; dec: number }>; tihai: boolean; bar0: number }
type BarEvent = { beat: number } & (
  | { k: 'lead'; g: Breath }
  | { k: 'sl'; f: number; v: number; dec: number }
  | { k: 'sant'; f: number; v: number; dec: number; layer: number }
  | { k: 'tan'; f: number; v: number; det: number }
  | { k: 'perc'; type: Stroke; v: number; layer: number; dyn?: Layer }
  | { k: 'drone'; f: number }
);

// ---------- deterministic randomness ----------
function mulberry32(a: number): () => number {
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash3(a: number, b: number, c: number): number {
  let h = 0x811c9dc5;
  h = Math.imul(h ^ (a >>> 0), 0x01000193); h ^= h >>> 15;
  h = Math.imul(h ^ (b >>> 0), 0x01000193); h ^= h >>> 13;
  h = Math.imul(h ^ (c >>> 0), 0x01000193); h ^= h >>> 16;
  return h >>> 0;
}
const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);

// ---------- pitch ----------
// Melodies are written in pentatonic degrees (0 = Sa, 5 = upper Sa, -1 / -2 below) and mapped per zone,
// so a tune keeps its contour while the mode colour changes.
const D4 = 293.66, D3 = 146.83;
const SCALES = [
  [0, 2, 4, 7, 9],  // Kullu:  D E F# A B  (bright, open major pentatonic)
  [0, 2, 4, 7, 10], // Shimla: D E F# A C  (Khamaj / Mixolydian colour)
  [0, 2, 5, 7, 10], // Spiti:  D E G A C   (suspended, no third: high and open)
];
const semisOf = (deg: number, z: number): number => { const o = Math.floor(deg / 5); return 12 * o + SCALES[z][deg - 5 * o]; };
const hz = (semis: number): number => D4 * Math.pow(2, semis / 12);

// ---------- time and form ----------
const BPM_LO = 100, BPM_HI = 110;
const LILT = 0.035;            // beats: the short note of a long-short pair lands a little late (Nati lilt)
const INTRO_BARS = 2, SEC_BARS = 8;
const FORM: Section[] = ['A', 'A2', 'B', 'BRK', 'A3', 'B2']; // 48 bars (~105 s) per cycle, tunes rotate per cycle
const CYCLE = FORM.length * SEC_BARS;

// Section dynamics per layer (the contour: A softer, B fullest, BRK breathes).
const DYN: Record<Section, Record<Layer, number>> = {
  INTRO: { lead: 0, sant: 0.75, perc: 0.45, chik: 0.6, tan: 1.1, drone: 0.35, build: 1 },
  A:     { lead: 0.86, sant: 0.7, perc: 0.72, chik: 0.75, tan: 0.95, drone: 0, build: 1 },
  A2:    { lead: 0.94, sant: 0.85, perc: 0.88, chik: 0.9, tan: 0.9, drone: 0, build: 1 },
  B:     { lead: 0.9, sant: 1.0, perc: 1.0, chik: 1.0, tan: 0.85, drone: 0, build: 1 },
  BRK:   { lead: 0.8, sant: 1.05, perc: 0.35, chik: 0.5, tan: 1.35, drone: 0.8, build: 1 },
  A3:    { lead: 1.0, sant: 0.95, perc: 1.0, chik: 1.0, tan: 0.9, drone: 0, build: 1 },
  B2:    { lead: 0.93, sant: 1.0, perc: 1.04, chik: 1.0, tan: 0.85, drone: 0, build: 1 },
};

// ---------- tunes (pentatonic degree, duration in triplet steps; null = rest; 24 steps = 2 bars) ----------
const R = null;
function seq(list: Score): Step[] {
  const out: Step[] = []; let s = 0;
  for (const [deg, d] of list) { if (deg !== null) out.push({ s, d, deg }); s += d; }
  return out;
}
const TIHAI: Score = [[R, 1], [2, 1], [1, 1], [0, 1], [R, 1], [2, 1], [1, 1], [0, 1], [R, 1], [2, 1], [1, 1], [0, 1]];
function tune(call: Score, resp: Score, alt: Score): Tune {
  return { call: seq(call), resp: seq(resp), alt: seq(alt), tihai: seq(alt.slice(0, firstBarLen(alt)).concat(TIHAI)) };
}
function firstBarLen(list: Score): number { let s = 0, i = 0; while (s < 12) s += list[i++][1]; return i; }
// A tunes: call ends open (Re / Ga), response settles on Sa; "alt" is the second, varied response.
const TUNE_A = [
  tune([[3, 2], [2, 1], [3, 2], [4, 1], [5, 3], [4, 2], [3, 1], [2, 3], [1, 2], [0, 1], [1, 6]],
       [[3, 2], [2, 1], [3, 2], [4, 1], [3, 3], [2, 2], [1, 1], [1, 2], [2, 1], [0, 6], [R, 3]],
       [[3, 2], [2, 1], [3, 2], [4, 1], [5, 2], [4, 1], [3, 3], [2, 2], [1, 1], [2, 2], [1, 1], [0, 3], [R, 3]]),
  tune([[5, 2], [4, 1], [3, 2], [2, 1], [3, 3], [R, 1], [2, 1], [3, 1], [4, 2], [3, 1], [2, 2], [1, 1], [2, 6]],
       [[5, 2], [4, 1], [3, 2], [2, 1], [1, 2], [0, 1], [1, 2], [2, 1], [0, 9], [R, 3]],
       [[5, 2], [4, 1], [3, 2], [2, 1], [3, 2], [4, 1], [3, 2], [2, 1], [1, 2], [2, 1], [1, 2], [0, 1], [0, 3], [R, 3]]),
  tune([[R, 3], [2, 2], [3, 1], [4, 3], [3, 2], [2, 1], [3, 6], [2, 2], [1, 1], [0, 2], [1, 1]],
       [[2, 3], [1, 2], [0, 1], [-1, 2], [0, 1], [1, 3], [0, 6], [R, 6]],
       [[2, 3], [3, 2], [2, 1], [1, 2], [0, 1], [-1, 2], [-2, 1], [-1, 2], [0, 1], [0, 6], [R, 3]]),
];
// B tunes: higher register, the lift of the form.
const TUNE_B = [
  tune([[5, 3], [6, 2], [5, 1], [4, 3], [5, 3], [6, 2], [7, 1], [6, 2], [5, 1], [4, 6]],
       [[3, 3], [4, 2], [3, 1], [2, 3], [3, 3], [1, 2], [2, 1], [0, 6], [R, 3]],
       [[3, 3], [4, 2], [3, 1], [2, 2], [3, 1], [2, 2], [1, 1], [1, 2], [0, 1], [-1, 2], [0, 4], [R, 3]]),
  tune([[7, 6], [6, 2], [5, 1], [6, 3], [5, 3], [4, 2], [3, 1], [4, 6]],
       [[5, 2], [4, 1], [3, 2], [2, 1], [3, 6], [2, 2], [1, 1], [0, 3], [R, 6]],
       [[5, 2], [4, 1], [3, 2], [2, 1], [3, 3], [4, 3], [3, 2], [2, 1], [1, 3], [0, 3], [R, 3]]),
];
// Breakdown: a slow alap over the drone, first two bars silent.
const ALAP = [
  seq([[R, 24]]),
  seq([[R, 6], [3, 9], [4, 3], [3, 6]]),
  seq([[R, 3], [5, 9], [4, 3], [3, 3], [2, 3], [1, 3]]),
  seq([[2, 6], [1, 3], [0, 12], [R, 3]]),
];

// ---------- accompaniment patterns ----------
// Santoor: degrees at the 8 lilt positions of a 12/8 bar; layer = intensity layer that brings it in.
const SANT_STEPS = [0, 2, 3, 5, 6, 8, 9, 11];
const SANT_LAYER = [1, 2, 0, 1, 1, 2, 0, 1];
const SANT_VEL = [0.55, 0.42, 0.8, 0.5, 0.66, 0.42, 0.8, 0.5];
const SANT_T = [
  [5, 3, 5, 3, 7, 5, 5, 3],
  [3, 5, 7, 5, 3, 5, 6, 5],
  [0, 3, 5, 3, 2, 3, 5, 3],
  [5, 7, 5, 3, 5, 3, 2, 3],
  [3, 2, 3, 5, 3, 0, 3, 5],
];
// Dholak groove: [step, stroke, velocity, layer]. Bass never on beat 1 (the game's dhol owns it).
const GROOVE: Array<[number, Stroke, number, number]> = [
  [0, 'na', 0.42, 1],
  [2, 'ge', 0.6, 1],
  [3, 'na', 0.85, 0],
  [5, 'na', 0.4, 2],
  [6, 'ge', 0.8, 1],
  [8, 'ge', 0.5, 2],
  [9, 'na', 0.9, 0],
  [11, 'na', 0.45, 2],
];
const LAYER_TH = [0, 0.22, 0.47, 0.72];

// ---------- shared buffers and waves ----------
interface Sounds { ctx: BaseAudioContext; noiseBuf: AudioBuffer; ir: AudioBuffer; leadWaves: PeriodicWave[]; santWave: PeriodicWave }
let sounds: Sounds | null = null;

/** Noise, room and waveforms: made once, then used by every run. */
function soundsFor(ctx: BaseAudioContext): Sounds {
  if (sounds?.ctx === ctx) return sounds;
  const SR = ctx.sampleRate;
  const nrng = mulberry32(hash3(1, 0x7ffffff0, 7));
  const noiseBuf = ctx.createBuffer(1, Math.floor(SR * 1.0), SR);
  { const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = nrng() * 2 - 1; }
  // Short (0.7 s) generated room IR: pre-delay, darkening exponential tail, unit energy.
  const irLen = Math.floor(SR * 0.7), ir = ctx.createBuffer(2, irLen, SR);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch); let lp = 0, e = 0;
    const pre = Math.floor(SR * (0.011 + 0.006 * ch));
    for (let i = pre; i < irLen; i++) {
      const x = (i - pre) / SR, k = 0.55 - 0.45 * (i / irLen);
      lp += k * ((nrng() * 2 - 1) - lp);
      d[i] = lp * Math.exp(-x / 0.16);
      e += d[i] * d[i];
    }
    const s = 1 / Math.sqrt(e || 1); for (let i = 0; i < irLen; i++) d[i] *= s;
  }
  function wave(h: number[]): PeriodicWave {
    const re = new Float32Array(h.length), im = new Float32Array(h.length);
    for (let i = 1; i < h.length; i++) im[i] = h[i];
    return ctx.createPeriodicWave(re, im);
  }
  const FLUTE = [0, 1, 0.11, 0.05, 0.022, 0.01];
  const REED = [0, 1, 0.6, 0.45, 0.32, 0.24, 0.17, 0.12, 0.08, 0.05, 0.03];
  const leadWaves: PeriodicWave[] = [];
  for (let i = 0; i <= 8; i++) {
    const r = i / 8, h: number[] = [];
    for (let k = 0; k < REED.length; k++) h.push((FLUTE[k] || 0) * (1 - r) + REED[k] * r);
    leadWaves.push(wave(h));
  }
  const santWave = wave([0, 1, 0.42, 0.3, 0.2, 0.14, 0.08, 0.06, 0.03]);
  sounds = { ctx, noiseBuf, ir, leadWaves, santWave };
  return sounds;
}

/** One performance of the tune. `seed` picks which of its melodies opens it. */
export function createNatiMusic(ctx: BaseAudioContext, dest: AudioNode, seed: number): NatiMusic {
  const SEED = Math.floor(seed) >>> 0;
  const rng = (bar: number, salt: number) => mulberry32(hash3(SEED, bar, salt));

  // ---------- levels (pre-master) ----------
  const MASTER = 0.57;
  const LEAD_LVL = 0.165, SANT_LVL = 0.23, SANT_LEAD_LVL = 0.28, TAN_LVL = 0.125, DRONE_LVL = 0.085;
  const PERC_BASS = 0.23, PERC_TREB = 0.24, PERC_CHIK = 0.12;

  const { noiseBuf, ir, leadWaves, santWave } = soundsFor(ctx);

  // ---------- mix graph ----------
  const master = ctx.createGain(); master.gain.value = 0;
  const mix = ctx.createGain();
  const dip = ctx.createBiquadFilter(); dip.type = 'peaking'; dip.frequency.value = 2700; dip.Q.value = 0.9; dip.gain.value = -4;
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 45; hp.Q.value = 0.7;
  // soft knee: linear below 0.3, bends peaks gently toward 0.52 (drum + lead coincidences), never hard-clips
  const knee = ctx.createWaveShaper();
  { const N = 2049, c = new Float32Array(N), k = 0.3, L = 0.52;
    for (let i = 0; i < N; i++) { const x = (i / (N - 1)) * 2 - 1, a = Math.abs(x); c[i] = Math.sign(x) * (a <= k ? a : k + (L - k) * Math.tanh((a - k) / (L - k))); }
    knee.curve = c; knee.oversample = 'none'; }
  mix.connect(dip); dip.connect(hp); hp.connect(knee); knee.connect(master); master.connect(dest);
  const rev = ctx.createConvolver(); rev.normalize = false; rev.buffer = ir; rev.connect(mix);
  // valley echo: lowpassed ping-pong
  const echoIn = ctx.createGain();
  const eHP = ctx.createBiquadFilter(); eHP.type = 'highpass'; eHP.frequency.value = 320;
  const eLP = ctx.createBiquadFilter(); eLP.type = 'lowpass'; eLP.frequency.value = 1900;
  const dL = ctx.createDelay(1), dR = ctx.createDelay(1); dL.delayTime.value = 0.38; dR.delayTime.value = 0.57;
  const fbLR = ctx.createGain(), fbRL = ctx.createGain(); fbLR.gain.value = 0.34; fbRL.gain.value = 0.3;
  // Safari before 14.1 has no panner: there the music is simply in the middle
  function panner(pan: number): AudioNode {
    if (!('createStereoPanner' in ctx)) return (ctx as BaseAudioContext).createGain();
    const p = ctx.createStereoPanner(); p.pan.value = pan; return p;
  }
  const pL = panner(-0.6), pR = panner(0.6);
  echoIn.connect(eHP); eHP.connect(eLP); eLP.connect(dL);
  dL.connect(pL); dL.connect(fbLR); fbLR.connect(dR); dR.connect(pR); dR.connect(fbRL); fbRL.connect(dL);
  pL.connect(mix); pR.connect(mix);
  function bus(revAmt: number, echoAmt: number, pan: number): GainNode {
    const g = ctx.createGain(); let out: AudioNode = g;
    if (pan) { const p = panner(pan); g.connect(p); out = p; }
    out.connect(mix);
    if (revAmt) { const s = ctx.createGain(); s.gain.value = revAmt; out.connect(s); s.connect(rev); }
    if (echoAmt) { const s = ctx.createGain(); s.gain.value = echoAmt; out.connect(s); s.connect(echoIn); }
    return g;
  }
  const leadBus = bus(0.32, 0.2, 0);
  const santL = bus(0.34, 0.08, -0.32), santR = bus(0.34, 0.08, 0.32);
  const percBus = bus(0.12, 0, 0);
  const tanBus = bus(0.22, 0, 0);
  const droneBus = bus(0.1, 0, 0);

  // ---------- state ----------
  let zTarget = 0, zs = 0, iTarget = 0.3, Is = 0.3, bpm = BPM_LO;
  let beatPos = 0, clockT: number | null = null, stopped = false, noiseOff = 0;
  const zoneLatch = new Map<number, number>(), phrases = new Map<number, Phrase>(), plans = new Map<number, BarEvent[]>();
  const lastSig: Record<string, { sig: string; n: number }> = {};
  let lastSantT = -1, santRun = 0;

  function formInfo(bar: number): { sec: Section; cycle: number; secBar: number } {
    if (bar < INTRO_BARS) return { sec: 'INTRO', cycle: 0, secBar: bar };
    const fb = bar - INTRO_BARS, cycle = Math.floor(fb / CYCLE), inC = fb - cycle * CYCLE;
    return { sec: FORM[Math.floor(inC / SEC_BARS)], cycle, secBar: inC % SEC_BARS };
  }
  function tunesFor(cycle: number) {
    const a = (SEED + cycle) % 3, b = ((SEED >>> 1) + cycle) % 2;
    return { A: a, A3: (a + 2) % 3, B: b, B2: (b + 1) % 2 };
  }
  // Mode follows the zone only at 4-bar boundaries; timbre glides continuously.
  function latchedZone(bar: number): number {
    const g = bar >> 2;
    let z = zoneLatch.get(g);
    if (z === undefined) {
      z = zTarget;
      zoneLatch.set(g, z);
      for (const k of zoneLatch.keys()) if (k < g - 12) zoneLatch.delete(k);
    }
    return z;
  }
  function dynAt(beat: number, key: Layer): number {
    const bf = beat / 4, bar = Math.floor(bf), frac = bf - bar;
    const cs = formInfo(bar).sec, ns = formInfo(bar + 1).sec, cur = DYN[cs][key];
    if (ns !== cs) {
      const nx = DYN[ns][key];
      if (nx > cur) return cur + (nx - cur) * frac * frac;                 // build through the last bar
      if (nx < cur && frac > 0.75) return cur + (nx - cur) * (frac - 0.75) * 4; // ease off over the last beat
    }
    return cur;
  }
  const layerGain = (L: number): number => (L <= 0 ? 1 : clamp01((Is - LAYER_TH[L]) / 0.15));

  // ---------- melodic variation ----------
  function longestIdx(ns: Note[], from: number): number {
    let k = Math.min(from, ns.length - 1);
    for (let i = from; i < ns.length; i++) if (ns[i].d > ns[k].d) k = i;
    return k;
  }
  // orn: 0 none, 1 kan (grace from above), 2 murki (quick turn), 3 meend (glide)
  function vary(src: Step[], r: () => number, level: number, z: number, I: number, force: boolean): Note[] {
    const ns: Note[] = src.map((n) => ({ s: n.s, d: n.d, deg: n.deg, orn: 0, slur: false }));
    if (!ns.length) return ns;
    const pOrn = 0.12 + 0.3 * I;
    if (level >= 1) {
      let c = 0;
      for (let i = 0; i < ns.length; i++) {
        const n = ns[i], p = ns[i - 1], joined = p && p.s + p.d === n.s;
        const leap = joined ? Math.abs(n.deg - p.deg) : 0, x = r();
        if (n.d >= 3 && x < pOrn * 1.3) { n.orn = 2; c++; }
        else if (leap >= 2 && x < pOrn * (z === 2 ? 2.4 : 1.4)) { n.orn = 3; n.slur = true; c++; }
        else if (x < pOrn * (z === 0 ? 1.0 : 0.6)) { n.orn = 1; c++; }
      }
      if (c === 0 || force) { const k = longestIdx(ns, 1); ns[k].orn = ns[k].d >= 3 ? 2 : 1; }
    }
    for (let i = 1; i < ns.length; i++) {
      const n = ns[i], p = ns[i - 1];
      if (!n.slur && p.s + p.d === n.s && Math.abs(n.deg - p.deg) === 1 && r() < 0.3) n.slur = true;
    }
    if (level >= 2) {
      const cand: number[] = [];
      for (let i = 1; i < ns.length - 1; i++) if (ns[i].d <= 2 && ns[i].orn !== 2) cand.push(i);
      if (cand.length && r() < 0.8) {
        const k = cand[Math.floor(r() * cand.length)], up = r() < 0.5 ? 1 : -1;
        const ok = (d: number) => d >= -2 && d <= 7 && d !== ns[k - 1].deg && d !== ns[k + 1].deg;
        const d = ok(ns[k].deg + up) ? ns[k].deg + up : ok(ns[k].deg - up) ? ns[k].deg - up : ns[k].deg;
        ns[k].deg = d;
      }
      const last = ns[ns.length - 1];
      if (last.d >= 6 && r() < 0.6) {
        const d0 = last.d; last.d = 3;
        ns.push({ s: last.s + 3, d: 1, deg: Math.min(7, last.deg + 1), orn: 0, slur: true },
                { s: last.s + 4, d: d0 - 4, deg: last.deg, orn: 0, slur: false });
      }
    }
    if (level >= 3) {
      const cand: number[] = [];
      for (let i = 1; i < ns.length; i++) {
        const p = ns[i - 1];
        if (ns[i].s % 3 === 0 && p.s + p.d === ns[i].s && p.d >= 2) cand.push(i);
      }
      if (cand.length && r() < 0.7) {
        const k = cand[Math.floor(r() * cand.length)];
        ns[k - 1].d -= 1; ns[k].s -= 1; ns[k].d += 1;
      }
    }
    return ns;
  }

  // ---------- phrase plan (2 bars of lead) ----------
  function phrasePlan(ph: number): Phrase {
    const known = phrases.get(ph);
    if (known) return known;
    const bar0 = ph * 2, fi = formInfo(bar0);
    const out: Phrase = { groups: [], sant: [], tihai: false, bar0 };
    phrases.set(ph, out);
    if (fi.sec === 'INTRO') return out;
    const z = latchedZone(bar0), r = rng(bar0, 101), I = Is;
    const pair = fi.secBar >> 2, resp = (fi.secBar >> 1) & 1, T = tunesFor(fi.cycle);
    let src: Step[], level = 0, inst = 'lead', key: string, land = 0;
    if (fi.sec === 'BRK') {
      src = ALAP[fi.secBar >> 1]; level = 1; key = 'alap' + (fi.secBar >> 1);
    } else {
      const isB = fi.sec[0] === 'B';
      const ti = fi.sec === 'A' || fi.sec === 'A2' ? T.A : fi.sec === 'A3' ? T.A3 : fi.sec === 'B' ? T.B : T.B2;
      const tn = isB ? TUNE_B[ti] : TUNE_A[ti];
      src = resp ? (pair ? tn.alt : tn.resp) : tn.call;
      if (fi.sec === 'B2' && fi.secBar === 6 && I > 0.35) {
        src = tn.tihai; out.tihai = true;
        const nextCall = TUNE_A[tunesFor(fi.cycle + 1).A].call[0];
        if (nextCall.s >= 2) land = Math.min(3, nextCall.s); // the tihai resolves on Sa if the next tune breathes in
      }
      level = (fi.sec === 'A' || fi.sec === 'B') ? pair : 1 + pair;
      if (I > 0.72) level = Math.min(3, level + 1);
      if ((fi.sec === 'A2' && pair === 1 && resp) || (fi.sec === 'B2' && pair === 0 && resp)) inst = 'santoor';
      key = (isB ? 'B' : 'A') + ti + (resp ? 'r' + pair : 'c');
    }
    let notes: Note[], sig: string, tries = 0;
    do {
      notes = vary(src, r, level + (tries ? 1 : 0), z, I, tries > 0);
      sig = inst + z + JSON.stringify(notes.map((n) => [n.s, n.d, n.deg, n.orn, n.slur ? 1 : 0]));
      tries++;
    } while (notes.length && tries < 6 && lastSig[key] && lastSig[key].sig === sig && lastSig[key].n >= 2);
    if (lastSig[key] && lastSig[key].sig === sig) lastSig[key].n++; else lastSig[key] = { sig, n: 1 };

    if (inst === 'santoor') {
      // the santoor answers the bansuri: one strike per note, tremolo re-strikes on long notes
      for (const n of notes) {
        const f = hz(semisOf(n.deg, z));
        out.sant.push({ s: n.s, f, v: 0.9, dec: 0.75 });
        if (n.d >= 3) for (let k = 1; k < Math.min(n.d, 6); k++) out.sant.push({ s: n.s + k, f, v: 0.9 * Math.pow(0.72, k), dec: 0.45 });
      }
      return out;
    }
    const rOff = fi.sec === 'BRK' ? 0.05 : resp && pair ? 0.3 : resp ? 0 : -0.12;
    const vel = (n: Note) => Math.min(1, 0.8 + (n.s % 3 === 0 ? 0.1 : 0) + (n.s % 12 === 0 ? 0.05 : 0) + 0.014 * (n.deg - 3));
    let g: Breath | null = null;
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i], p = notes[i - 1], joined = !!p && p.s + p.d === n.s;
      const lilt = n.s % 3 === 2 && joined && p.d === 2 ? LILT : 0;
      const nn: LeadNote = {
        s: n.s, end: n.s + n.d, bi: n.s / 3 + lilt,
        f: hz(semisOf(n.deg, z)), fu: hz(semisOf(n.deg + 1, z)), fl: hz(semisOf(n.deg - 1, z)),
        orn: n.orn, slur: joined && n.slur, v: vel(n), rb: 0, db: 0,
      };
      if (!g || !joined) { g = { s: n.s, bi: nn.bi, notes: [], rOff, rel: 0.2 }; out.groups.push(g); }
      g.notes.push(nn);
    }
    if (land) {
      out.groups.push({ s: 24, bi: 8, rOff, rel: 0.3, notes: [{ s: 24, end: 24 + land, bi: 8, f: hz(semisOf(0, z)), fu: hz(semisOf(1, z)), fl: hz(semisOf(-1, z)), orn: 0, slur: false, v: 0.95, rb: 0, db: 0 }] });
    }
    for (const gr of out.groups) {
      const L = gr.notes.length;
      for (let i = 0; i < L; i++) {
        const nn = gr.notes[i];
        nn.rb = nn.bi - gr.bi;
        nn.db = (i < L - 1 ? gr.notes[i + 1].bi : nn.end / 3) - nn.bi;
      }
      const last = gr.notes[L - 1];
      if (last.db >= 2) last.v *= 0.92;
      gr.rel = fi.sec === 'BRK' ? 0.45 : last.db >= 1.9 ? 0.3 : 0.17;
    }
    return out;
  }

  // ---------- bar plan: every event of one bar, in beats ----------
  function barPlan(bar: number): BarEvent[] {
    const known = plans.get(bar);
    if (known) return known;
    const evs: BarEvent[] = [], fi = formInfo(bar), z = latchedZone(bar), r = rng(bar, 202), B0 = bar * 4;
    const at = (step: number, extra = 0) => B0 + step / 3 + extra;
    const hum = () => r() * 0.012;
    let santoorAnswers = false, tihaiBar = false;

    // lead (and santoor answers) from the 2-bar phrase
    if (bar >= INTRO_BARS) {
      const ph = phrasePlan(bar >> 1), off = (bar & 1) * 12, pB0 = ph.bar0 * 4;
      for (const g of ph.groups) if (g.s >= off && g.s < off + 12) evs.push({ beat: pB0 + g.bi, k: 'lead', g });
      if (!(bar & 1) && bar > INTRO_BARS) {
        const prev = phrasePlan((bar >> 1) - 1);
        for (const g of prev.groups) if (g.s >= 24) evs.push({ beat: prev.bar0 * 4 + g.bi, k: 'lead', g });
      }
      for (const s of ph.sant) {
        if (s.s >= off && s.s < off + 12) {
          evs.push({ beat: pB0 + s.s / 3 + (s.s % 3 === 2 ? LILT : 0) + hum(), k: 'sl', f: s.f, v: s.v, dec: s.dec });
          santoorAnswers = true;
        }
      }
      tihaiBar = ph.tihai && (bar & 1) === 1;
    }

    // tanpura: Pa Sa / Sa Sa(low), off the downbeat, gently detuned
    const tan = (bar & 1) ? [[4, 0], [10, -12]] : [[4, -5], [10, 0]];
    for (const [st, sm] of tan) evs.push({ beat: at(st) + hum(), k: 'tan', f: D3 * Math.pow(2, sm / 12), det: (r() - 0.5) * 6, v: st === 4 ? 1 : 0.85 });

    // santoor accompaniment
    if (fi.sec === 'BRK') {
      const arps = [[0, 3, 5, 7], [5, 3, 2, 3], [3, 5, 7, 5], [2, 3, 5, 3]];
      const a = arps[(fi.secBar + (r() < 0.5 ? 0 : 2)) % 4];
      [0, 3, 6, 9].forEach((st, i) => evs.push({ beat: at(st) + hum(), k: 'sant', f: hz(semisOf(a[i], z)), v: 0.78 - 0.12 * (i & 1), dec: 1.25, layer: 0 }));
    } else if (fi.sec === 'INTRO') {
      [[3, 3], [9, 5]].forEach(([st, dg]) => evs.push({ beat: at(st) + hum(), k: 'sant', f: hz(semisOf(dg, z)), v: 0.7, dec: 0.9, layer: 0 }));
    } else if (!santoorAnswers) {
      let ti = Math.floor(r() * SANT_T.length);
      if (ti === lastSantT && santRun >= 2) ti = (ti + 1 + Math.floor(r() * (SANT_T.length - 1))) % SANT_T.length;
      santRun = ti === lastSantT ? santRun + 1 : 1; lastSantT = ti;
      const tpl = SANT_T[ti];
      const roll = fi.secBar % 4 === 3 && !tihaiBar && Is > 0.6; // phrase-end tremolo replaces beat 3
      SANT_STEPS.forEach((st, i) => {
        const layer = SANT_LAYER[i] + (z === 2 && SANT_LAYER[i] > 0 ? 1 : 0); // Spiti: more open
        if (layer > 3 || (roll && (st === 6 || st === 8))) return;
        const f = hz(semisOf(tpl[i], z)), v = SANT_VEL[i] * (0.92 + 0.16 * r());
        evs.push({ beat: at(st, st % 3 === 2 ? LILT : 0) + hum(), k: 'sant', f, v, dec: 0.55, layer });
        if (layer <= 1 && st % 3 === 0 && r() < 0.22) evs.push({ beat: at(st + 1) + hum(), k: 'sant', f, v: v * 0.5, dec: 0.32, layer: 2 });
      });
      if (roll) {
        const f = hz(semisOf(r() < 0.5 ? 5 : 3, z));
        for (let k = 0; k < 6; k++) evs.push({ beat: at(6 + k * 0.5), k: 'sant', f, v: 0.3 + 0.07 * k, dec: 0.18, layer: 3 });
      }
    }

    // percussion
    if (fi.sec === 'BRK') {
      [2, 8].forEach((st) => evs.push({ beat: at(st, LILT) + hum(), k: 'perc', type: 'chik', v: 0.55, layer: 0, dyn: 'chik' }));
      if (fi.secBar >= 2 && fi.secBar < 7) [3, 9].forEach((st) => evs.push({ beat: at(st) + hum(), k: 'perc', type: 'na', v: 0.5, layer: 0 }));
      if (fi.secBar === 7) {
        for (let st = 0; st < 12; st++) evs.push({ beat: at(st, st % 3 === 2 ? LILT : 0), k: 'perc', type: st % 3 === 0 ? 'ge' : 'na', v: 0.15 + 0.55 * st / 11, layer: 0, dyn: 'build' });
      }
    } else if (tihaiBar) {
      [1, 2, 3, 5, 6, 7, 9, 10, 11].forEach((st) => evs.push({ beat: at(st), k: 'perc', type: st % 4 === 3 ? 'ge' : 'na', v: st % 4 === 3 ? 0.8 : 0.55, layer: 0 }));
      evs.push({ beat: at(11) + 0.01, k: 'perc', type: 'nagara', v: 0.6, layer: 1 });
    } else {
      for (const [st, type, v, layer] of GROOVE) {
        if (fi.sec === 'INTRO' && type === 'ge') continue;
        if (type === 'ge' && st === 2 && r() < 0.15) continue;
        let tp = type;
        if (tp === 'ge' && st === 8 && r() < 0.3) tp = 'gamak';
        if (tp === 'ge' && st === 6 && z === 2) tp = 'nagara';
        const ly = layer + (z === 2 && tp === 'na' && layer > 0 ? 1 : 0);
        if (ly > 3) continue;
        evs.push({ beat: at(st, st % 3 === 2 ? LILT : 0) + hum(), k: 'perc', type: tp, v: v * (0.9 + 0.2 * r()), layer: ly });
      }
      // chimta: the short of every long-short, the long ones join at higher intensity
      for (let st = 0; st < 12; st++) {
        const shortOne = st % 3 === 2;
        if (!shortOne && st % 3 !== 0) continue;
        evs.push({ beat: at(st, shortOne ? LILT : 0) + hum(), k: 'perc', type: 'chik', v: shortOne ? 0.55 : 0.35, layer: shortOne ? 0 : 2, dyn: 'chik' });
      }
      for (const st of [1, 4, 7, 10]) if (r() < 0.1 + 0.18 * Is) evs.push({ beat: at(st) + hum(), k: 'perc', type: 'na', v: 0.26, layer: 2 });
      if (fi.secBar % 4 === 3) {
        evs.push({ beat: at(10) + hum(), k: 'perc', type: 'na', v: 0.5, layer: 2 });
        evs.push({ beat: at(11, LILT) + 0.004, k: 'perc', type: 'ge', v: 0.55, layer: 2 });
      }
      if (fi.secBar === 7) evs.push({ beat: at(9) + 0.006, k: 'perc', type: 'nagara', v: 0.6, layer: 1 });
    }

    // breathing low drone: one swell per 4 bars (Spiti, and the breakdown everywhere)
    if (bar % 4 === 0) evs.push({ beat: at(0), k: 'drone', f: (bar >> 2) & 1 ? 110 : 73.42 });

    evs.sort((a, b) => a.beat - b.beat);
    plans.set(bar, evs);
    for (const k of plans.keys()) if (k < bar - 3) plans.delete(k);
    for (const k of phrases.keys()) if (k < (bar >> 1) - 2) phrases.delete(k);
    return evs;
  }

  // ---------- instruments ----------
  // Envelope gain that is silent before its first automation event: a GainNode defaults to 1, so a source whose
  // first frame lands a hair before setValueAtTime(0, t) would otherwise leak one full-level sample (a click).
  function env(): GainNode { const g = ctx.createGain(); g.gain.value = 0; return g; }
  function noiseHit(t: number, ftype: BiquadFilterType, freq: number, q: number, v: number, dec: number, dst: AudioNode): void {
    if (v < 2e-4) return;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = ftype; f.frequency.value = freq; f.Q.value = q;
    const a = env();
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v, t + 0.002); a.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    s.connect(f); f.connect(a); a.connect(dst);
    noiseOff = (noiseOff + 0.137) % 0.85;
    s.start(t, noiseOff); s.stop(t + dec + 0.01);
  }

  function playLead(g: Breath, t: number, spb: number, beat: number): void {
    const r = clamp01(zs * 0.45 + g.rOff);
    const lvl = LEAD_LVL * dynAt(beat, 'lead') * (0.85 + 0.15 * Is) * (1 - 0.1 * r);
    if (lvl < 1e-4) return;
    const osc = ctx.createOscillator(); osc.setPeriodicWave(leadWaves[Math.round(r * 8)]);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600 - 1150 * r; lp.Q.value = 0.5 + 0.6 * r;
    const amp = env();
    const vib = ctx.createOscillator(); vib.frequency.value = 4.8 + 1.1 * r;
    const vAmt = ctx.createGain(); vAmt.gain.value = 0;
    vib.connect(vAmt); vAmt.connect(osc.detune);
    osc.connect(lp); lp.connect(amp); amp.connect(leadBus);
    const F = osc.frequency, A = amp.gain, V = vAmt.gain;
    const depth = (17 - 8 * r) * (0.8 + 0.4 * Is);
    let prevF = 0, prevL = 0, prevDur = 1, end = t;
    for (let i = 0; i < g.notes.length; i++) {
      const n = g.notes[i];
      const ns = t + n.rb * spb, nd = n.db * spb, ne = ns + nd, f = n.f, L = lvl * n.v;
      // pitch: kan grace, meend glide, murki turn
      if (i === 0) {
        if (n.orn === 1) { F.setValueAtTime(n.fu, ns); F.setValueAtTime(n.fu, ns + 0.035); F.exponentialRampToValueAtTime(f, ns + 0.06); }
        else if (n.orn === 3) { F.setValueAtTime(n.fl, ns); F.exponentialRampToValueAtTime(f, ns + 0.11); }
        else F.setValueAtTime(f, ns);
      } else {
        const gl = n.slur ? Math.min(0.1, prevDur * 0.3) : 0.016;
        F.setValueAtTime(prevF, ns - gl);
        if (n.orn === 1) { F.exponentialRampToValueAtTime(n.fu, ns); F.setValueAtTime(n.fu, ns + 0.03); F.exponentialRampToValueAtTime(f, ns + 0.055); }
        else F.exponentialRampToValueAtTime(f, ns + 0.004);
      }
      if (n.orn === 2 && nd > 0.42) {
        const m = ns + 0.09;
        F.setValueAtTime(f, m); F.exponentialRampToValueAtTime(n.fu, m + 0.035); F.exponentialRampToValueAtTime(f, m + 0.07);
        F.exponentialRampToValueAtTime(n.fl, m + 0.105); F.exponentialRampToValueAtTime(f, m + 0.14);
      }
      // breath: soft attack, tongued dips between notes, gentle swell on long notes
      if (i === 0) { A.setValueAtTime(0, ns); A.linearRampToValueAtTime(L * 0.92, ns + 0.055 - 0.02 * r); }
      else if (!n.slur) { A.linearRampToValueAtTime(prevL * 0.5, ns + 0.012); A.linearRampToValueAtTime(L * 0.94, ns + 0.065); }
      else A.linearRampToValueAtTime(L * 0.94, ns + 0.08);
      if (nd > 0.5) A.linearRampToValueAtTime(L, ns + nd * 0.45);
      A.linearRampToValueAtTime(L * 0.84, ne - 0.025);
      // delayed vibrato on held notes
      if (nd > 0.4) {
        V.setValueAtTime(0, ns + Math.min(0.2, nd * 0.3));
        V.linearRampToValueAtTime(depth, ns + Math.min(0.55, nd * 0.65));
        V.setValueAtTime(depth, ne - 0.06); V.linearRampToValueAtTime(0, ne - 0.01);
      }
      if (r < 0.7 && (i === 0 || (!n.slur && n.v > 0.86))) {
        noiseHit(ns, 'bandpass', Math.min(1600, f * 2.2), 1.0, L * 0.3 * (1 - r), 0.08, leadBus);
      }
      prevF = f; prevL = L; prevDur = nd; end = ne;
    }
    A.setTargetAtTime(0, end, g.rel / 3.5);
    const stopT = end + g.rel * 1.6 + 0.02;
    osc.start(t); vib.start(t); osc.stop(stopT); vib.stop(stopT);
  }

  function playSantoor(t: number, f: number, v: number, dec: number): void {
    if (v < 2e-4) return;
    const o = ctx.createOscillator(); o.setPeriodicWave(santWave); o.frequency.value = f;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.7;
    lp.frequency.setValueAtTime(Math.min(3400, f * 6), t); lp.frequency.exponentialRampToValueAtTime(Math.max(700, f * 1.6), t + 0.16);
    const a = env();
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v, t + 0.006);
    a.gain.exponentialRampToValueAtTime(v * 0.32, t + 0.1); a.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    o.connect(lp); lp.connect(a); a.connect(f < 420 ? santL : santR);
    o.start(t); o.stop(t + dec + 0.02);
  }

  function playTanpura(t: number, f: number, v: number, det: number): void {
    if (v < 2e-4) return;
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2.4;
    // jawari: the bright formant blooms after the pluck, then settles
    lp.frequency.setValueAtTime(f * 2.5, t); lp.frequency.linearRampToValueAtTime(Math.min(1150, f * 8), t + 0.6);
    lp.frequency.exponentialRampToValueAtTime(f * 2.2, t + 1.75);
    const a = env();
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v, t + 0.025);
    a.gain.exponentialRampToValueAtTime(v * 0.45, t + 0.65); a.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
    o.connect(lp); lp.connect(a); a.connect(tanBus);
    o.start(t); o.stop(t + 1.82);
  }

  function playPerc(t: number, type: Stroke, v: number): void {
    const spiti = clamp01(zs - 1);
    if (v * Math.max(PERC_BASS, PERC_TREB) < 2e-4) return;
    if (type === 'chik') {
      noiseHit(t, 'highpass', 6500, 0.7, v * PERC_CHIK, 0.05, percBus);
      return;
    }
    const o = ctx.createOscillator(), a = env();
    let dec;
    if (type === 'na') {
      const f0 = 540 - 40 * spiti;
      o.type = 'triangle';
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 0.94, t + 0.08);
      dec = 0.12;
      if (v * PERC_TREB < 2e-4) return;
      a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v * PERC_TREB, t + 0.003);
      a.gain.exponentialRampToValueAtTime(0.0001, t + dec);
      if (v > 0.5) noiseHit(t, 'bandpass', 1900, 0.9, v * PERC_TREB * 0.5, 0.03, percBus);
    } else {
      const k = 1 - 0.18 * spiti;
      if (type === 'nagara') {
        o.type = 'sine';
        o.frequency.setValueAtTime(112, t); o.frequency.exponentialRampToValueAtTime(58, t + 0.2); dec = 0.5;
        noiseHit(t, 'bandpass', 380, 0.8, v * PERC_BASS * 0.3, 0.06, percBus);
      } else if (type === 'gamak') {
        o.type = 'triangle';
        o.frequency.setValueAtTime(88 * k, t); o.frequency.exponentialRampToValueAtTime(132 * k, t + 0.17); dec = 0.3;
      } else {
        o.type = 'triangle';
        o.frequency.setValueAtTime(148 * k, t); o.frequency.exponentialRampToValueAtTime(84 * k, t + 0.09); dec = 0.26;
      }
      if (v * PERC_BASS < 2e-4) return;
      a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v * PERC_BASS, t + 0.005);
      a.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    }
    o.connect(a); a.connect(percBus);
    o.start(t); o.stop(t + dec + 0.02);
  }

  function playDrone(t: number, f: number, lvl: number, dur: number): void {
    if (lvl < 2e-4) return;
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.8;
    lp.frequency.setValueAtTime(240, t); lp.frequency.linearRampToValueAtTime(520, t + dur * 0.4); lp.frequency.linearRampToValueAtTime(280, t + dur);
    const a = env();
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(lvl, t + dur * 0.4);
    a.gain.linearRampToValueAtTime(lvl * 0.7, t + dur * 0.75); a.gain.linearRampToValueAtTime(0, t + dur * 1.08);
    o.connect(lp); lp.connect(a); a.connect(droneBus);
    o.start(t); o.stop(t + dur * 1.1);
  }

  function emit(ev: BarEvent, t: number, spb: number): void {
    switch (ev.k) {
      case 'lead': playLead(ev.g, t, spb, ev.beat); break;
      case 'sl': playSantoor(t, ev.f, ev.v * SANT_LEAD_LVL * dynAt(ev.beat, 'lead'), ev.dec); break;
      case 'sant': {
        const lg = layerGain(ev.layer);
        if (lg > 0.01) playSantoor(t, ev.f, ev.v * lg * SANT_LVL * dynAt(ev.beat, 'sant'), ev.dec);
        break;
      }
      case 'tan': playTanpura(t, ev.f, ev.v * TAN_LVL * dynAt(ev.beat, 'tan') * (1 - 0.2 * Is), ev.det); break;
      case 'perc': {
        const v = ev.v * layerGain(ev.layer) * dynAt(ev.beat, ev.dyn || 'perc') * (0.75 + 0.25 * Is);
        if (v >= 0.02) playPerc(t, ev.type, v);
        break;
      }
      case 'drone': {
        const lvl = DRONE_LVL * Math.max(clamp01(zs - 1), dynAt(ev.beat, 'drone'));
        if (lvl > 0.002) playDrone(t, ev.f, lvl, 16 * spb);
        break;
      }
    }
  }

  // ---------- the scheduler ----------
  function schedule(t0: number, t1: number): void {
    if (stopped || !(t1 > t0)) return;
    if (clockT === null) {
      clockT = t0; beatPos = 0;
      master.gain.setValueAtTime(0, t0); master.gain.linearRampToValueAtTime(MASTER, t0 + 2.5);
    }
    if (t0 > clockT + 1e-6) { beatPos += (t0 - clockT) * bpm / 60; clockT = t0; } // gap: keep the beat running
    if (t0 < clockT - 1e-6) { t0 = clockT; if (!(t1 > t0)) return; }              // overlap: never double-book
    const dt = t1 - t0;
    Is += (iTarget - Is) * (1 - Math.exp(-dt / 2.5));
    const dz = zTarget - zs, mz = 0.25 * dt; zs += Math.abs(dz) <= mz ? dz : Math.sign(dz) * mz;
    const bt = BPM_LO + (BPM_HI - BPM_LO) * Is, db = bt - bpm, mb = (db > 0 ? 0.35 : 0.8) * dt;
    bpm += Math.abs(db) <= mb ? db : Math.sign(db) * mb;
    const spb = 60 / bpm, b0 = beatPos, b1 = b0 + dt / spb;
    const firstBar = Math.max(0, Math.floor((b0 - 0.1) / 4)), lastBar = Math.floor(b1 / 4);
    for (let bar = firstBar; bar <= lastBar; bar++) {
      const evs = barPlan(bar);
      for (let i = 0; i < evs.length; i++) {
        const ev = evs[i];
        if (ev.beat >= b0 && ev.beat < b1) emit(ev, t0 + (ev.beat - b0) * spb, spb);
      }
    }
    beatPos = b1; clockT = t1;
  }

  return {
    schedule,
    setZone(z) { zTarget = z; if (clockT === null) zs = z; },
    setIntensity(x) { iTarget = clamp01(x); if (clockT === null) Is = iTarget; },
    stop(fade) {
      if (stopped) return;
      stopped = true;
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value, now);
      master.gain.linearRampToValueAtTime(0, now + fade);
    },
  };
}
