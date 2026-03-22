const MUTE_KEY = 'hillrun-muted';

class SoundGeneratorClass {
  private ctx: AudioContext | null = null;
  private _muted: boolean = false;
  private musicInterval: number | null = null;
  private musicGain: GainNode | null = null;
  private droneOsc: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;

  init(): void {
    this.ctx = new AudioContext();
    this._muted = localStorage.getItem(MUTE_KEY) === '1';
  }

  get muted(): boolean {
    return this._muted;
  }

  toggleMute(): boolean {
    this._muted = !this._muted;
    localStorage.setItem(MUTE_KEY, this._muted ? '1' : '0');
    this.updateMusicVolume();
    return this._muted;
  }

  /** Resume AudioContext after user interaction (browser autoplay policy) */
  resume(): void {
    if (this.ctx?.state === 'suspended') {
      this.ctx.resume();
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

    const playBar = () => {
      if (!this.ctx || !this.musicGain) return;
      const now = this.ctx.currentTime;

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

  /** Stop background music */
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
  }

  /** Update music volume based on mute state */
  updateMusicVolume(): void {
    if (this.ctx) {
      if (this.musicGain) {
        this.musicGain.gain.setValueAtTime(this._muted ? 0 : 0.04, this.ctx.currentTime);
      }
      if (this.droneGain) {
        this.droneGain.gain.setValueAtTime(this._muted ? 0 : 0.015, this.ctx.currentTime);
      }
    }
  }
}

export const SoundGenerator = new SoundGeneratorClass();
