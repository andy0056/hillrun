const MUTE_KEY = 'hillrun-muted';

class SoundGeneratorClass {
  private ctx: AudioContext | null = null;
  private _muted: boolean = false;
  private musicInterval: number | null = null;
  private musicGain: GainNode | null = null;
  private droneOsc: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null; // A2 fifth drone
  private droneGain: GainNode | null = null;

  // Tempo modulation
  private currentNoteLength: number = 0.3;
  private playBarFn: (() => void) | null = null;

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
   * Start background music: Sirmouri Nati-style folk music
   * - Shehnai melody (sawtooth → lowpass filter for nasal/reedy tone)
   * - D Mixolydian pentatonic scale with pitch slides (meend)
   * - 8-beat dhol cycle: DHA-ge-DHA-ge-DHA-ti-na-DHA
   * - Nagara accents on beats 1 & 5
   * - Tanpura drone (D3 + A2)
   * - Harmony voice (fifth above) on response phrase only
   */
  startMusic(): void {
    if (!this.ctx) return;
    this.stopMusic();

    // Master gain for all music elements
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this._muted ? 0 : 0.07;
    this.musicGain.connect(this.ctx.destination);

    // Tanpura drone: D3 (Sa) + A2 (Pa) — authentic folk grounding
    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.value = this._muted ? 0 : 0.025;
    this.droneGain.connect(this.ctx.destination);

    this.droneOsc = this.ctx.createOscillator();
    this.droneOsc.type = 'sine';
    this.droneOsc.frequency.value = 147; // D3
    this.droneOsc.connect(this.droneGain);
    this.droneOsc.start();

    this.droneOsc2 = this.ctx.createOscillator();
    this.droneOsc2.type = 'sine';
    this.droneOsc2.frequency.value = 110; // A2 (fifth below)
    const droneGain2 = this.ctx.createGain();
    droneGain2.gain.value = this._muted ? 0 : 0.012;
    droneGain2.connect(this.ctx.destination);
    this.droneOsc2.connect(droneGain2);
    this.droneOsc2.start();

    // D Mixolydian pentatonic: D4, E4, F#4, A4, C5 (flat 7th gives folk/modal quality)
    // 16-note melody: call (solo shehnai) then response (with harmony)
    const melody = [
      // Phrase 1 — Call (ascending, opens up):
      294, 330, 370, 440,   // D-E-F#-A (rising)
      440, 370, 330, 294,   // A-F#-E-D (falling back)
      // Phrase 2 — Response (starts high, resolves):
      523, 440, 370, 440,   // C5-A-F#-A (descending hook)
      330, 294, 330, 370,   // E-D-E-F# (gentle resolution)
    ];

    // Pitch slide targets (meend ornaments) — slide INTO these notes from below
    // Index → slide from (lower note) to reach target. -1 means no slide.
    const slideFrom = [
      -1, 294, 330, 370,    // slide E←D, F#←E, A←F#
      -1, 440, 370, 330,    // slide F#←A, E←F#, D←E
      -1, 523, 440, 370,    // slide A←C5, F#←A, A←F#
      -1, 330, 294, 330,    // slide D←E, E←D, F#←E
    ];

    this.currentNoteLength = 0.3;

    const playBar = () => {
      if (!this.ctx || !this.musicGain) return;
      const now = this.ctx.currentTime;
      const nl = this.currentNoteLength;
      const barLen = melody.length * nl;

      // === SHEHNAI MELODY (sawtooth → lowpass = nasal reedy tone) ===
      melody.forEach((freq, i) => {
        const osc = this.ctx!.createOscillator();
        const noteGain = this.ctx!.createGain();
        const filter = this.ctx!.createBiquadFilter();

        osc.type = 'sawtooth';
        filter.type = 'lowpass';
        filter.frequency.value = 2000; // shehnai-like cutoff
        filter.Q.value = 2; // slight resonance for nasal quality

        const start = now + i * nl;

        // Pitch slide (meend) — start from lower note and glide up
        if (slideFrom[i] > 0) {
          osc.frequency.setValueAtTime(slideFrom[i], start);
          osc.frequency.exponentialRampToValueAtTime(freq, start + nl * 0.12);
        } else {
          osc.frequency.setValueAtTime(freq, start);
        }

        // Longer sustain, gentler decay (shehnai notes bleed)
        noteGain.gain.setValueAtTime(1.0, start);
        noteGain.gain.setValueAtTime(0.8, start + nl * 0.6);
        noteGain.gain.exponentialRampToValueAtTime(0.001, start + nl * 0.98);

        osc.connect(filter).connect(noteGain).connect(this.musicGain!);
        osc.start(start);
        osc.stop(start + nl);
      });

      // === HARMONY VOICE — fifth above, response phrase only (notes 8-15) ===
      for (let i = 8; i < 16; i++) {
        const freq = melody[i] * 1.5; // perfect fifth above
        const osc = this.ctx!.createOscillator();
        const noteGain = this.ctx!.createGain();
        const filter = this.ctx!.createBiquadFilter();

        osc.type = 'sawtooth';
        filter.type = 'lowpass';
        filter.frequency.value = 1800;
        filter.Q.value = 1.5;

        const start = now + i * nl;
        osc.frequency.setValueAtTime(freq, start);

        // Softer — 20% volume
        noteGain.gain.setValueAtTime(0.2, start);
        noteGain.gain.exponentialRampToValueAtTime(0.001, start + nl * 0.9);

        osc.connect(filter).connect(noteGain).connect(this.musicGain!);
        osc.start(start);
        osc.stop(start + nl);
      }

      // === DHOL — 8-beat Sirmouri Nati cycle: DHA-ge-DHA-ge-DHA-ti-na-DHA ===
      const dholPattern: Array<{ type: 'dha' | 'ge' | 'ti' | 'na'; beat: number }> = [
        { type: 'dha', beat: 0 },  // Beat 1 — strong
        { type: 'ge',  beat: 1 },  // Beat 2 — ghost
        { type: 'dha', beat: 2 },  // Beat 3 — strong
        { type: 'ge',  beat: 3 },  // Beat 4 — ghost
        { type: 'dha', beat: 4 },  // Beat 5 — strong
        { type: 'ti',  beat: 5 },  // Beat 6 — open snap
        { type: 'na',  beat: 6 },  // Beat 7 — closed snap
        { type: 'dha', beat: 7 },  // Beat 8 — strong pickup
      ];

      // Each dhol beat = 2 melody notes apart (quarter note = 2 × noteLength)
      // 8 beats × 2nl = 16nl = full bar. Perfect alignment.
      dholPattern.forEach(({ type, beat }) => {
        const beatTime = now + beat * nl * 2;

        if (type === 'dha') {
          // Low powerful sweep 70→50Hz
          const osc = this.ctx!.createOscillator();
          const g = this.ctx!.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(70, beatTime);
          osc.frequency.exponentialRampToValueAtTime(50, beatTime + 0.15);
          g.gain.setValueAtTime(0.7, beatTime);
          g.gain.exponentialRampToValueAtTime(0.001, beatTime + 0.15);
          osc.connect(g).connect(this.musicGain!);
          osc.start(beatTime);
          osc.stop(beatTime + 0.15);
        } else if (type === 'ge') {
          // Ghost note — very soft, short
          const osc = this.ctx!.createOscillator();
          const g = this.ctx!.createGain();
          osc.type = 'sine';
          osc.frequency.value = 60;
          g.gain.setValueAtTime(0.15, beatTime);
          g.gain.exponentialRampToValueAtTime(0.001, beatTime + 0.05);
          osc.connect(g).connect(this.musicGain!);
          osc.start(beatTime);
          osc.stop(beatTime + 0.05);
        } else if (type === 'ti') {
          // Open snap — mid frequency
          const osc = this.ctx!.createOscillator();
          const g = this.ctx!.createGain();
          osc.type = 'triangle';
          osc.frequency.value = 150;
          g.gain.setValueAtTime(0.3, beatTime);
          g.gain.exponentialRampToValueAtTime(0.001, beatTime + 0.04);
          osc.connect(g).connect(this.musicGain!);
          osc.start(beatTime);
          osc.stop(beatTime + 0.04);
        } else if (type === 'na') {
          // Closed snap — higher, tighter
          const osc = this.ctx!.createOscillator();
          const g = this.ctx!.createGain();
          osc.type = 'triangle';
          osc.frequency.value = 200;
          g.gain.setValueAtTime(0.25, beatTime);
          g.gain.exponentialRampToValueAtTime(0.001, beatTime + 0.03);
          osc.connect(g).connect(this.musicGain!);
          osc.start(beatTime);
          osc.stop(beatTime + 0.03);
        }
      });

      // === NAGARA (complement kettledrum) — beats 1 & 5 only ===
      [0, 4].forEach(beat => {
        const beatTime = now + beat * nl * 2;
        const osc = this.ctx!.createOscillator();
        const g = this.ctx!.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(250, beatTime);
        osc.frequency.exponentialRampToValueAtTime(200, beatTime + 0.03);
        g.gain.setValueAtTime(0.2, beatTime);
        g.gain.exponentialRampToValueAtTime(0.001, beatTime + 0.03);
        osc.connect(g).connect(this.musicGain!);
        osc.start(beatTime);
        osc.stop(beatTime + 0.03);
      });

      // === PICKUP "ti-ta" before next bar ===
      const pickupTime = now + barLen - nl * 0.5;
      for (let p = 0; p < 2; p++) {
        const pickup = this.ctx!.createOscillator();
        const pGain = this.ctx!.createGain();
        pickup.type = 'triangle';
        pickup.frequency.value = 220;
        const pStart = pickupTime + p * 0.07;
        pGain.gain.setValueAtTime(0.2, pStart);
        pGain.gain.exponentialRampToValueAtTime(0.001, pStart + 0.035);
        pickup.connect(pGain).connect(this.musicGain!);
        pickup.start(pStart);
        pickup.stop(pStart + 0.035);
      }
    };

    this.playBarFn = playBar;
    playBar();
    const barLength = melody.length * this.currentNoteLength;
    this.musicInterval = window.setInterval(playBar, barLength * 1000);
  }

