export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.volume = 0.5;
    this.active = false;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();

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
      this.engineGain.connect(this.master);
      this.engineOsc.start();
    }
    this.active = true;
  }

  stopAll() {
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

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  updateEngine(throttle, playing) {
    if (!this.engineOsc || !this.engineGain || !this.ctx) return;
    if (!playing || !this.active) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
      return;
    }
    this.engineOsc.frequency.setTargetAtTime(55 + throttle * 115, this.ctx.currentTime, 0.08);
    this.engineGain.gain.setTargetAtTime(0.08 + throttle * 0.12, this.ctx.currentTime, 0.08);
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
    osc.connect(g); g.connect(this.master);
    osc.start(); osc.stop(this.ctx.currentTime + dur + 0.02);
  }

  playCannon() { this.playTone(230, 75, 0.06, 'square', 0.11); }
  playMissile() { this.playTone(460, 120, 0.35, 'sawtooth', 0.16); }
  playLock() { this.playTone(980, 1080, 0.09, 'sine', 0.08); }
  playFlare() { this.playTone(620, 220, 0.2, 'triangle', 0.14); }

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
    noise.connect(filter); filter.connect(g); g.connect(this.master);
    noise.start();
  }
}
