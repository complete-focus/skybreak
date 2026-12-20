const midiToFreq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

// Scale / chord data (MIDI note numbers)
const TRACKS = {
  menu: {
    bpm: 104,
    drums: false,
    padGain: 0.11,
    bassGain: 0.08,
    arpGain: 0.045,
    leadGain: 0,
    chords: [
      [50, 57, 62, 65], // Dm
      [46, 53, 58, 62], // Bb
      [43, 50, 55, 58], // Gm
      [45, 52, 57, 64]  // A7sus/A
    ],
    bass: [38, 34, 31, 33],
    lead: []
  },

  dogfight: {
    bpm: 144,
    drums: true,
    doubleKick: true,
    padGain: 0.09,
    bassGain: 0.19,
    arpGain: 0.06,
    leadGain: 0.11,
    leadType: 'sawtooth',
    leadFilter: 2400,
    chords: [
      [50, 57, 62, 65], // Dm
      [46, 53, 58, 62], // Bb
      [48, 55, 60, 64], // C
      [50, 57, 62, 65], // Dm
      [50, 57, 62, 65], // Dm
      [53, 60, 65, 69], // F
      [43, 50, 55, 58], // Gm
      [45, 52, 57, 61]  // A
    ],
    bass: [38, 34, 36, 38, 38, 41, 31, 33],
    // 16th-step lead motif indexed across 8 bars (128 steps); null = rest
    lead: [
      74, null, 74, null, 77, null, 76, 74, null, 69, null, 74, null, 76, 77, null,
      79, null, 77, null, 74, null, 70, null, 74, null, null, 72, 70, null, 69, null,
      72, null, 76, null, 79, null, 76, 72, null, 67, null, 72, null, 74, 76, null,
      74, null, null, 74, 77, null, 76, null, 74, null, 69, null, 69, 72, 74, null,
      74, null, 77, null, 81, null, 79, 77, null, 74, null, 77, null, 79, 81, null,
      81, null, 81, null, 84, null, 81, null, 79, null, 77, null, 76, null, 74, null,
      79, null, 77, null, 74, null, 70, null, 74, null, 77, null, 79, null, 82, null,
      81, null, 79, null, 76, null, 73, null, 69, null, 73, null, 76, 79, 81, null
    ]
  },

  air_superiority: {
    bpm: 136,
    drums: true,
    doubleKick: false,
    padGain: 0.11,
    bassGain: 0.17,
    arpGain: 0.065,
    leadGain: 0.115,
    leadType: 'sawtooth',
    leadFilter: 2700,
    chords: [
      [52, 59, 64, 67], // Em
      [48, 55, 60, 64], // C
      [50, 57, 62, 66], // D
      [47, 54, 59, 62], // Bm
      [52, 59, 64, 67], // Em
      [48, 55, 60, 64], // C
      [55, 62, 67, 71], // G
      [50, 57, 62, 66]  // D
    ],
    bass: [40, 36, 38, 35, 40, 36, 43, 38],
    lead: [
      76, null, null, 76, 79, null, 78, null, 76, null, 71, null, 74, null, 76, null,
      79, null, null, 76, 72, null, 76, null, 79, null, 81, null, 79, null, 76, null,
      78, null, null, 78, 81, null, 79, null, 78, null, 74, null, 78, null, 81, null,
      83, null, 81, null, 79, null, 78, null, 74, null, null, 71, 74, null, 76, null,
      76, null, 79, null, 83, null, 81, 79, null, 76, null, 79, null, 83, null, null,
      84, null, 83, null, 79, null, 76, null, 72, null, 76, null, 79, null, 84, null,
      83, null, null, 83, 86, null, 83, null, 79, null, 83, null, 86, null, 88, null,
      86, null, 81, null, 78, null, 81, null, 86, null, 81, null, 78, 76, 74, null
    ]
  },

  survival: {
    bpm: 150,
    drums: true,
    doubleKick: true,
    padGain: 0.08,
    bassGain: 0.21,
    arpGain: 0.055,
    leadGain: 0.11,
    leadType: 'square',
    leadFilter: 1750,
    chords: [
      [48, 55, 60, 63], // Cm
      [48, 55, 60, 63], // Cm
      [44, 51, 56, 60], // Ab
      [46, 53, 58, 62], // Bb
      [48, 55, 60, 63], // Cm
      [41, 48, 53, 56], // Fm
      [44, 51, 56, 60], // Ab
      [43, 50, 55, 59]  // G
    ],
    bass: [36, 36, 32, 34, 36, 29, 32, 31],
    lead: [
      72, null, 72, 75, null, 74, null, 72, 67, null, 72, null, 75, 74, 72, null,
      72, null, 72, 75, null, 79, null, 77, 75, null, 74, null, 72, null, 67, null,
      75, null, 75, 79, null, 77, null, 75, 72, null, 68, null, 72, null, 75, null,
      77, null, 74, null, 70, null, 74, null, 77, null, 79, null, 77, 75, 74, null,
      79, null, 79, 82, null, 80, null, 79, 75, null, 72, null, 75, null, 79, null,
      80, null, 77, null, 72, null, 77, null, 80, null, 79, null, 77, null, 75, null,
      75, null, 79, null, 84, null, 82, null, 80, null, 79, null, 75, null, 72, null,
      79, null, 74, null, 71, null, 74, null, 79, null, 83, null, 83, 82, 79, null
    ]
  },

  escort: {
    bpm: 132,
    drums: true,
    doubleKick: false,
    padGain: 0.12,
    bassGain: 0.16,
    arpGain: 0.06,
    leadGain: 0.1,
    leadType: 'sawtooth',
    leadFilter: 2200,
    chords: [
      [50, 57, 62, 66], // D
      [47, 54, 59, 62], // Bm
      [43, 50, 55, 59], // G
      [45, 52, 57, 61]  // A
    ],
    bass: [38, 35, 31, 33],
    lead: [
      74, null, 78, null, 81, null, null, 78, 76, null, 74, null, 78, null, 81, null,
      83, null, 81, null, 78, null, 74, null, 71, null, 74, null, 78, null, 74, null,
      79, null, 83, null, 86, null, 83, null, 79, null, 74, null, 79, null, 83, null,
      81, null, null, 78, 76, null, 73, null, 69, null, 73, null, 76, 78, 81, null
    ]
  },

  patrol: {
    bpm: 122,
    drums: true,
    doubleKick: false,
    padGain: 0.11,
    bassGain: 0.13,
    arpGain: 0.075,
    leadGain: 0.07,
    leadType: 'triangle',
    leadFilter: 2600,
    chords: [
      [57, 60, 64, 67], // Am7
      [53, 57, 60, 64], // Fmaj7
      [48, 52, 55, 59], // Cmaj7
      [55, 59, 62, 66]  // Gmaj7
    ],
    bass: [33, 41, 36, 31],
    lead: [
      72, null, 76, null, 79, null, 76, null, 74, null, 72, null, 69, null, null, null,
      69, null, 72, null, 76, null, 72, null, 74, null, 76, null, 79, null, null, null,
      76, null, 79, null, 84, null, 83, null, 79, null, 76, null, 72, null, null, null,
      74, null, 79, null, 78, null, 74, null, 71, null, 74, null, 76, null, null, null
    ]
  },

  free_flight: {
    bpm: 84,
    drums: false,
    padGain: 0.13,
    bassGain: 0.06,
    arpGain: 0.045,
    leadGain: 0,
    chords: [
      [48, 55, 59, 62, 64], // Cmaj9
      [45, 52, 55, 59, 60], // Am9
      [41, 48, 52, 57],     // Fmaj7
      [43, 50, 55, 59, 64]  // G6
    ],
    bass: [36, 33, 29, 31],
    lead: []
  }
};

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.musicGain = null;
    this.engineGain = null;
    this.compressor = null;
    this.noiseBuffer = null;

    this.sfxVolume = 0.7;
    this.musicVolume = 0.4;
    this.musicMuted = false;

    this.musicMode = null;
    this.musicTimer = null;
    this.nextNoteTime = 0;
    this.stepIndex = 0;

    this.engineNodes = null;
    this.lastWarningAt = 0;
    this.lastGunAt = 0;
    this.lastHoverAt = 0;
  }

  init() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;

    this.ctx = new AC();
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 4;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.18;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.92;

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.sfxVolume;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicMuted ? 0 : this.musicVolume;

    this.sfxGain.connect(this.compressor);
    this.engineGain.connect(this.compressor);
    this.musicGain.connect(this.compressor);
    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    // Reusable white noise buffer (2s)
    const sampleRate = this.ctx.sampleRate;
    const len = sampleRate * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, len, sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    return this.ctx;
  }

  ensureContext() {
    if (!this.ctx) this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.musicMode && !this.musicTimer && !this.musicMuted) {
      this._startScheduler();
    }
    return this.ctx;
  }

  setVolume(val) {
    this.sfxVolume = Math.max(0, Math.min(1, Number(val) || 0));
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.03);
    }
  }

  setMusicVolume(val) {
    this.musicVolume = Math.max(0, Math.min(1, Number(val) || 0));
    if (this.musicGain && this.ctx && !this.musicMuted) {
      this.musicGain.gain.setTargetAtTime(this.musicVolume, this.ctx.currentTime, 0.04);
    }
  }

  toggleMusicMute() {
    this.musicMuted = !this.musicMuted;
    if (this.musicGain && this.ctx) {
      const target = this.musicMuted ? 0 : this.musicVolume;
      this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.06);
    }
    if (!this.musicMuted && this.musicMode && !this.musicTimer && this.ctx) {
      this._startScheduler();
    }
    return this.musicMuted;
  }

  // =========================================================
  // PROCEDURAL MUSIC SCHEDULER
  // =========================================================
  startMenuMusic() {
    this.stopEngine();
    this._switchTrack('menu');
  }

  startGameMusic(spMode = 'dogfight') {
    const map = {
      dogfight: 'dogfight',
      air_superiority: 'air_superiority',
      survival: 'survival',
      escort: 'escort',
      patrol: 'patrol',
      free_flight: 'free_flight',
      public: 'air_superiority'
    };
    this._switchTrack(map[spMode] || 'dogfight');
  }

  playModeMusic(mode) {
    this.startGameMusic(mode);
  }

  _switchTrack(trackKey) {
    const next = TRACKS[trackKey] ? trackKey : 'menu';
    if (this.musicMode === next && this.musicTimer) return;
    this.musicMode = next;
    this.stepIndex = 0;

    if (!this.ctx) {
      this.init();
    }
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (this.musicGain) {
      const target = this.musicMuted ? 0 : this.musicVolume;
      this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
    }
    this._startScheduler();
  }

  _startScheduler() {
    if (this.musicTimer) clearInterval(this.musicTimer);
    if (!this.ctx) return;
    this.nextNoteTime = this.ctx.currentTime + 0.06;
    this.musicTimer = setInterval(() => this._schedulerTick(), 30);
  }

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    this.musicMode = null;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }
  }

  _schedulerTick() {
    if (!this.ctx || !this.musicMode || this.ctx.state !== 'running') return;
    const track = TRACKS[this.musicMode] || TRACKS.menu;
    const stepDur = 60 / track.bpm / 4; // 16th note

    // Prevent stacked burst after background tab or GC stall
    if (this.ctx.currentTime - this.nextNoteTime > 0.3) {
      this.nextNoteTime = this.ctx.currentTime + 0.05;
    }

    while (this.nextNoteTime < this.ctx.currentTime + 0.14) {
      if (!this.musicMuted && this.musicVolume > 0.005) {
        this._scheduleMusicStep(track, this.stepIndex, this.nextNoteTime, stepDur);
      }
      this.nextNoteTime += stepDur;
      this.stepIndex++;
    }
  }

  _scheduleMusicStep(track, step, time, stepDur) {
    const bar = Math.floor(step / 16) % track.chords.length;
    const beatStep = step % 16;
    const chord = track.chords[bar];
    const bassRoot = track.bass[bar];

    // Warm chord pad on bar start
    if (beatStep === 0 && track.padGain > 0) {
      const padDur = stepDur * 16.5;
      for (const note of chord) {
        this._musicPad(midiToFreq(note), time, padDur, track.padGain / chord.length);
      }
    }

    // Driving octave bassline
    if (track.drums) {
      // Punchy rolling 16th bass
      const playBass = track.bpm >= 132 || beatStep % 2 === 0;
      if (playBass) {
        const octUp = beatStep % 4 === 2 || beatStep % 4 === 3;
        const accent = beatStep % 4 === 0 ? 1.15 : octUp ? 0.85 : 0.72;
        const note = octUp ? bassRoot + 12 : bassRoot;
        this._musicBass(midiToFreq(note), time, stepDur * 0.9, track.bassGain * accent);
      }
    } else if (beatStep % 8 === 0) {
      this._musicBass(midiToFreq(bassRoot), time, stepDur * 7.5, track.bassGain);
    }

    // Arpeggio shimmer
    if (track.arpGain > 0) {
      const arpPattern = this.musicMode === 'free_flight' ? (beatStep % 4 === 0) : (beatStep % 2 === 0);
      if (arpPattern) {
        const idx = Math.floor(beatStep / 2) % chord.length;
        const arpNote = chord[idx] + 12 + (beatStep >= 8 && this.musicMode !== 'free_flight' ? 12 : 0);
        const dur = this.musicMode === 'free_flight' ? stepDur * 5.2 : stepDur * 1.4;
        this._musicArp(midiToFreq(arpNote), time, dur, track.arpGain);
      }
    }

    // Melody / brassy combat lead
    if (track.leadGain > 0 && track.lead && track.lead.length > 0) {
      const leadNote = track.lead[step % track.lead.length];
      if (leadNote !== null && leadNote !== undefined) {
        this._musicLead(
          midiToFreq(leadNote),
          time,
          stepDur * (this.musicMode === 'air_superiority' ? 1.85 : 1.35),
          track.leadGain,
          track.leadType || 'sawtooth',
          track.leadFilter || 2200
        );
      }
    }

    // Drums
    if (track.drums) {
      const isKick = beatStep % 4 === 0 || (track.doubleKick && (beatStep === 14 || (bar % 2 === 1 && beatStep === 10)));
      const isSnare = beatStep === 4 || beatStep === 12;
      const isHat = beatStep % 2 === 0 || track.bpm >= 140;
      const isOpenHat = beatStep === 2 || beatStep === 6 || beatStep === 10 || beatStep === 14;

      if (isKick) this._musicKick(time, beatStep % 4 === 0 ? 0.34 : 0.2);
      if (isSnare) this._musicSnare(time, 0.16);
      if (isHat) this._musicHat(time, isOpenHat ? 0.085 : 0.04, isOpenHat ? 0.075 : 0.032);
    }
  }

  _musicPad(freq, time, dur, peak) {
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    osc.detune.setValueAtTime((Math.random() - 0.5) * 10, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(680, time);
    filter.frequency.linearRampToValueAtTime(980, time + dur * 0.5);
    filter.frequency.linearRampToValueAtTime(520, time + dur);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + Math.min(0.28, dur * 0.2));
    gain.gain.setValueAtTime(peak * 0.85, time + dur * 0.72);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  _musicBass(freq, time, dur, peak) {
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);

    filter.type = 'lowpass';
    filter.Q.value = 3.2;
    filter.frequency.setValueAtTime(760, time);
    filter.frequency.exponentialRampToValueAtTime(160, time + dur);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  _musicArp(freq, time, dur, peak) {
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2100, time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  _musicLead(freq, time, dur, peak, type, cutoff) {
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = type;
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq, time);
    osc2.detune.setValueAtTime(7, time);

    filter.type = 'lowpass';
    filter.Q.value = 1.6;
    filter.frequency.setValueAtTime(cutoff, time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(600, cutoff * 0.45), time + dur);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.012);
    gain.gain.setValueAtTime(peak * 0.72, time + dur * 0.5);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.02);
    osc2.stop(time + dur + 0.02);
  }

  _musicKick(time, peak) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.12);

    gain.gain.setValueAtTime(peak, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.17);

    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + 0.18);
  }

  _musicSnare(time, peak) {
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(1150, time);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(peak, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.musicGain);
      src.start(time);
      src.stop(time + 0.15);
    }

    const body = this.ctx.createOscillator();
    const bg = this.ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(195, time);
    body.frequency.exponentialRampToValueAtTime(92, time + 0.08);
    bg.gain.setValueAtTime(peak * 0.75, time);
    bg.gain.exponentialRampToValueAtTime(0.0001, time + 0.09);
    body.connect(bg);
    bg.connect(this.musicGain);
    body.start(time);
    body.stop(time + 0.1);
  }

  _musicHat(time, peak, dur) {
    if (!this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(6800, time);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(peak, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.musicGain);
    src.start(time);
    src.stop(time + dur + 0.01);
  }

  // =========================================================
  // ENGINE & AFTERBURNER AUDIO
  // =========================================================
  _ensureEngineNodes() {
    if (this.engineNodes || !this.ctx || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;

    const jetNoise = this.ctx.createBufferSource();
    jetNoise.buffer = this.noiseBuffer;
    jetNoise.loop = true;

    const jetFilter = this.ctx.createBiquadFilter();
    jetFilter.type = 'bandpass';
    jetFilter.frequency.setValueAtTime(420, t);
    jetFilter.Q.value = 0.9;

    const jetGain = this.ctx.createGain();
    jetGain.gain.setValueAtTime(0.16, t);

    const rumble = this.ctx.createOscillator();
    rumble.type = 'sawtooth';
    rumble.frequency.setValueAtTime(52, t);
    const rumbleFilter = this.ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.setValueAtTime(140, t);
    const rumbleGain = this.ctx.createGain();
    rumbleGain.gain.setValueAtTime(0.08, t);

    const turbine = this.ctx.createOscillator();
    turbine.type = 'sine';
    turbine.frequency.setValueAtTime(280, t);
    const turbineGain = this.ctx.createGain();
    turbineGain.gain.setValueAtTime(0.018, t);

    const abNoise = this.ctx.createBufferSource();
    abNoise.buffer = this.noiseBuffer;
    abNoise.loop = true;
    const abFilter = this.ctx.createBiquadFilter();
    abFilter.type = 'lowpass';
    abFilter.frequency.setValueAtTime(900, t);
    const abGain = this.ctx.createGain();
    abGain.gain.setValueAtTime(0.0, t);

    jetNoise.connect(jetFilter);
    jetFilter.connect(jetGain);
    jetGain.connect(this.engineGain);

    rumble.connect(rumbleFilter);
    rumbleFilter.connect(rumbleGain);
    rumbleGain.connect(this.engineGain);

    turbine.connect(turbineGain);
    turbineGain.connect(this.engineGain);

    abNoise.connect(abFilter);
    abFilter.connect(abGain);
    abGain.connect(this.engineGain);

    jetNoise.start(t);
    rumble.start(t);
    turbine.start(t);
    abNoise.start(t);

    this.engineNodes = {
      jetNoise, jetFilter, jetGain,
      rumble, rumbleFilter, rumbleGain,
      turbine, turbineGain,
      abNoise, abFilter, abGain
    };
  }

  startEngine() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    this._ensureEngineNodes();
  }

  updateEngine(throttle = 0.5, speed = 120) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    this._ensureEngineNodes();
    if (!this.engineNodes) return;

    const t = this.ctx.currentTime;
    const thr = Math.max(0, Math.min(1, Number(throttle) || 0));
    const spdNorm = Math.max(0, Math.min(1, (Number(speed) || 0) / 360));
    const ab = Math.max(0, (thr - 0.72) / 0.28);

    const targetMaster = this.sfxVolume * (0.14 + thr * 0.14 + spdNorm * 0.08 + ab * 0.09);
    this.engineGain.gain.setTargetAtTime(targetMaster, t, 0.06);

    const n = this.engineNodes;
    n.jetFilter.frequency.setTargetAtTime(280 + thr * 820 + spdNorm * 500, t, 0.08);
    n.rumble.frequency.setTargetAtTime(42 + thr * 44 + spdNorm * 16, t, 0.08);
    n.rumbleFilter.frequency.setTargetAtTime(110 + thr * 190, t, 0.08);
    n.turbine.frequency.setTargetAtTime(240 + thr * 420 + spdNorm * 220, t, 0.08);
    n.turbineGain.gain.setTargetAtTime(0.012 + thr * 0.025, t, 0.08);
    n.abGain.gain.setTargetAtTime(ab * 0.24, t, 0.06);
    n.abFilter.frequency.setTargetAtTime(600 + ab * 1200, t, 0.06);
  }

  stopEngine() {
    if (!this.engineNodes || !this.ctx) return;
    const n = this.engineNodes;
    this.engineNodes = null;
    const now = this.ctx.currentTime;
    this.engineGain?.gain.setTargetAtTime(0, now, 0.04);
    const stopAt = now + 0.12;
    try {
      n.jetNoise.stop(stopAt);
      n.rumble.stop(stopAt);
      n.turbine.stop(stopAt);
      n.abNoise.stop(stopAt);
    } catch {}
  }

  stopAll() {
    this.stopEngine();
    this.stopMusic();
  }

  // =========================================================
  // COMBAT & HUD SOUND EFFECTS
  // =========================================================
  playTone(freq = 440, duration = 0.1, type = 'sine', gainVal = 0.12, delay = 0) {
    if (!this.ctx || this.ctx.state !== 'running' || this.sfxVolume <= 0.005) return;
    const start = this.ctx.currentTime + delay;
    const dur = Math.max(0.02, duration);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freq), start);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(gainVal, start + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(start);
    osc.stop(start + dur + 0.015);
  }

  playLock() {
    this.playTone(1320, 0.055, 'square', 0.075, 0);
    this.playTone(1760, 0.075, 'square', 0.085, 0.065);
  }

  playMissileWarning(urgency = 0.5) {
    if (!this.ctx || this.ctx.state !== 'running' || this.sfxVolume <= 0.005) return;
    const u = Math.max(0, Math.min(1, urgency));
    const minIntervalMs = 460 - u * 315; // 460ms far -> 145ms imminent
    const nowMs = performance.now();
    if (nowMs - this.lastWarningAt < minIntervalMs) return;
    this.lastWarningAt = nowMs;

    const pitch = 920 + u * 520;
    this.playTone(pitch, 0.065, 'sawtooth', 0.14 + u * 0.06, 0);
    this.playTone(pitch * 1.18, 0.055, 'square', 0.09, 0.05);
  }

  playFlare() {
    if (!this.ctx || this.ctx.state !== 'running' || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;

    // Pop thump
    this.playTone(210, 0.07, 'triangle', 0.18, 0);
    // Sizzle burst
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2400, t);
    filter.frequency.exponentialRampToValueAtTime(950, t + 0.48);
    filter.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.52);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
    src.stop(t + 0.54);
  }

  playCheckpoint() {
    this.playTone(587.33, 0.1, 'triangle', 0.14, 0);
    this.playTone(880, 0.12, 'triangle', 0.14, 0.07);
    this.playTone(1174.66, 0.22, 'sine', 0.16, 0.14);
  }

  playGun() {
    if (!this.ctx || this.ctx.state !== 'running' || !this.noiseBuffer) return;
    const nowMs = performance.now();
    if (nowMs - this.lastGunAt < 42) return;
    this.lastGunAt = nowMs;

    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(620 + Math.random() * 240, t);
    filter.Q.value = 1.3;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
    src.stop(t + 0.06);

    this.playTone(135 + Math.random() * 35, 0.04, 'sawtooth', 0.08, 0);
  }

  playCannon() { this.playGun(); }
  playShoot() { this.playGun(); }

  playMissile() {
    if (!this.ctx || this.ctx.state !== 'running' || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    // Ignition thump
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.28);
    og.gain.setValueAtTime(0.22, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    osc.connect(og);
    og.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.32);

    // Rocket whoosh
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, t);
    filter.frequency.exponentialRampToValueAtTime(2200, t + 0.14);
    filter.frequency.exponentialRampToValueAtTime(750, t + 0.72);
    filter.Q.value = 0.85;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.28, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.76);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
    src.stop(t + 0.78);
  }

  playMissileLaunch() { this.playMissile(); }

  playExplosion(scale = 1) {
    if (!this.ctx || this.ctx.state !== 'running' || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const s = Math.max(0.4, Math.min(2.2, Number(scale) || 1));
    const dur = 0.65 * s;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(920, t);
    filter.frequency.exponentialRampToValueAtTime(110, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.45, 0.32 * s), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
    src.stop(t + dur + 0.02);

    const boom = this.ctx.createOscillator();
    const bg = this.ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(110, t);
    boom.frequency.exponentialRampToValueAtTime(28, t + 0.42 * s);
    bg.gain.setValueAtTime(Math.min(0.45, 0.34 * s), t);
    bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.45 * s);
    boom.connect(bg);
    bg.connect(this.sfxGain);
    boom.start(t);
    boom.stop(t + 0.48 * s);
  }

  playHit() {
    this.playTone(300, 0.055, 'sawtooth', 0.14, 0);
    this.playTone(150, 0.08, 'triangle', 0.12, 0.015);
  }

  playDamage() { this.playHit(); }

  playKill() {
    this.playTone(523.25, 0.08, 'triangle', 0.14, 0);
    this.playTone(659.25, 0.1, 'triangle', 0.14, 0.06);
    this.playTone(783.99, 0.18, 'sine', 0.16, 0.12);
  }

  playGear(down = true) {
    if (down) {
      this.playTone(180, 0.14, 'triangle', 0.1, 0);
      this.playTone(140, 0.12, 'triangle', 0.09, 0.12);
    } else {
      this.playTone(140, 0.12, 'triangle', 0.09, 0);
      this.playTone(210, 0.14, 'triangle', 0.1, 0.11);
    }
  }

  // Subtle UI feedback
  playClick() {
    this.playTone(760, 0.04, 'triangle', 0.065, 0);
    this.playTone(1040, 0.035, 'sine', 0.045, 0.018);
  }

  playHover() {
    const nowMs = performance.now();
    if (nowMs - this.lastHoverAt < 55) return;
    this.lastHoverAt = nowMs;
    this.playTone(540, 0.025, 'sine', 0.028, 0);
  }

  playPanelOpen() {
    this.playTone(380, 0.06, 'sine', 0.055, 0);
    this.playTone(560, 0.08, 'triangle', 0.05, 0.04);
  }
}
