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

  /** 500-point celebration: festive D major arpeggio + dhol hit */
  playCelebration(): void {
    if (this._muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    // D-F#-A-D(high)-F# ascending arpeggio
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
    // Dhol hit at the end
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

  /** Start background music: Nati-inspired Himachali folk melody with dhol rhythm and drone */
  startMusic(): void {
    if (!this.ctx) return;
    this.stopMusic();

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this._muted ? 0 : 0.06;
    this.musicGain.connect(this.ctx.destination);

    // Start tanpura-like drone on D3 (147Hz) for folk grounding
    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.value = this._muted ? 0 : 0.02;
    this.droneGain.connect(this.ctx.destination);
    this.droneOsc = this.ctx.createOscillator();
    this.droneOsc.type = 'sine';
    this.droneOsc.frequency.value = 147; // D3
    this.droneOsc.connect(this.droneGain);
    this.droneOsc.start();

    // Nati-inspired melody using D major pentatonic: D4=294, F#4=370, G4=392, A4=440, B4=494, D5=587
    // 16-note call-and-response pattern
    const melody = [
      294, 440, 494, 440, 392, 370, 392, 440,   // Call: D-A-B-A-G-F#-G-A
      494, 440, 392, 440, 587, 494, 440, 392,    // Response: B-A-G-A-D5-B-A-G
    ];
    const noteLength = 0.3;
    const barLength = melody.length * noteLength; // 4.8s per bar

    const playBar = () => {
      if (!this.ctx || !this.musicGain) return;
      const now = this.ctx.currentTime;

      // Main melody voice (triangle — flute-like)
      melody.forEach((freq, i) => {
        const osc = this.ctx!.createOscillator();
        const noteGain = this.ctx!.createGain();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        const start = now + i * noteLength;
        noteGain.gain.setValueAtTime(1, start);
        noteGain.gain.exponentialRampToValueAtTime(0.3, start + noteLength * 0.8);
        noteGain.gain.exponentialRampToValueAtTime(0.001, start + noteLength);
        osc.connect(noteGain).connect(this.musicGain!);
        osc.start(start);
        osc.stop(start + noteLength);
      });

      // Chorus voice (detuned +4Hz for warmth, 40% volume)
      melody.forEach((freq, i) => {
        const osc = this.ctx!.createOscillator();
        const noteGain = this.ctx!.createGain();
        osc.type = 'triangle';
        osc.frequency.value = freq + 4; // slight detune
        const start = now + i * noteLength;
        noteGain.gain.setValueAtTime(0.4, start);
        noteGain.gain.exponentialRampToValueAtTime(0.12, start + noteLength * 0.8);
        noteGain.gain.exponentialRampToValueAtTime(0.001, start + noteLength);
        osc.connect(noteGain).connect(this.musicGain!);
        osc.start(start);
        osc.stop(start + noteLength);
      });

      // Nati-style dhol rhythm pattern
      for (let i = 0; i < 8; i++) {
        const beatTime = now + i * noteLength * 2; // quarter note beats

        // Low "dha" on beats 1 & 3 (every other quarter note)
        if (i % 2 === 0) {
          const dha = this.ctx!.createOscillator();
          const dhaGain = this.ctx!.createGain();
          dha.type = 'sine';
          dha.frequency.setValueAtTime(80, beatTime);
          dha.frequency.exponentialRampToValueAtTime(60, beatTime + 0.12);
          dhaGain.gain.setValueAtTime(0.6, beatTime);
          dhaGain.gain.exponentialRampToValueAtTime(0.001, beatTime + 0.12);
          dha.connect(dhaGain).connect(this.musicGain!);
          dha.start(beatTime);
          dha.stop(beatTime + 0.12);
        }

        // High "ti" on beats 2 & 4 (offbeats)
        if (i % 2 === 1) {
          const ti = this.ctx!.createOscillator();
          const tiGain = this.ctx!.createGain();
          ti.type = 'triangle';
          ti.frequency.value = 180;
          tiGain.gain.setValueAtTime(0.3, beatTime);
          tiGain.gain.exponentialRampToValueAtTime(0.001, beatTime + 0.06);
          ti.connect(tiGain).connect(this.musicGain!);
          ti.start(beatTime);
          ti.stop(beatTime + 0.06);
        }
      }

      // Pickup "ti-ta" before next bar (anticipation bounce)
      const pickupTime = now + barLength - noteLength * 0.5;
      for (let p = 0; p < 2; p++) {
        const pickup = this.ctx!.createOscillator();
        const pGain = this.ctx!.createGain();
        pickup.type = 'triangle';
        pickup.frequency.value = 220;
        const pStart = pickupTime + p * 0.08;
        pGain.gain.setValueAtTime(0.2, pStart);
        pGain.gain.exponentialRampToValueAtTime(0.001, pStart + 0.04);
        pickup.connect(pGain).connect(this.musicGain!);
        pickup.start(pStart);
        pickup.stop(pStart + 0.04);
      }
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
    // Stop drone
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
        this.musicGain.gain.setValueAtTime(this._muted ? 0 : 0.06, this.ctx.currentTime);
      }
      if (this.droneGain) {
        this.droneGain.gain.setValueAtTime(this._muted ? 0 : 0.02, this.ctx.currentTime);
      }
    }
  }
}

export const SoundGenerator = new SoundGeneratorClass();
