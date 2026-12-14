import { storage } from './SafeStorage';

const MUTE_KEY = 'hillrun-muted';

class SoundGeneratorClass {
  private ctx: AudioContext | null = null;
  private _muted: boolean = false;
  private musicInterval: number | null = null;
  private musicGain: GainNode | null = null;
  private droneOsc: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;

  // Ambient soundscape state
  private ambienceGain: GainNode | null = null;
  private ambienceNodes: AudioNode[] = [];
  private ambienceOscs: OscillatorNode[] = [];
  private ambienceNoises: AudioBufferSourceNode[] = [];
  private ambienceInterval: number | null = null;
  private currentAmbienceZone: number = -1;
  private currentAmbiencePhase: string = '';

  private resumeListenersBound: boolean = false;

  /** Never throws. With no usable AudioContext, ctx stays null and every method below is a no-op. */
  init(): void {
    if (!this.ctx) this.ctx = this.createContext();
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

  /** Jump: square wave sweep 300Hz → 600Hz, 120ms */
  playJump(): void {
    if (this._muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(300, now);
    osc.frequency.exponentialRampToValueAtTime(600, now + 0.12);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  /** Land: filtered white noise, 80ms */
  playLand(): void {
    if (this._muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.08);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 200;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    noise.connect(filter).connect(gain).connect(this.ctx.destination);
    noise.start(now);
    noise.stop(now + 0.08);
  }

  /** Apple collect: two ascending square tones (major 3rd), 140ms */
  playCoin(pitchMultiplier: number = 1): void {
    if (this._muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const baseFreq1 = 880 * pitchMultiplier;
    const baseFreq2 = 1100 * pitchMultiplier;

    const osc1 = this.ctx.createOscillator();
    const gain1 = this.ctx.createGain();
    osc1.type = 'square';
    osc1.frequency.value = baseFreq1;
    gain1.gain.setValueAtTime(0.12, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc1.connect(gain1).connect(this.ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.06);

    const osc2 = this.ctx.createOscillator();
    const gain2 = this.ctx.createGain();
    osc2.type = 'square';
    osc2.frequency.value = baseFreq2;
    gain2.gain.setValueAtTime(0.12, now + 0.07);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc2.connect(gain2).connect(this.ctx.destination);
    osc2.start(now + 0.07);
    osc2.stop(now + 0.14);
  }

  /** Death: sawtooth sweep 400→100Hz + noise burst, 300ms */
  playDeath(): void {
    if (this._muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(400, now);
    osc.frequency.exponentialRampToValueAtTime(100, now + 0.3);
    oscGain.gain.setValueAtTime(0.15, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(oscGain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);

    const bufferSize = Math.floor(this.ctx.sampleRate * 0.15);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.08, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    noise.connect(noiseGain).connect(this.ctx.destination);
    noise.start(now);
    noise.stop(now + 0.15);
  }

  /** Speed milestone: 3-note ascending arpeggio C-E-G, triangle wave, 240ms */
  playMilestone(): void {
    if (this._muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [523, 659, 784];

    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const start = now + i * 0.08;
      gain.gain.setValueAtTime(0.12, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.08);
      osc.connect(gain).connect(this.ctx!.destination);
      osc.start(start);
      osc.stop(start + 0.08);
    });
  }

  /** UI click: short sine pulse, 40ms */
  playClick(): void {
    if (this._muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 1000;
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  /** Power-up collect: ascending major chord, 200ms */
  playPowerUp(): void {
    if (this._muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [523, 659, 784, 1047];
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const start = now + i * 0.05;
      gain.gain.setValueAtTime(0.1, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.15);
      osc.connect(gain).connect(this.ctx!.destination);
      osc.start(start);
      osc.stop(start + 0.15);
    });
  }

  /** Dhol beat: low thump for celebrations, 150ms */
  playDhol(): void {
    if (this._muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(100, now);
    osc.frequency.exponentialRampToValueAtTime(50, now + 0.15);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
    const osc2 = this.ctx.createOscillator();
    const gain2 = this.ctx.createGain();
    osc2.type = 'triangle';
    osc2.frequency.value = 200;
    gain2.gain.setValueAtTime(0.1, now);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc2.connect(gain2).connect(this.ctx.destination);
    osc2.start(now);
    osc2.stop(now + 0.05);
  }

  /** HRTC bus horn: two detuned sawtooth oscillators gliding 400→320Hz, 400ms */
  playBusHorn(): void {
    if (this._muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const gain1 = this.ctx.createGain();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(400, now);
    osc1.frequency.exponentialRampToValueAtTime(320, now + 0.4);
    gain1.gain.setValueAtTime(0.12, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc1.connect(gain1).connect(this.ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.4);

    const osc2 = this.ctx.createOscillator();
    const gain2 = this.ctx.createGain();
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(410, now);
    osc2.frequency.exponentialRampToValueAtTime(330, now + 0.4);
    gain2.gain.setValueAtTime(0.08, now);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc2.connect(gain2).connect(this.ctx.destination);
    osc2.start(now);
    osc2.stop(now + 0.4);
  }

  /** Revive: ascending healing arpeggio, 300ms */
  playRevive(): void {
    if (this._muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [523, 659, 784, 1047];
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = now + i * 0.07;
      gain.gain.setValueAtTime(0.12, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.15);
      osc.connect(gain).connect(this.ctx!.destination);
      osc.start(start);
      osc.stop(start + 0.15);
    });
  }

  /** Golden Monal: triumphant fanfare, 400ms */
  playGoldenMonal(): void {
    if (this._muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [523, 659, 784, 1047];
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const start = now + i * 0.1;
      gain.gain.setValueAtTime(0.15, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
      osc.connect(gain).connect(this.ctx!.destination);
      osc.start(start);
      osc.stop(start + 0.2);
    });
  }

  /** Hadimba Sprint: fast aggressive punch, 150ms */
  playSprint(): void {
    if (this._muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(200, now);
    osc.frequency.exponentialRampToValueAtTime(800, now + 0.1);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  /** Bijli Lightning: sharp crackle, 100ms */
  playLightning(): void {
    if (this._muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.1);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 3000;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    noise.connect(filter).connect(gain).connect(this.ctx.destination);
    noise.start(now);
    noise.stop(now + 0.1);
    // Sine blip
    const osc = this.ctx.createOscillator();
    const g2 = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 2000;
    g2.gain.setValueAtTime(0.08, now);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g2).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  /** Beas Healing: gentle descending chime, 250ms */
  playHealing(): void {
    if (this._muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [1047, 784, 659, 523];
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = now + i * 0.06;
      gain.gain.setValueAtTime(0.1, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.12);
      osc.connect(gain).connect(this.ctx!.destination);
      osc.start(start);
      osc.stop(start + 0.12);
    });
  }

  /** 500-point celebration: festive D major arpeggio + dhol hit */
  playCelebration(): void {
    if (this._muted || !this.ctx) return;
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
      osc.connect(gain).connect(this.ctx!.destination);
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
    dholOsc.connect(dholGain).connect(this.ctx.destination);
    dholOsc.start(dholStart);
    dholOsc.stop(dholStart + 0.12);
  }

  /**
   * Start background music: gentle Sirmouri folk melody
   * - Pure sine wave melody (warm, not harsh)
   * - D Mixolydian pentatonic scale
   * - Soft rhythmic heartbeat pulse (not pounding dhol)
   * - Quiet D3 drone for folk grounding
   * - 8 notes × 0.5s = 4s per phrase, fixed tempo
   */
  startMusic(): void {
    if (!this.ctx) return;
    this.stopMusic();

    // Master gain — quiet, truly background level
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this._muted ? 0 : 0.04;
    this.musicGain.connect(this.ctx.destination);

    // Soft D3 drone (147Hz) — gentle folk grounding
    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.value = this._muted ? 0 : 0.015;
    this.droneGain.connect(this.ctx.destination);

    this.droneOsc = this.ctx.createOscillator();
    this.droneOsc.type = 'sine';
    this.droneOsc.frequency.value = 147; // D3
    this.droneOsc.connect(this.droneGain);
    this.droneOsc.start();

    // D Mixolydian pentatonic: D4(294), E4(330), F#4(370), A4(440), C5(523)
    // 8-note gentle arc — rises, lingers, settles back
    const melody = [
      294, 370, 440, 370,   // D - F# - A - F#  (gentle rise and back)
      330, 294, 330, 370,   // E - D - E - F#    (settle and resolve)
    ];
    const noteLength = 0.5; // half-second notes — flowing, not choppy
    const barLength = melody.length * noteLength; // 4.0s per phrase

    // Audio-clock time of the last bar scheduled (-1 before the first).
    let lastBarAt = -1;

    const playBar = () => {
      if (!this.ctx || !this.musicGain) return;
      const now = this.ctx.currentTime;
      // This interval keeps ticking while the context is stopped (tab in the background) and its
      // clock stands still, so every bar scheduled then would play at once on resume. The first
      // bar is exempt: it is what starts the music the moment a locked context wakes up.
      if (lastBarAt >= 0 && (this.ctx.state !== 'running' || now === lastBarAt)) return;
      lastBarAt = now;

      // === MELODY — pure sine wave, warm and gentle ===
      melody.forEach((freq, i) => {
        const osc = this.ctx!.createOscillator();
        const noteGain = this.ctx!.createGain();

        osc.type = 'sine'; // warmest, purest tone
        osc.frequency.value = freq;

        const start = now + i * noteLength;

        // Smooth legato envelope — sustain then gentle fade
        noteGain.gain.setValueAtTime(0.001, start);
        noteGain.gain.exponentialRampToValueAtTime(1.0, start + 0.04); // soft attack
        noteGain.gain.setValueAtTime(0.8, start + noteLength * 0.7);  // sustain
        noteGain.gain.exponentialRampToValueAtTime(0.001, start + noteLength * 0.98); // gentle release

        osc.connect(noteGain).connect(this.musicGain!);
        osc.start(start);
        osc.stop(start + noteLength);
      });

      // === GENTLE PULSE — soft heartbeat on beats 1 & 5 ===
      [0, 4].forEach(beat => {
        const beatTime = now + beat * noteLength;
        const osc = this.ctx!.createOscillator();
        const g = this.ctx!.createGain();
        osc.type = 'sine';
        osc.frequency.value = 100;
        g.gain.setValueAtTime(0.15, beatTime);
        g.gain.exponentialRampToValueAtTime(0.001, beatTime + 0.08);
        osc.connect(g).connect(this.musicGain!);
        osc.start(beatTime);
        osc.stop(beatTime + 0.08);
      });
    };

    playBar();
    this.musicInterval = window.setInterval(playBar, barLength * 1000);
  }

  /** Stop background music + ambience */
  stopMusic(): void {
    if (this.musicInterval !== null) {
      clearInterval(this.musicInterval);
      this.musicInterval = null;
    }
    if (this.musicGain) {
      this.musicGain.gain.setValueAtTime(0, this.ctx?.currentTime || 0);
      this.musicGain = null;
    }
    if (this.droneOsc) {
      try { this.droneOsc.stop(); } catch (_e) { /* already stopped */ }
      this.droneOsc = null;
    }
    if (this.droneGain) {
      this.droneGain.gain.setValueAtTime(0, this.ctx?.currentTime || 0);
      this.droneGain = null;
    }
    this.stopAmbience();
  }

  // ─── AMBIENT SOUNDSCAPES ───

  /** Start zone-specific ambient audio loop */
  startAmbience(zone: number): void {
    if (!this.ctx) return;
    if (zone === this.currentAmbienceZone) return;
    this.stopAmbience();
    this.currentAmbienceZone = zone;

    this.ambienceGain = this.ctx.createGain();
    this.ambienceGain.gain.value = this._muted ? 0 : 0.025;
    this.ambienceGain.connect(this.ctx.destination);

    switch (zone) {
      case 0: this.startKulluAmbience(); break;
      case 1: this.startShimlaAmbience(); break;
      case 2: this.startSpitiAmbience(); break;
    }
  }

  private startKulluAmbience(): void {
    if (!this.ctx || !this.ambienceGain) return;
    // Continuous filtered noise = rain sound
    const bufSize = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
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
    const bufSize = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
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

    // Distant foghorn — low sine drone
    const horn = this.ctx.createOscillator();
    const hg = this.ctx.createGain();
    horn.type = 'sine';
    horn.frequency.value = 80;
    hg.gain.value = 0.15;
    horn.connect(hg).connect(this.ambienceGain);
    horn.start();
    this.ambienceOscs.push(horn);
    this.ambienceNodes.push(hg);
  }

  private startSpitiAmbience(): void {
    if (!this.ctx || !this.ambienceGain) return;
    // Thin mountain wind — high-pass noise
    const bufSize = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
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
      bell.frequency.value = 800 + Math.random() * 200;
      bg.gain.setValueAtTime(0.001, now);
      bg.gain.exponentialRampToValueAtTime(0.3, now + 0.05);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
      bell.connect(bg).connect(this.ambienceGain!);
      bell.start(now);
      bell.stop(now + 1.5);
    }, 4000 + Math.random() * 3000);
  }

  /** Update ambience for day phase (add crickets at night, warm pad at golden hour) */
  updateAmbiencePhase(phase: 'day' | 'golden' | 'night'): void {
    if (!this.ctx || !this.ambienceGain || phase === this.currentAmbiencePhase) return;
    this.currentAmbiencePhase = phase;

    if (phase === 'night') {
      // Cricket chirps — fast modulated square wave
      const cricket = this.ctx.createOscillator();
      const cGain = this.ctx.createGain();
      cricket.type = 'square';
      cricket.frequency.value = 4000;
      cGain.gain.value = 0.05;
      // AM modulation for chirp pattern
      const mod = this.ctx.createOscillator();
      const modGain = this.ctx.createGain();
      mod.type = 'square';
      mod.frequency.value = 8;
      modGain.gain.value = 0.05;
      mod.connect(modGain).connect(cGain.gain);
      cricket.connect(cGain).connect(this.ambienceGain);
      cricket.start();
      mod.start();
      this.ambienceOscs.push(cricket, mod);
      this.ambienceNodes.push(cGain, modGain);
    } else if (phase === 'golden') {
      // Warm sine pad — fifth interval
      const pad1 = this.ctx.createOscillator();
      const pad2 = this.ctx.createOscillator();
      const pg = this.ctx.createGain();
      pad1.type = 'sine';
      pad1.frequency.value = 220;
      pad2.type = 'sine';
      pad2.frequency.value = 330;
      pg.gain.value = 0.1;
      pad1.connect(pg);
      pad2.connect(pg);
      pg.connect(this.ambienceGain);
      pad1.start();
      pad2.start();
      this.ambienceOscs.push(pad1, pad2);
      this.ambienceNodes.push(pg);
    }
  }

  /** Stop all ambient audio */
  stopAmbience(): void {
    this.ambienceOscs.forEach(o => { try { o.stop(); } catch (_e) {} });
    this.ambienceNoises.forEach(n => { try { n.stop(); } catch (_e) {} });
    this.ambienceOscs = [];
    this.ambienceNoises = [];
    this.ambienceNodes = [];
    if (this.ambienceGain) {
      this.ambienceGain.gain.setValueAtTime(0, this.ctx?.currentTime || 0);
      this.ambienceGain = null;
    }
    if (this.ambienceInterval !== null) {
      clearInterval(this.ambienceInterval);
      this.ambienceInterval = null;
    }
    this.currentAmbienceZone = -1;
    this.currentAmbiencePhase = '';
  }

  // ─── VOCAL SOUND EFFECTS (Formant Synthesis) ───

  /** Vocal cheer: short "oye!" exclamation for collectible pickups, 250ms */
  playVocalCheer(): void {
    if (this._muted || !this.ctx) return;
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
    f0.connect(g0).connect(this.ctx.destination);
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
    f1.connect(g1).connect(this.ctx.destination);
    f1.start(now); f1.stop(now + d);
    // Formant 2 — brightness
    const f2 = this.ctx.createOscillator();
    const g2 = this.ctx.createGain();
    f2.type = 'sine';
    f2.frequency.value = 1400;
    g2.gain.setValueAtTime(0.001, now);
    g2.gain.exponentialRampToValueAtTime(0.03, now + 0.04);
    g2.gain.exponentialRampToValueAtTime(0.001, now + d);
    f2.connect(g2).connect(this.ctx.destination);
    f2.start(now); f2.stop(now + d);
  }

  /** Vocal whoop: excited rising sound for combos & milestones, 300ms */
  playVocalWhoop(): void {
    if (this._muted || !this.ctx) return;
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
    f0.connect(g0).connect(this.ctx.destination);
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
    f1.connect(g1).connect(this.ctx.destination);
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
    f2.connect(g2).connect(this.ctx.destination);
    f2.start(now); f2.stop(now + d);
  }

  /** Vocal gasp: sharp inhale for near-miss dodges, 200ms */
  playVocalGasp(): void {
    if (this._muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const d = 0.2;
    // Breathy noise — inhale character
    const bufSize = Math.floor(this.ctx.sampleRate * d);
    const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3500;
    bp.Q.value = 1.5;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.exponentialRampToValueAtTime(0.08, now + 0.02); // sharp attack
    ng.gain.exponentialRampToValueAtTime(0.001, now + d);
    noise.connect(bp).connect(ng).connect(this.ctx.destination);
    noise.start(now); noise.stop(now + d);
    // Subtle vocal cord hint
    const f0 = this.ctx.createOscillator();
    const g0 = this.ctx.createGain();
    f0.type = 'sine';
    f0.frequency.setValueAtTime(350, now);
    f0.frequency.exponentialRampToValueAtTime(250, now + d);
    g0.gain.setValueAtTime(0.001, now);
    g0.gain.exponentialRampToValueAtTime(0.04, now + 0.02);
    g0.gain.exponentialRampToValueAtTime(0.001, now + d);
    f0.connect(g0).connect(this.ctx.destination);
    f0.start(now); f0.stop(now + d);
  }

  /** Vocal grunt: low "ugh" for death/hits, 200ms */
  playVocalGrunt(): void {
    if (this._muted || !this.ctx) return;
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
    f0.connect(g0).connect(this.ctx.destination);
    f0.start(now); f0.stop(now + d);
    // Breath noise
    const bufSize = Math.floor(this.ctx.sampleRate * d);
    const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2500;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.exponentialRampToValueAtTime(0.05, now + 0.02);
    ng.gain.exponentialRampToValueAtTime(0.001, now + d);
    noise.connect(hp).connect(ng).connect(this.ctx.destination);
    noise.start(now); noise.stop(now + d);
  }

  /** Vocal triumph: two-syllable "woo-hoo!" for rare/special events, 400ms */
  playVocalTriumph(): void {
    if (this._muted || !this.ctx) return;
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
    s1f0.connect(s1g0).connect(this.ctx.destination);
    s1f0.start(now); s1f0.stop(now + 0.14);

    const s1f1 = this.ctx.createOscillator();
    const s1g1 = this.ctx.createGain();
    s1f1.type = 'sine';
    s1f1.frequency.value = 700;
    s1g1.gain.setValueAtTime(0.001, now);
    s1g1.gain.exponentialRampToValueAtTime(0.05, now + 0.03);
    s1g1.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    s1f1.connect(s1g1).connect(this.ctx.destination);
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
    s2f0.connect(s2g0).connect(this.ctx.destination);
    s2f0.start(s2Start); s2f0.stop(s2Start + 0.22);

    const s2f1 = this.ctx.createOscillator();
    const s2g1 = this.ctx.createGain();
    s2f1.type = 'sine';
    s2f1.frequency.setValueAtTime(900, s2Start);
    s2f1.frequency.exponentialRampToValueAtTime(1200, s2Start + 0.2);
    s2g1.gain.setValueAtTime(0.001, s2Start);
    s2g1.gain.exponentialRampToValueAtTime(0.06, s2Start + 0.03);
    s2g1.gain.exponentialRampToValueAtTime(0.001, s2Start + 0.22);
    s2f1.connect(s2g1).connect(this.ctx.destination);
    s2f1.start(s2Start); s2f1.stop(s2Start + 0.22);
  }

  /** Vocal hmm: contemplative sound for power-up activation, 300ms */
  playVocalHmm(): void {
    if (this._muted || !this.ctx) return;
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
    f0.connect(g0).connect(this.ctx.destination);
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
    f1.connect(g1).connect(this.ctx.destination);
    f1.start(now); f1.stop(now + d);
  }

  /** Vocal start yell: energetic "ha!" for game start, 350ms */
  playVocalStartYell(): void {
    if (this._muted || !this.ctx) return;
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
    f0.connect(g0).connect(this.ctx.destination);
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
    f1.connect(g1).connect(this.ctx.destination);
    f1.start(now); f1.stop(now + d);
    // Projection harmonic
    const f2 = this.ctx.createOscillator();
    const g2 = this.ctx.createGain();
    f2.type = 'sine';
    f2.frequency.value = 2000;
    g2.gain.setValueAtTime(0.001, now);
    g2.gain.exponentialRampToValueAtTime(0.03, now + 0.03);
    g2.gain.exponentialRampToValueAtTime(0.001, now + d);
    f2.connect(g2).connect(this.ctx.destination);
    f2.start(now); f2.stop(now + d);
  }

  /** Vocal sad sigh: deflated "aww" for game over, 350ms */
  playVocalSadSigh(): void {
    if (this._muted || !this.ctx) return;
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
    f0.connect(g0).connect(this.ctx.destination);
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
    f1.connect(g1).connect(this.ctx.destination);
    f1.start(now); f1.stop(now + d);
  }

  /** Update music + ambience volume based on mute state */
  updateMusicVolume(): void {
    if (this.ctx) {
      if (this.musicGain) {
        this.musicGain.gain.setValueAtTime(this._muted ? 0 : 0.04, this.ctx.currentTime);
      }
      if (this.droneGain) {
        this.droneGain.gain.setValueAtTime(this._muted ? 0 : 0.015, this.ctx.currentTime);
      }
      if (this.ambienceGain) {
        this.ambienceGain.gain.setValueAtTime(this._muted ? 0 : 0.025, this.ctx.currentTime);
      }
    }
  }
}

export const SoundGenerator = new SoundGeneratorClass();
