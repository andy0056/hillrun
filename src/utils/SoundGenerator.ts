import { storage } from './SafeStorage';
import { createNatiMusic, NatiMusic } from './NatiMusic';

const MUTE_KEY = 'hillrun-muted';

// The tune is booked this far ahead of the audio clock, in steps of this length (seconds)
const MUSIC_AHEAD = 0.35;
const MUSIC_STEP = 0.25;

// Little voices ("oye!", "hmm") are fun now and then and grating back to back
const VOICE_GAP = 7;

const AMBIENCE_LEVEL = 0.025;

// Chimes are in D, the key of the music
const D5 = 587.33, FS5 = 739.99, A5 = 880, D6 = 1174.66;

class SoundGeneratorClass {
  private ctx: AudioContext | null = null;
  private _muted: boolean = false;
  // Every effect goes through here, so several at once cannot crackle
  private fx!: AudioNode;
  private noiseBuffer!: AudioBuffer;
  private lastVoiceAt: number = -Infinity;

  private music: NatiMusic | null = null;
  private musicGain: GainNode | null = null;
  private musicTimer: number | null = null;
  // Picks the tune that opens a run, so one run after another does not start the same
  private musicSeed: number = Math.floor(Math.random() * 1000);
  private zone: number = 0;

  // Ambient soundscape state
  private ambienceGain: GainNode | null = null;
  private ambienceNodes: AudioNode[] = [];
  private ambienceOscs: OscillatorNode[] = [];
  private ambienceNoises: AudioBufferSourceNode[] = [];
  private ambienceInterval: number | null = null;
  private currentAmbienceZone: number = -1;
  private night: boolean = false;

  private resumeListenersBound: boolean = false;

  /** Never throws. With no usable AudioContext, ctx stays null and every method below is a no-op. */
  init(): void {
    if (!this.ctx) {
      this.ctx = this.createContext();
      if (this.ctx) this.setupEffects(this.ctx);
    }
    if (this.ctx) this.bindResumeListeners();
    this._muted = storage.getItem(MUTE_KEY) === '1';
  }

  private createContext(): AudioContext | null {
    try {
      const Ctor = window.AudioContext
        || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      const ctx = new Ctor();
      // Every effect here chains connect() calls. A context whose connect() returns nothing
      // (the prefixed-only ones in older Safari) would throw mid-run, so go silent instead.
      if (!ctx.createGain().connect(ctx.createGain())) return null;
      return ctx;
    } catch (_e) {
      return null;
    }
  }

  private setupEffects(ctx: AudioContext): void {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.knee.value = 6;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.12;
    // A compressor also turns everything up, by 0.6 of what it would take off the
    // loudest possible sound. This takes that back, so quiet effects stay as they are.
    const level = ctx.createGain();
    level.gain.value = 0.5;
    limiter.connect(level).connect(ctx.destination);
    this.fx = limiter;

    this.noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  /** One short note. Starts and ends at silence, so it never clicks. */
  private note(type: OscillatorType, from: number, to: number, level: number, start: number, length: number): void {
    const osc = this.ctx!.createOscillator();
    const gain = this.ctx!.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, start + length);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(level, start + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, start + length);
    osc.connect(gain).connect(this.fx);
    osc.start(start);
    osc.stop(start + length);
  }

  /** A burst of noise, from a different place in the noise each time */
  private noise(start: number, length: number): AudioBufferSourceNode {
    const noise = this.ctx!.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.start(start, Math.random() * (2 - length), length);
    return noise;
  }

  /** Whether a voice may be heard now. The important ones always are. */
  private mayVoice(important: boolean = false): boolean {
    if (this._muted || !this.ctx || this.ctx.state !== 'running') return false;
    const now = this.ctx.currentTime;
    if (!important && now - this.lastVoiceAt < VOICE_GAP) return false;
    this.lastVoiceAt = now;
    return true;
  }

