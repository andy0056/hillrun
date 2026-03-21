const MUTE_KEY = 'hillrun-muted';

class SoundGeneratorClass {
  private ctx: AudioContext | null = null;
  private _muted: boolean = false;
  private musicInterval: number | null = null;
  private musicGain: GainNode | null = null;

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

  /** Apple collect: two ascending square tones (major 3rd), 140ms. pitchMultiplier shifts pitch for combos. */
  playCoin(pitchMultiplier: number = 1): void {
    if (this._muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const baseFreq1 = 880 * pitchMultiplier;
    const baseFreq2 = 1100 * pitchMultiplier;

    // First tone
    const osc1 = this.ctx.createOscillator();
    const gain1 = this.ctx.createGain();
    osc1.type = 'square';
    osc1.frequency.value = baseFreq1;
    gain1.gain.setValueAtTime(0.12, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc1.connect(gain1).connect(this.ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.06);

    // Second tone (higher)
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

    // Descending sweep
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

    // Noise burst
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
    const notes = [523, 659, 784]; // C5, E5, G5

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
    const notes = [523, 659, 784, 1047]; // C5, E5, G5, C6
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
    // Low frequency thump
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
    // Higher attack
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

  /** Start background music: pentatonic folk melody loop (D-E-G-A-B) */
  startMusic(): void {
    if (!this.ctx) return;
    this.stopMusic();

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this._muted ? 0 : 0.06;
    this.musicGain.connect(this.ctx.destination);

    // Pentatonic scale: D4=294, E4=330, G4=392, A4=440, B4=494
    const scale = [294, 330, 392, 440, 494];
    // Simple 8-note melody pattern (indices into scale)
    const melody = [0, 2, 3, 4, 3, 2, 0, 1];
    const noteLength = 0.3; // seconds per note
    const barLength = melody.length * noteLength; // 2.4s per bar

    const playBar = () => {
      if (!this.ctx || !this.musicGain) return;
      const now = this.ctx.currentTime;
      melody.forEach((noteIdx, i) => {
        const osc = this.ctx!.createOscillator();
        const noteGain = this.ctx!.createGain();
        osc.type = 'triangle'; // flute-like
        osc.frequency.value = scale[noteIdx];
        const start = now + i * noteLength;
        noteGain.gain.setValueAtTime(1, start);
        noteGain.gain.exponentialRampToValueAtTime(0.3, start + noteLength * 0.8);
        noteGain.gain.exponentialRampToValueAtTime(0.001, start + noteLength);
        osc.connect(noteGain).connect(this.musicGain!);
        osc.start(start);
        osc.stop(start + noteLength);
      });

      // Dhol rhythm: thump on beats 1, 3, 5, 7
      for (let i = 0; i < 4; i++) {
        const osc = this.ctx.createOscillator();
        const beatGain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 80;
        const start = now + i * noteLength * 2;
        beatGain.gain.setValueAtTime(0.5, start);
        beatGain.gain.exponentialRampToValueAtTime(0.001, start + 0.1);
        osc.connect(beatGain).connect(this.musicGain!);
        osc.start(start);
        osc.stop(start + 0.1);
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
  }

  /** Update music volume based on mute state */
  updateMusicVolume(): void {
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setValueAtTime(this._muted ? 0 : 0.06, this.ctx.currentTime);
    }
  }
}

export const SoundGenerator = new SoundGeneratorClass();
