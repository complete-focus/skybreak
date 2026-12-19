export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxGain = null;
    this.musicGain = null;
    this.engineOsc = null;
    this.engineGain = null;

    this.volume = 0.5;
    this.musicVolume = 0.35;
    this.musicEnabled = true;
    this.musicPlaying = false;
    this.musicTimer = null;
    this.chordStep = 0;
    this.active = false;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 1;
      this.master.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.volume;
      this.sfxGain.connect(this.master);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0;
      this.musicGain.connect(this.master);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  init() {
    this.ensureContext();
    if (!this.engineOsc) {
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 60;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 260;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(filter);
      filter.connect(this.engineGain);
      this.engineGain.connect(this.sfxGain);
      this.engineOsc.start();
    }
    this.active = true;
  }

  stopEngineSound() {
    this.active = false;
    if (this.engineGain && this.ctx) {
      this.engineGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.engineGain.gain.setValueAtTime(0, this.ctx.currentTime);
    }
    if (this.engineOsc) {
      try { this.engineOsc.stop(); } catch {}
      this.engineOsc.disconnect();
      this.engineOsc = null;
      this.engineGain = null;
    }
  }

  stopAll() {
    this.stopEngineSound();
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.04);
    }
  }

  setMusicVolume(v) {
    this.musicVolume = Math.max(0, Math.min(1, v));
    if (this.musicGain && this.ctx && this.musicPlaying && this.musicEnabled) {
      this.musicGain.gain.setTargetAtTime(this.musicVolume * 0.42, this.ctx.currentTime, 0.12);
    }
  }

  setMusicEnabled(enabled) {
    this.musicEnabled = Boolean(enabled);
    if (!this.musicEnabled) {
      this.stopMenuMusic();
    } else if (this.ctx && !this.active) {
      this.startMenuMusic();
    }
  }

  startMenuMusic() {
    if (!this.musicEnabled) return;
    this.ensureContext();
    if (this.musicPlaying) return;
    this.musicPlaying = true;
    this.musicGain.gain.cancelScheduledValues(this.ctx.currentTime);
    this.musicGain.gain.setTargetAtTime(this.musicVolume * 0.42, this.ctx.currentTime, 0.4);

    // Subtle tactical aviation pad progression: Dm9 -> Bbmaj7 -> Gm7 -> A7sus4
    const chords = [
      [146.83, 220.00, 261.63, 329.63],
      [116.54, 174.61, 220.00, 293.66],
      [98.00, 146.83, 174.61, 233.08],
      [110.00, 164.81, 196.00, 293.66]
    ];
    const bassNotes = [73.42, 58.27, 49.00, 55.00];

    const playBar = () => {
      if (!this.musicPlaying || !this.ctx || !this.musicEnabled) return;
      const now = this.ctx.currentTime;
      const idx = this.chordStep % chords.length;
      const chord = chords[idx];
      const barDur = 4.4;

      // Filtered warm pad
      const padFilter = this.ctx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.setValueAtTime(520, now);
      padFilter.frequency.linearRampToValueAtTime(880, now + 2.1);
      padFilter.frequency.linearRampToValueAtTime(480, now + barDur);
      padFilter.connect(this.musicGain);

      chord.forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = i % 2 === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.value = freq;
        osc.detune.value = (i - 1.5) * 4;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.055, now + 1.1);
        g.gain.setValueAtTime(0.055, now + barDur - 1.2);
        g.gain.exponentialRampToValueAtTime(0.0001, now + barDur + 0.35);
        osc.connect(g);
        g.connect(padFilter);
        osc.start(now);
        osc.stop(now + barDur + 0.45);
      });

      // Soft pulsing sub-bass
      const bassFreq = bassNotes[idx];
      for (let b = 0; b < 4; b++) {
        const bt = now + b * 1.1;
        const bo = this.ctx.createOscillator();
        const bg = this.ctx.createGain();
        bo.type = 'sine';
        bo.frequency.value = bassFreq;
        bg.gain.setValueAtTime(0.0001, bt);
        bg.gain.linearRampToValueAtTime(0.14, bt + 0.08);
        bg.gain.exponentialRampToValueAtTime(0.0001, bt + 0.95);
        bo.connect(bg);
        bg.connect(this.musicGain);
        bo.start(bt);
        bo.stop(bt + 1.0);
      }

      // Sparse telemetry chime motif
      const arpNotes = [chord[2] * 2, chord[3] * 2, chord[1] * 2, chord[2] * 2];
      arpNotes.forEach((f, step) => {
        const nt = now + 0.55 + step * 1.1;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = f;
        g.gain.setValueAtTime(0.0001, nt);
        g.gain.linearRampToValueAtTime(0.025, nt + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, nt + 0.72);
        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(nt);
        osc.stop(nt + 0.76);
      });

      this.chordStep++;
    };

    playBar();
    this.musicTimer = setInterval(playBar, 4400);
  }

  stopMenuMusic() {
    this.musicPlaying = false;
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.musicGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25);
    }
  }

  updateEngine(throttle, playing) {
    if (!this.engineOsc || !this.engineGain || !this.ctx) return;
    if (!playing || !this.active) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
      return;
    }
    this.engineOsc.frequency.setTargetAtTime(55 + throttle * 115, this.ctx.currentTime, 0.08);
    this.engineGain.gain.setTargetAtTime(0.075 + throttle * 0.115, this.ctx.currentTime, 0.08);
  }

  playTone(freqStart, freqEnd, dur, type = 'square', vol = 0.12) {
    if (!this.ctx || !this.active) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(freqEnd, this.ctx.currentTime + dur);
    g.gain.setValueAtTime(vol, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start();
    osc.stop(this.ctx.currentTime + dur + 0.02);
  }

  playClick() {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(420, this.ctx.currentTime + 0.04);
    g.gain.setValueAtTime(0.06, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.045);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.05);
  }

  playCannon() { this.playTone(230, 75, 0.06, 'square', 0.11); }
  playMissile() { this.playTone(460, 120, 0.35, 'sawtooth', 0.16); }
  playLock() { this.playTone(980, 1080, 0.09, 'sine', 0.08); }
  playFlare() { this.playTone(620, 220, 0.2, 'triangle', 0.14); }
  playRing() { this.playTone(520, 980, 0.18, 'sine', 0.12); }

  playExplosion() {
    if (!this.ctx || !this.active) return;
    const len = this.ctx.sampleRate * 0.45;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.35, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.45);
    noise.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    noise.start();
  }
}