  /**
   * Browsers stop the context when the player leaves the tab (sharing to WhatsApp, a call) and
   * may only restart it inside a gesture, so try on return and again on every gesture after.
   */
  private bindResumeListeners(): void {
    if (this.resumeListenersBound) return;
    this.resumeListenersBound = true;
    const resume = () => this.resume();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.resume();
      // Some phones would play on behind WhatsApp
      else this.ctx?.suspend().catch(() => {});
    });
    // Capture phase, so a handler that calls stopPropagation() cannot hide the gesture from us.
    // touchend is in the list because on a phone the lifted finger, not the touch, unlocks audio.
    for (const type of ['pointerdown', 'touchend', 'keydown']) {
      window.addEventListener(type, resume, { capture: true, passive: true });
    }
  }

  get muted(): boolean {
    return this._muted;
  }

  toggleMute(): boolean {
    this._muted = !this._muted;
    storage.setItem(MUTE_KEY, this._muted ? '1' : '0');
    this.updateMusicVolume();
    return this._muted;
  }

  /** Resume AudioContext after user interaction (browser autoplay policy) */
  resume(): void {
    if (!this.ctx) return;
    // Read as a string: iOS reports 'interrupted', which older TypeScript DOM typings lack.
    const state: string = this.ctx.state;
    if (state !== 'suspended' && state !== 'interrupted') return;
    try {
      // Rejects when the browser still wants a gesture; the listeners above try again.
      this.ctx.resume().catch(() => {});
    } catch (_e) {
      // Same: retried on the next gesture.
    }
  }

  /** Jump: a soft rising "hup". The most frequent sound of a run, so it stays under the
   *  music and is never pitched quite the same twice. */
  playJump(): void {
    if (this._muted || !this.ctx || this.ctx.state !== 'running') return;
    const pitch = 270 * (0.95 + Math.random() * 0.1);
    this.note('sine', pitch, pitch * 1.6, 0.09, this.ctx.currentTime, 0.13);
    this.note('triangle', pitch * 2, pitch * 3.2, 0.012, this.ctx.currentTime, 0.08);
  }

  /** Second jump in the air: the same, a step higher and lighter */
  playDoubleJump(): void {
    if (this._muted || !this.ctx || this.ctx.state !== 'running') return;
    const pitch = 380 * (0.95 + Math.random() * 0.1);
    this.note('sine', pitch, pitch * 1.6, 0.075, this.ctx.currentTime, 0.12);
    this.note('triangle', pitch * 2, pitch * 3.2, 0.012, this.ctx.currentTime, 0.08);
  }

  /** Land: filtered white noise, 80ms */
  playLand(): void {
    if (this._muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 200;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    this.noise(now, 0.08).connect(filter).connect(gain).connect(this.fx);
  }

  /** Apple collect: two soft bell notes, the second higher. They climb with the combo. */
  playCoin(pitchMultiplier: number = 1): void {
    if (this._muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    this.note('triangle', A5 * pitchMultiplier, A5 * pitchMultiplier, 0.06, now, 0.08);
    this.note('triangle', D6 * pitchMultiplier, D6 * pitchMultiplier, 0.06, now + 0.06, 0.14);
  }

  /** Death: sawtooth sweep 400→100Hz + noise burst, 300ms */
  playDeath(): void {
    if (this._muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(400, now);
    osc.frequency.exponentialRampToValueAtTime(100, now + 0.3);
    oscGain.gain.setValueAtTime(0.15, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(oscGain).connect(this.fx);
    osc.start(now);
    osc.stop(now + 0.3);

    const noise = this.noise(now, 0.15);
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.08, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    noise.connect(noiseGain).connect(this.fx);
  }

  /** UI click: short sine pulse, 40ms */
  playClick(): void {
    // Also while the sound is still starting: the first click is what starts it
    if (this._muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 1000;
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain).connect(this.fx);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  /** Power-up collect: ascending major chord, 200ms */
  playPowerUp(): void {
    if (this._muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [D5, FS5, A5, D6];
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const start = now + i * 0.05;
      gain.gain.setValueAtTime(0.1, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.15);
      osc.connect(gain).connect(this.fx);
      osc.start(start);
      osc.stop(start + 0.15);
    });
  }

  /** Dhol beat: low thump for celebrations, 150ms */
  playDhol(): void {
    if (this._muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(100, now);
    osc.frequency.exponentialRampToValueAtTime(50, now + 0.15);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain).connect(this.fx);
    osc.start(now);
    osc.stop(now + 0.15);
    const osc2 = this.ctx.createOscillator();
    const gain2 = this.ctx.createGain();
    osc2.type = 'triangle';
    osc2.frequency.value = 200;
    gain2.gain.setValueAtTime(0.1, now);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc2.connect(gain2).connect(this.fx);
    osc2.start(now);
    osc2.stop(now + 0.05);
  }

  /** HRTC bus horn: two detuned sawtooth oscillators gliding 400→320Hz, 400ms */
  playBusHorn(): void {
    if (this._muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const gain1 = this.ctx.createGain();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(400, now);
    osc1.frequency.exponentialRampToValueAtTime(320, now + 0.4);
    gain1.gain.setValueAtTime(0.12, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc1.connect(gain1).connect(this.fx);
    osc1.start(now);
    osc1.stop(now + 0.4);

    const osc2 = this.ctx.createOscillator();
    const gain2 = this.ctx.createGain();
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(410, now);
    osc2.frequency.exponentialRampToValueAtTime(330, now + 0.4);
    gain2.gain.setValueAtTime(0.08, now);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc2.connect(gain2).connect(this.fx);
    osc2.start(now);
    osc2.stop(now + 0.4);
  }

  /** Revive: ascending healing arpeggio, 300ms */
  playRevive(): void {
    if (this._muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [D5, FS5, A5, D6];
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = now + i * 0.07;
      gain.gain.setValueAtTime(0.12, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.15);
      osc.connect(gain).connect(this.fx);
      osc.start(start);
      osc.stop(start + 0.15);
    });
  }

  /** Golden Monal: triumphant fanfare, 400ms */
  playGoldenMonal(): void {
    if (this._muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [D5, FS5, A5, D6];
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const start = now + i * 0.1;
      gain.gain.setValueAtTime(0.15, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
      osc.connect(gain).connect(this.fx);
      osc.start(start);
      osc.stop(start + 0.2);
    });
  }

  /** Hadimba Sprint: fast aggressive punch, 150ms */
  playSprint(): void {
    if (this._muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(200, now);
    osc.frequency.exponentialRampToValueAtTime(800, now + 0.1);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain).connect(this.fx);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  /** Bijli Lightning: sharp crackle, 100ms */
  playLightning(): void {
    if (this._muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const noise = this.noise(now, 0.1);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 3000;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    noise.connect(filter).connect(gain).connect(this.fx);
    // Sine blip
    const osc = this.ctx.createOscillator();
    const g2 = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 2000;
    g2.gain.setValueAtTime(0.08, now);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g2).connect(this.fx);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  /** Beas Healing: gentle descending chime, 250ms */
  playHealing(): void {
    if (this._muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [D6, A5, FS5, D5];
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = now + i * 0.06;
      gain.gain.setValueAtTime(0.1, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.12);
      osc.connect(gain).connect(this.fx);
      osc.start(start);
      osc.stop(start + 0.12);
    });
  }

  /** 500-point celebration: festive D major arpeggio + dhol hit */
  playCelebration(): void {
    if (this._muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [294, 370, 440, 587, 740];
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const start = now + i * 0.06;
      gain.gain.setValueAtTime(0.15, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.12);
      osc.connect(gain).connect(this.fx);
      osc.start(start);
      osc.stop(start + 0.12);
    });
    const dholStart = now + 0.3;
    const dholOsc = this.ctx.createOscillator();
    const dholGain = this.ctx.createGain();
    dholOsc.type = 'sine';
    dholOsc.frequency.setValueAtTime(90, dholStart);
    dholOsc.frequency.exponentialRampToValueAtTime(45, dholStart + 0.12);
    dholGain.gain.setValueAtTime(0.25, dholStart);
    dholGain.gain.exponentialRampToValueAtTime(0.001, dholStart + 0.12);
    dholOsc.connect(dholGain).connect(this.fx);
    dholOsc.start(dholStart);
    dholOsc.stop(dholStart + 0.12);
  }

  /** Starts the run's music from the top, with a different tune from the last run's. */
  startMusic(): void {
    if (!this.ctx) return;
    this.endMusic(0.1);
    const ctx = this.ctx;

    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = this._muted ? 0 : 1;
    this.musicGain.connect(ctx.destination);
    let music: NatiMusic;
    try {
      music = createNatiMusic(ctx, this.musicGain, this.musicSeed++);
    } catch {
      return; // A browser that cannot play it still gets the game
    }
    this.music = music;
    music.setZone(this.zone);
    this.setMusicIntensity(0);

    let bookedTo = 0;
    const book = (): void => {
      // While the context is stopped its clock stands still: nothing to book
      if (ctx.state !== 'running' || this._muted) return;
      // First note, or back after a pause: carry on from now instead of catching up
      if (bookedTo < ctx.currentTime) bookedTo = ctx.currentTime + 0.05;
      while (bookedTo < ctx.currentTime + MUSIC_AHEAD) {
        music.schedule(bookedTo, bookedTo + MUSIC_STEP);
        bookedTo += MUSIC_STEP;
      }
    };
    book();
    this.musicTimer = window.setInterval(book, 60);
  }

  /** 0 at the start of a run, 1 at top speed: the dance warms up with the runner. */
  setMusicIntensity(x: number): void {
    // Not from nothing: even the first bars have a beat to run to
    this.music?.setIntensity(0.25 + 0.75 * x);
  }

  /** Fades out the music and the sounds of the valley */
  stopMusic(): void {
    this.endMusic(0.4);
    this.stopAmbience();
    this.night = false; // the next run starts in daylight
  }

  private endMusic(fade: number): void {
    if (this.musicTimer !== null) clearInterval(this.musicTimer);
    this.musicTimer = null;
    this.music?.stop(fade);
    this.music = null;
    const gain = this.musicGain;
    this.musicGain = null;
    // Unplugged once silent: its echo would otherwise go on being worked out for ever
    if (gain) window.setTimeout(() => gain.disconnect(), fade * 1000 + 200);
  }

  // ─── AMBIENT SOUNDSCAPES ───

  /** Start zone-specific ambient audio loop */
  startAmbience(zone: number): void {
    this.zone = zone;
    this.music?.setZone(zone);
    if (!this.ctx) return;
    if (zone === this.currentAmbienceZone) return;
    this.stopAmbience();
    this.currentAmbienceZone = zone;

    this.ambienceGain = this.ctx.createGain();
    this.ambienceGain.gain.value = this._muted ? 0 : AMBIENCE_LEVEL;
    this.ambienceGain.connect(this.ctx.destination);

    switch (zone) {
      case 0: this.startKulluAmbience(); break;
      case 1: this.startShimlaAmbience(); break;
      case 2: this.startSpitiAmbience(); break;
    }
    if (this.night) this.startCrickets();
  }

  private startKulluAmbience(): void {
    if (!this.ctx || !this.ambienceGain) return;
    // Continuous filtered noise = rain sound
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 800;
    bp.Q.value = 0.5;
    const ng = this.ctx.createGain();
    ng.gain.value = 0.8;
    noise.connect(bp).connect(ng).connect(this.ambienceGain);
    noise.start();
    this.ambienceNoises.push(noise);
    this.ambienceNodes.push(bp, ng);

    // Wind gust — slow LFO modulating noise volume
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.3;
    lfoGain.gain.value = 0.3;
    lfo.connect(lfoGain).connect(ng.gain);
    lfo.start();
    this.ambienceOscs.push(lfo);
    this.ambienceNodes.push(lfoGain);
  }

  private startShimlaAmbience(): void {
    if (!this.ctx || !this.ambienceGain) return;
    // Wind through deodars — filtered noise
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 500;
    bp.Q.value = 0.8;
    const ng = this.ctx.createGain();
    ng.gain.value = 0.6;
    noise.connect(bp).connect(ng).connect(this.ambienceGain);
    noise.start();
    this.ambienceNoises.push(noise);
    this.ambienceNodes.push(bp, ng);
  }

  private startSpitiAmbience(): void {
    if (!this.ctx || !this.ambienceGain) return;
    // Thin mountain wind — high-pass noise
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2500;
    const ng = this.ctx.createGain();
    ng.gain.value = 0.4;
    noise.connect(hp).connect(ng).connect(this.ambienceGain);
    noise.start();
    this.ambienceNoises.push(noise);
    this.ambienceNodes.push(hp, ng);

    // Prayer bell chimes — periodic sine pulse
    this.ambienceInterval = window.setInterval(() => {
      // Only while the context runs: chimes scheduled on a stopped clock would all ring at once on resume.
      if (!this.ctx || !this.ambienceGain || this._muted || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const bell = this.ctx.createOscillator();
      const bg = this.ctx.createGain();
      bell.type = 'sine';
      bell.frequency.value = Math.random() < 0.5 ? A5 : D6; // in tune with the music
      bg.gain.setValueAtTime(0.001, now);
      bg.gain.exponentialRampToValueAtTime(0.3, now + 0.05);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
      bell.connect(bg).connect(this.ambienceGain!);
      bell.start(now);
      bell.stop(now + 1.5);
    }, 4000 + Math.random() * 3000);
  }

  /** Crickets come out at night, in every valley */
  updateAmbiencePhase(phase: 'day' | 'golden' | 'night'): void {
    const wasNight = this.night;
    this.night = phase === 'night';
    if (this.night && !wasNight) this.startCrickets();
  }

  private startCrickets(): void {
    if (!this.ctx || !this.ambienceGain) return;
    const cricket = this.ctx.createOscillator();
    const cGain = this.ctx.createGain();
    cricket.type = 'sine';
    cricket.frequency.value = 4000;
    cGain.gain.value = 0.04;
    // AM modulation for chirp pattern
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    mod.type = 'square';
    mod.frequency.value = 8;
    modGain.gain.value = 0.04;
    mod.connect(modGain).connect(cGain.gain);
    cricket.connect(cGain).connect(this.ambienceGain);
    cricket.start();
    mod.start();
    this.ambienceOscs.push(cricket, mod);
    this.ambienceNodes.push(cGain, modGain);
  }

  /** Stop all ambient audio */
  stopAmbience(): void {
    const gone = (this.ctx?.currentTime ?? 0) + 0.3;
    this.ambienceOscs.forEach(o => { try { o.stop(gone); } catch (_e) {} });
    this.ambienceNoises.forEach(n => { try { n.stop(gone); } catch (_e) {} });
    this.ambienceOscs = [];
    this.ambienceNoises = [];
    this.ambienceNodes = [];
    if (this.ambienceGain) {
      this.ambienceGain.gain.setTargetAtTime(0, this.ctx?.currentTime ?? 0, 0.06);
      this.ambienceGain = null;
    }
    if (this.ambienceInterval !== null) {
      clearInterval(this.ambienceInterval);
      this.ambienceInterval = null;
    }
    this.currentAmbienceZone = -1;
  }

  // ─── VOCAL SOUND EFFECTS (Formant Synthesis) ───

  /** Vocal cheer: short "oye!" exclamation for collectible pickups, 250ms */
  playVocalCheer(): void {
    if (!this.mayVoice() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const d = 0.25;
    // Fundamental — chest warmth
    const f0 = this.ctx.createOscillator();
    const g0 = this.ctx.createGain();
    f0.type = 'sine';
    f0.frequency.setValueAtTime(130, now);
    f0.frequency.exponentialRampToValueAtTime(160, now + d); // rising pitch = excitement
    g0.gain.setValueAtTime(0.08, now);
    g0.gain.exponentialRampToValueAtTime(0.001, now + d);
    f0.connect(g0).connect(this.fx);
    f0.start(now); f0.stop(now + d);
    // Formant 1 — "oh" vowel
    const f1 = this.ctx.createOscillator();
    const g1 = this.ctx.createGain();
    f1.type = 'sine';
    f1.frequency.setValueAtTime(800, now);
    f1.frequency.exponentialRampToValueAtTime(960, now + d);
    g1.gain.setValueAtTime(0.001, now);
    g1.gain.exponentialRampToValueAtTime(0.06, now + 0.03);
    g1.gain.exponentialRampToValueAtTime(0.001, now + d);
    f1.connect(g1).connect(this.fx);
    f1.start(now); f1.stop(now + d);
    // Formant 2 — brightness
    const f2 = this.ctx.createOscillator();
    const g2 = this.ctx.createGain();
    f2.type = 'sine';
    f2.frequency.value = 1400;
    g2.gain.setValueAtTime(0.001, now);
    g2.gain.exponentialRampToValueAtTime(0.03, now + 0.04);
    g2.gain.exponentialRampToValueAtTime(0.001, now + d);
    f2.connect(g2).connect(this.fx);
    f2.start(now); f2.stop(now + d);
  }

  /** Vocal whoop: excited rising sound for combos & milestones, 300ms */
  playVocalWhoop(): void {
    if (!this.mayVoice() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const d = 0.3;
    // Fundamental — strong rising sweep
    const f0 = this.ctx.createOscillator();
    const g0 = this.ctx.createGain();
    f0.type = 'triangle';
    f0.frequency.setValueAtTime(150, now);
    f0.frequency.exponentialRampToValueAtTime(250, now + d);
    g0.gain.setValueAtTime(0.1, now);
    g0.gain.setValueAtTime(0.08, now + d * 0.7);
    g0.gain.exponentialRampToValueAtTime(0.001, now + d);
    f0.connect(g0).connect(this.fx);
    f0.start(now); f0.stop(now + d);
    // Formant 1 — open vowel sweep
    const f1 = this.ctx.createOscillator();
    const g1 = this.ctx.createGain();
    f1.type = 'sine';
    f1.frequency.setValueAtTime(700, now);
    f1.frequency.exponentialRampToValueAtTime(1100, now + d);
    g1.gain.setValueAtTime(0.001, now);
    g1.gain.exponentialRampToValueAtTime(0.07, now + 0.04);
    g1.gain.exponentialRampToValueAtTime(0.001, now + d);
    f1.connect(g1).connect(this.fx);
    f1.start(now); f1.stop(now + d);
    // Formant 2 — high energy
    const f2 = this.ctx.createOscillator();
    const g2 = this.ctx.createGain();
    f2.type = 'sine';
    f2.frequency.setValueAtTime(1400, now);
    f2.frequency.exponentialRampToValueAtTime(1800, now + d);
    g2.gain.setValueAtTime(0.001, now);
    g2.gain.exponentialRampToValueAtTime(0.04, now + 0.05);
    g2.gain.exponentialRampToValueAtTime(0.001, now + d);
    f2.connect(g2).connect(this.fx);
    f2.start(now); f2.stop(now + d);
  }

  /** Vocal gasp: sharp inhale for near-miss dodges, 200ms */
  playVocalGasp(): void {
    if (!this.mayVoice() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const d = 0.2;
    // Breathy noise — inhale character
    const noise = this.noise(now, d);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3500;
    bp.Q.value = 1.5;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.exponentialRampToValueAtTime(0.08, now + 0.02); // sharp attack
    ng.gain.exponentialRampToValueAtTime(0.001, now + d);
    noise.connect(bp).connect(ng).connect(this.fx);
    // Subtle vocal cord hint
    const f0 = this.ctx.createOscillator();
    const g0 = this.ctx.createGain();
    f0.type = 'sine';
    f0.frequency.setValueAtTime(350, now);
    f0.frequency.exponentialRampToValueAtTime(250, now + d);
    g0.gain.setValueAtTime(0.001, now);
    g0.gain.exponentialRampToValueAtTime(0.04, now + 0.02);
    g0.gain.exponentialRampToValueAtTime(0.001, now + d);
    f0.connect(g0).connect(this.fx);
    f0.start(now); f0.stop(now + d);
  }

  /** Vocal grunt: low "ugh" for death/hits, 200ms */
  playVocalGrunt(): void {
    if (!this.mayVoice(true) || !this.ctx) return;
    const now = this.ctx.currentTime;
    const d = 0.2;
    // Guttural pitch drop
    const f0 = this.ctx.createOscillator();
    const g0 = this.ctx.createGain();
    f0.type = 'sawtooth';
    f0.frequency.setValueAtTime(110, now);
    f0.frequency.exponentialRampToValueAtTime(60, now + d * 0.7);
    g0.gain.setValueAtTime(0.001, now);
    g0.gain.exponentialRampToValueAtTime(0.1, now + 0.02);
    g0.gain.exponentialRampToValueAtTime(0.001, now + d);
    f0.connect(g0).connect(this.fx);
    f0.start(now); f0.stop(now + d);
    // Breath noise
    const noise = this.noise(now, d);
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2500;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.exponentialRampToValueAtTime(0.05, now + 0.02);
    ng.gain.exponentialRampToValueAtTime(0.001, now + d);
    noise.connect(hp).connect(ng).connect(this.fx);
  }

  /** Vocal triumph: two-syllable "woo-hoo!" for rare/special events, 400ms */
  playVocalTriumph(): void {
    if (!this.mayVoice(true) || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Syllable 1: "woo" (0-150ms)
    const s1f0 = this.ctx.createOscillator();
    const s1g0 = this.ctx.createGain();
    s1f0.type = 'triangle';
    s1f0.frequency.setValueAtTime(150, now);
    s1f0.frequency.exponentialRampToValueAtTime(180, now + 0.12);
    s1g0.gain.setValueAtTime(0.001, now);
    s1g0.gain.exponentialRampToValueAtTime(0.09, now + 0.02);
    s1g0.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    s1f0.connect(s1g0).connect(this.fx);
    s1f0.start(now); s1f0.stop(now + 0.14);

    const s1f1 = this.ctx.createOscillator();
    const s1g1 = this.ctx.createGain();
    s1f1.type = 'sine';
    s1f1.frequency.value = 700;
    s1g1.gain.setValueAtTime(0.001, now);
    s1g1.gain.exponentialRampToValueAtTime(0.05, now + 0.03);
    s1g1.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    s1f1.connect(s1g1).connect(this.fx);
    s1f1.start(now); s1f1.stop(now + 0.14);

    // Syllable 2: "hoo!" (200-400ms) — higher, rising
    const s2Start = now + 0.18;
    const s2f0 = this.ctx.createOscillator();
    const s2g0 = this.ctx.createGain();
    s2f0.type = 'triangle';
    s2f0.frequency.setValueAtTime(200, s2Start);
    s2f0.frequency.exponentialRampToValueAtTime(280, s2Start + 0.2);
    s2g0.gain.setValueAtTime(0.001, s2Start);
    s2g0.gain.exponentialRampToValueAtTime(0.1, s2Start + 0.02);
    s2g0.gain.exponentialRampToValueAtTime(0.001, s2Start + 0.22);
    s2f0.connect(s2g0).connect(this.fx);
    s2f0.start(s2Start); s2f0.stop(s2Start + 0.22);

    const s2f1 = this.ctx.createOscillator();
    const s2g1 = this.ctx.createGain();
    s2f1.type = 'sine';
    s2f1.frequency.setValueAtTime(900, s2Start);
    s2f1.frequency.exponentialRampToValueAtTime(1200, s2Start + 0.2);
    s2g1.gain.setValueAtTime(0.001, s2Start);
    s2g1.gain.exponentialRampToValueAtTime(0.06, s2Start + 0.03);
    s2g1.gain.exponentialRampToValueAtTime(0.001, s2Start + 0.22);
    s2f1.connect(s2g1).connect(this.fx);
    s2f1.start(s2Start); s2f1.stop(s2Start + 0.22);
  }

  /** Vocal hmm: contemplative sound for power-up activation, 300ms */
  playVocalHmm(): void {
    if (!this.mayVoice() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const d = 0.3;
    // Fundamental — steady hum
    const f0 = this.ctx.createOscillator();
    const g0 = this.ctx.createGain();
    f0.type = 'sine';
    f0.frequency.value = 120;
    g0.gain.setValueAtTime(0.001, now);
    g0.gain.exponentialRampToValueAtTime(0.07, now + 0.04);
    g0.gain.setValueAtTime(0.06, now + d * 0.7);
    g0.gain.exponentialRampToValueAtTime(0.001, now + d);
    f0.connect(g0).connect(this.fx);
    f0.start(now); f0.stop(now + d);
    // Nasal formant — "mm" → opening "oh"
    const f1 = this.ctx.createOscillator();
    const g1 = this.ctx.createGain();
    f1.type = 'sine';
    f1.frequency.setValueAtTime(500, now);
    f1.frequency.exponentialRampToValueAtTime(750, now + d); // nasal → open
    g1.gain.setValueAtTime(0.001, now);
    g1.gain.exponentialRampToValueAtTime(0.04, now + 0.05);
    g1.gain.exponentialRampToValueAtTime(0.001, now + d);
    f1.connect(g1).connect(this.fx);
    f1.start(now); f1.stop(now + d);
  }

  /** Vocal start yell: energetic "ha!" for game start, 350ms */
  playVocalStartYell(): void {
    if (!this.mayVoice() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const d = 0.35;
    // Fundamental — strong chest tone
    const f0 = this.ctx.createOscillator();
    const g0 = this.ctx.createGain();
    f0.type = 'triangle';
    f0.frequency.value = 140;
    g0.gain.setValueAtTime(0.001, now);
    g0.gain.exponentialRampToValueAtTime(0.1, now + 0.02); // explosive attack
    g0.gain.setValueAtTime(0.08, now + d * 0.5);
    g0.gain.exponentialRampToValueAtTime(0.001, now + d);
    f0.connect(g0).connect(this.fx);
    f0.start(now); f0.stop(now + d);
    // Open "ah" formant
    const f1 = this.ctx.createOscillator();
    const g1 = this.ctx.createGain();
    f1.type = 'sine';
    f1.frequency.value = 1000;
    g1.gain.setValueAtTime(0.001, now);
    g1.gain.exponentialRampToValueAtTime(0.06, now + 0.03);
    g1.gain.setValueAtTime(0.04, now + d * 0.5);
    g1.gain.exponentialRampToValueAtTime(0.001, now + d);
    f1.connect(g1).connect(this.fx);
    f1.start(now); f1.stop(now + d);
    // Projection harmonic
    const f2 = this.ctx.createOscillator();
    const g2 = this.ctx.createGain();
    f2.type = 'sine';
    f2.frequency.value = 2000;
    g2.gain.setValueAtTime(0.001, now);
    g2.gain.exponentialRampToValueAtTime(0.03, now + 0.03);
    g2.gain.exponentialRampToValueAtTime(0.001, now + d);
    f2.connect(g2).connect(this.fx);
    f2.start(now); f2.stop(now + d);
  }

  /** Vocal sad sigh: deflated "aww" for game over, 350ms */
  playVocalSadSigh(): void {
    if (!this.mayVoice(true) || !this.ctx) return;
    const now = this.ctx.currentTime;
    const d = 0.35;
    // Fundamental — falling pitch = deflation
    const f0 = this.ctx.createOscillator();
    const g0 = this.ctx.createGain();
    f0.type = 'sine';
    f0.frequency.setValueAtTime(130, now);
    f0.frequency.exponentialRampToValueAtTime(90, now + d);
    g0.gain.setValueAtTime(0.001, now);
    g0.gain.exponentialRampToValueAtTime(0.07, now + 0.05); // soft attack
    g0.gain.exponentialRampToValueAtTime(0.001, now + d);
    f0.connect(g0).connect(this.fx);
    f0.start(now); f0.stop(now + d);
    // Closing vowel — "aw" to "oh"
    const f1 = this.ctx.createOscillator();
    const g1 = this.ctx.createGain();
    f1.type = 'sine';
    f1.frequency.setValueAtTime(700, now);
    f1.frequency.exponentialRampToValueAtTime(500, now + d);
    g1.gain.setValueAtTime(0.001, now);
    g1.gain.exponentialRampToValueAtTime(0.04, now + 0.05);
    g1.gain.exponentialRampToValueAtTime(0.001, now + d);
    f1.connect(g1).connect(this.fx);
    f1.start(now); f1.stop(now + d);
  }

  /** Update music + ambience volume based on mute state */
  updateMusicVolume(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.musicGain?.gain.setValueAtTime(this._muted ? 0 : 1, now);
    this.ambienceGain?.gain.setValueAtTime(this._muted ? 0 : AMBIENCE_LEVEL, now);
  }
}

export const SoundGenerator = new SoundGeneratorClass();