  /** Adjust music tempo based on game speed — Sirmouri Nati accelerates as energy builds */
  setMusicTempo(gameSpeed: number): void {
    if (!this.ctx || !this.musicGain || !this.playBarFn) return;

    // Map game speed 200→500 to noteLength 0.3→0.22
    const t = Math.min(Math.max((gameSpeed - 200) / 300, 0), 1);
    const newNoteLength = 0.3 - t * 0.08;

    // Only restart if tempo changed meaningfully (>5ms difference)
    if (Math.abs(newNoteLength - this.currentNoteLength) < 0.005) return;

    this.currentNoteLength = newNoteLength;

    // Restart interval with new timing
    if (this.musicInterval !== null) {
      clearInterval(this.musicInterval);
    }
    const barLength = 16 * this.currentNoteLength;
    this.playBarFn();
    this.musicInterval = window.setInterval(this.playBarFn, barLength * 1000);
  }

  /** Stop background music */
  stopMusic(): void {
    if (this.musicInterval !== null) {
      clearInterval(this.musicInterval);
      this.musicInterval = null;
    }
    this.playBarFn = null;
    if (this.musicGain) {
      this.musicGain.gain.setValueAtTime(0, this.ctx?.currentTime || 0);
      this.musicGain = null;
    }
    // Stop drones
    if (this.droneOsc) {
      try { this.droneOsc.stop(); } catch (_e) { /* already stopped */ }
      this.droneOsc = null;
    }
    if (this.droneOsc2) {
      try { this.droneOsc2.stop(); } catch (_e) { /* already stopped */ }
      this.droneOsc2 = null;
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
        this.musicGain.gain.setValueAtTime(this._muted ? 0 : 0.07, this.ctx.currentTime);
      }
      if (this.droneGain) {
        this.droneGain.gain.setValueAtTime(this._muted ? 0 : 0.025, this.ctx.currentTime);
      }
    }
  }
}

export const SoundGenerator = new SoundGeneratorClass();
