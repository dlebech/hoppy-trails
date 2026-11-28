// Hoppy Trails — procedural audio engine (WebAudio, zero asset files).
//
//   const audio = new AudioEngine();
//   button.onclick = () => audio.start();          // must be inside a user gesture
//   audio.update(dt, { wind, rain, forest, altitude, night, water, snow, indoors, fire, thunder });
//   audio.play('bark', { volume, pitch, pan, count });   // count: 2 => double bark (bark/bark2)
//   audio.setMusic('meadow');
//
// Everything is safe to call before start() (no-ops / remembered settings).
// Unknown sound names and moods are ignored silently.

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const rand = (a, b) => a + Math.random() * (b - a);
const irand = (a, b) => Math.floor(rand(a, b + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const EPS = 0.0001;

// Max concurrent voices per category (one-shots, ambience events, music notes).
const CAP = { sfx: 28, amb: 30, mus: 28 };

// Per-sound output trim, calibrated so each one-shot peaks around -12 dBFS (~0.25).
const LEVEL = {
  bark: 0.328, bark2: 0.344, whine: 0.473, pant: 0.633, sniff: 0.398, dig: 0.523,
  step_grass: 0.266, step_rock: 0.206, step_snow: 0.49, step_wood: 0.201,
  pickup: 0.341, page: 0.569, plate_down: 0.239, plate_up: 0.407, gate: 0.376, boulder: 0.338,
  splash: 0.294, sheep: 0.834, bell: 0.387, cowbell: 0.346, brew: 0.46, pour: 0.851, sip_cheers: 0.603,
  ui_click: 0.285, ui_open: 0.324, ui_close: 0.389, error: 0.285, discover: 0.707, quest: 0.41, whistle: 0.53,
};

// Durations (s) used for node cleanup.
const DUR = {
  bark: 0.7, bark2: 0.7, whine: 1.2, pant: 1.8, sniff: 0.6, dig: 1.0,
  step_grass: 0.3, step_rock: 0.3, step_snow: 0.35, step_wood: 0.35,
  pickup: 0.9, page: 1.8, plate_down: 0.7, plate_up: 0.6, gate: 2.1, boulder: 1.9,
  splash: 1.2, sheep: 1.3, bell: 6.0, cowbell: 1.8, brew: 2.6, pour: 2.0, sip_cheers: 1.6,
  ui_click: 0.15, ui_open: 0.5, ui_close: 0.5, error: 0.7, discover: 2.6, quest: 3.2, whistle: 1.0,
};

export const SOUND_NAMES = Object.keys(LEVEL);
export const MUSIC_MOODS = ['none', 'meadow', 'forest', 'summit', 'night', 'brewery', 'finale'];

const MOODS = {
  meadow: {
    root: 62, scale: [0, 2, 4, 7, 9], beat: 0.5, inst: ['kalimba'],
    chords: [[0, 7, 16], [-3, 4, 12], [5, 12, 16], [-5, 2, 11]], chordEvery: [10, 16],
    rhythm: [1, 1, 2, 0.5, 1.5], phrase: [3, 6], rest: [6, 14], density: 0.85, vel: 0.9,
    pad: 0.5, padLp: 1000,
  },
  forest: {
    root: 57, scale: [0, 2, 3, 5, 7, 9, 10], beat: 0.65, inst: ['dulcimer'],
    chords: [[0, 7, 15], [5, 12, 21], [-2, 5, 14], [3, 10, 19]], chordEvery: [11, 17],
    rhythm: [1, 1, 2, 0.5, 0.5, 3], phrase: [3, 5], rest: [7, 16], density: 0.85, vel: 0.95,
    pad: 0.55, padLp: 750,
  },
  summit: {
    root: 67, scale: [0, 2, 4, 7, 9], beat: 0.85, inst: ['kalimba'],
    chords: [[0, 7, 14], [5, 12, 19], [-3, 4, 14], [7, 14, 21]], chordEvery: [12, 18],
    rhythm: [1, 2, 2, 3], phrase: [2, 4], rest: [8, 18], density: 0.8, vel: 0.8,
    pad: 0.6, padLp: 1500,
  },
  night: {
    root: 57, scale: [0, 3, 5, 7, 10], beat: 0.95, inst: ['kalimba'],
    chords: [[0, 7, 15], [-4, 3, 12], [-2, 5, 14], [3, 10, 19]], chordEvery: [13, 20],
    rhythm: [1, 2, 3], phrase: [2, 4], rest: [10, 22], density: 0.75, vel: 0.85,
    pad: 0.6, padLp: 600, padSkip: 0.3,
  },
  brewery: {
    root: 55, scale: [0, 2, 4, 5, 7, 9, 10], beat: 0.42, inst: ['dulcimer'],
    chords: [[0, 7, 16], [5, 12, 21], [-2, 5, 14], [0, 7, 16]], chordEvery: [8, 12],
    rhythm: [1, 0.5, 0.5, 1, 2], phrase: [4, 8], rest: [5, 10], density: 0.85, vel: 0.85,
    pad: 0, drone: 0.7, bass: 0.7,
  },
  finale: {
    root: 62, scale: [0, 2, 4, 5, 7, 9, 11], beat: 0.45, inst: ['dulcimer', 'kalimba'],
    chords: [[0, 7, 16, 19], [7, 14, 19, 23], [-3, 4, 12, 16], [5, 12, 16, 21]], chordEvery: [6, 9],
    rhythm: [1, 1, 0.5, 0.5, 2], phrase: [4, 8], rest: [3, 7], density: 0.95, vel: 1.0,
    pad: 0.75, padLp: 1400, bass: 0.6,
  },
};

function makeNoise(ctx, kind, seconds = 2.5) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    if (kind === 'white') {
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } else if (kind === 'pink') {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      }
    } else { // brown
      let last = 0;
      for (let i = 0; i < len; i++) {
        last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
        d[i] = last * 3.5;
      }
    }
    // crossfade the loop seam
    const fade = Math.floor(ctx.sampleRate * 0.05);
    for (let i = 0; i < fade; i++) {
      const a = i / fade;
      d[i] = d[i] * a + d[len - fade + i] * (1 - a);
    }
  }
  return buf;
}

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this._built = false;
    this._starting = null;
    this._volume = 0.8;
    this._muted = false;
    this._musicVolume = 0.7;
    this._mood = 'none';
    this._voices = { sfx: 0, amb: 0, mus: 0 };
  }

  get started() { return this._built && !!this.ctx && this.ctx.state !== 'closed'; }

  async start() {
    if (this._built) {
      if (this.ctx.state === 'suspended') { try { await this.ctx.resume(); } catch (e) { /* ignore */ } }
      return;
    }
    if (this._starting) return this._starting;
    this._starting = (async () => {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC({ latencyHint: 'interactive' });
      this._build(ctx, false);
      try { if (ctx.state === 'suspended') await ctx.resume(); } catch (e) { /* ignore */ }
    })();
    try { await this._starting; } finally { this._starting = null; }
  }

  setVolume(v) {
    this._volume = clamp(num(v, this._volume));
    this._applyMaster();
  }

  setMuted(m) {
    this._muted = !!m;
    this._applyMaster();
  }

  setMusicVolume(v) {
    this._musicVolume = clamp(num(v, this._musicVolume));
    if (this._built) this.musicBus.gain.setTargetAtTime(this._musicVolume, this.ctx.currentTime, 0.15);
  }

  _applyMaster() {
    if (!this._built) return;
    const g = this._muted ? 0 : this._volume;
    this.master.gain.setTargetAtTime(g, this.ctx.currentTime, 0.08);
  }

  // ------------------------------------------------------------------ graph
  _build(ctx, offline, opts = {}) {
    this.ctx = ctx;
    this._offline = offline;
    this._noise = { white: makeNoise(ctx, 'white'), pink: makeNoise(ctx, 'pink'), brown: makeNoise(ctx, 'brown') };

    this.master = ctx.createGain();
    this.master.gain.value = this._muted ? 0 : this._volume;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    if (opts.dry) {
      this.master.connect(this.analyser);
    } else {
      // gentle glue compression (Chrome applies ~+2.9 dB auto make-up at these settings; trimmed back)
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10; comp.knee.value = 8; comp.ratio.value = 4;
      comp.attack.value = 0.003; comp.release.value = 0.25;
      const trim = ctx.createGain(); trim.gain.value = 0.715;
      // soft clipper: linear below 0.8, smooth ceiling at 0.98 — output can never clip
      const clip = ctx.createWaveShaper();
      const N = 4096, curve = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        const x = (i / (N - 1)) * 2 - 1, ax = Math.abs(x);
        curve[i] = Math.sign(x) * (ax < 0.8 ? ax : 0.8 + 0.18 * Math.tanh((ax - 0.8) / 0.18));
      }
      clip.curve = curve; clip.oversample = '2x';
      this.master.connect(comp); comp.connect(trim); trim.connect(clip); clip.connect(this.analyser);
    }
    this.analyser.connect(ctx.destination);

    this.sfxBus = this._g(this.master, 1);
    this.ambBus = this._g(this.master, 0.55);
    this.musicBus = this._g(this.master, this._musicVolume);
    // Outdoor ambience goes through a muffle filter (indoors / snow).
    this.muffle = this._f('lowpass', 18000, 0.5, this.ambBus);
    this.outdoor = this._g(this.muffle, 1);
    this.musicBus.gain.value = this._musicVolume;

    this._buildAmbience();
    this._built = true;
    this._music = null;
    this._oldMusic = [];
    const mood = this._mood; this._mood = 'none';
    if (mood !== 'none') this.setMusic(mood);
  }

  _g(dest, v = 0) { const g = this.ctx.createGain(); g.gain.value = v; if (dest) g.connect(dest); return g; }
  _f(type, f, Q, dest) {
    const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f;
    if (Q != null) b.Q.value = Q; if (dest) b.connect(dest); return b;
  }
  _o(type, f, t, dur, dest) {
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (dest) o.connect(dest); o.start(t); o.stop(t + dur); return o;
  }
  _n(kind, t, dur, dest, rate = 1) {
    const s = this.ctx.createBufferSource(); s.buffer = this._noise[kind]; s.loop = true;
    s.playbackRate.value = rate; if (dest) s.connect(dest);
    s.start(t, Math.random() * 2); s.stop(t + dur); return s;
  }
  _loop(kind, dest) {
    const s = this.ctx.createBufferSource(); s.buffer = this._noise[kind]; s.loop = true;
    s.connect(dest); s.start(0, Math.random() * 2); return s;
  }
  // percussive envelope: attack a to peak, exponential decay over d
  _perc(param, t, a, peak, d) {
    param.setValueAtTime(EPS, t);
    param.linearRampToValueAtTime(peak, t + a);
    param.exponentialRampToValueAtTime(EPS, t + a + d);
  }
  // attack / hold / release envelope
  _ahr(param, t, a, peak, h, r) {
    param.setValueAtTime(0, t);
    param.linearRampToValueAtTime(peak, t + a);
    param.setValueAtTime(peak, t + a + h);
    param.linearRampToValueAtTime(0, t + a + h + r);
  }
  _pan(p, dest) {
    if (!p) return dest;
    const s = this.ctx.createStereoPanner(); s.pan.value = clamp(p, -1, 1); s.connect(dest); return s;
  }
  // Allocate a voice: returns an output gain node, or null if the cap is hit.
  _voice(cat, bus, vol, pan, dur) {
    if (this._voices[cat] >= CAP[cat]) return null;
    this._voices[cat]++;
    const p = this._pan(pan, bus);
    const g = this._g(p, vol);
    const release = () => {
      this._voices[cat]--;
      try { g.disconnect(); if (p !== bus) p.disconnect(); } catch (e) { /* ignore */ }
    };
    if (this._offline) this._voices[cat]--;
    else setTimeout(release, (dur + 0.4) * 1000);
    return g;
  }

  // ------------------------------------------------------------- one-shots
  play(name, opts = {}) {
    if (!this._built) return;
    const fn = this['_s_' + name];
    if (typeof fn !== 'function' || !(name in LEVEL)) return;
    opts = opts || {};
    const vol = clamp(num(opts.volume, 1), 0, 2);
    const pitch = clamp(num(opts.pitch, 1), 0.25, 4);
    const pan = clamp(num(opts.pan, 0), -1, 1);
    if (vol <= 0) return;
    const dur = DUR[name] / Math.min(1, pitch) + 0.1;
    const out = this._voice('sfx', this.sfxBus, vol * LEVEL[name], pan, dur);
    if (!out) return;
    try {
      fn.call(this, out, this.ctx.currentTime + 0.005, pitch, opts);
    } catch (e) { /* never let audio break the game */ }
  }

  _barkOne(out, t, p, hi) {
    const ctx = this.ctx;
    const dur = hi ? 0.09 : 0.13;
    const base = (hi ? 560 : 360) * p * rand(0.96, 1.04);
    const g = this._g(out);
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(x * 2.2); }
    shaper.curve = curve; shaper.connect(g);
    const f1 = this._f('bandpass', (hi ? 1250 : 850) * p, 1.6, shaper);
    const f2 = this._f('bandpass', (hi ? 2500 : 1700) * p, 2.5, shaper);
    const body = this._f('lowpass', 500 * p, 0.8, shaper);
    const og = this._g(f1, 1); og.connect(f2); og.connect(body);
    const o = this._o('sawtooth', base * 0.75, t, dur + 0.05, og);
    o.frequency.linearRampToValueAtTime(base * 1.2, t + dur * 0.3);
    o.frequency.exponentialRampToValueAtTime(base * 0.6, t + dur);
    const ng = this._g(f1, 0.5); ng.connect(f2);
    this._n('white', t, dur + 0.05, ng);
    this._perc(g.gain, t, 0.008, 1, dur);
  }
  _s_bark(out, t, p, o) {
    const n = clamp(Math.round(num(o.count, o.double ? 2 : 1)), 1, 4);
    for (let i = 0; i < n; i++) this._barkOne(out, t + i * rand(0.2, 0.26), p * (i ? 0.97 : 1), false);
  }
  _s_bark2(out, t, p, o) {
    const n = clamp(Math.round(num(o.count, o.double ? 2 : 1)), 1, 4);
    for (let i = 0; i < n; i++) this._barkOne(out, t + i * rand(0.15, 0.19), p * (i ? 1.04 : 1), true);
  }
  _s_whine(out, t, p) {
    const g = this._g(out);
    const lp = this._f('lowpass', 2400 * p, 1, g);
    const o = this._o('triangle', 650 * p, t, 1.05, lp);
    o.frequency.linearRampToValueAtTime(1000 * p, t + 0.25);
    o.frequency.linearRampToValueAtTime(1120 * p, t + 0.55);
    o.frequency.exponentialRampToValueAtTime(700 * p, t + 0.95);
    const o2 = this._o('sine', 1300 * p, t, 1.05, this._g(lp, 0.25));
    o2.frequency.linearRampToValueAtTime(2000 * p, t + 0.25);
    o2.frequency.linearRampToValueAtTime(2240 * p, t + 0.55);
    o2.frequency.exponentialRampToValueAtTime(1400 * p, t + 0.95);
    const lfo = this._o('sine', 6.5, t, 1.05, null);
    const depth = this._g(o.frequency, 22 * p); lfo.connect(depth);
    const nz = this._f('bandpass', 1600 * p, 2, this._g(g, 0.15));
    this._n('white', t, 1, nz);
    this._ahr(g.gain, t, 0.08, 0.5, 0.65, 0.25);
  }
  _s_pant(out, t, p) {
    for (let i = 0; i < 6; i++) {
      const ti = t + i * 0.27 + rand(-0.015, 0.015);
      const inhale = i % 2 === 1;
      const g = this._g(out);
      const bp = this._f('bandpass', (inhale ? 1700 : 1150) * p, 1.4, g);
      this._n('white', ti, 0.18, bp);
      const vg = this._g(this._f('lowpass', 900 * p, 1, g), 0.06);
      this._o('sawtooth', (inhale ? 260 : 220) * p, ti, 0.16, vg);
      this._perc(g.gain, ti, 0.025, inhale ? 0.55 : 0.8, 0.12);
    }
  }
  _s_sniff(out, t, p) {
    for (let i = 0; i < 3; i++) {
      const ti = t + i * 0.11;
      const g = this._g(out);
      const bp = this._f('bandpass', (3000 + i * 400) * p, 1.2, g);
      this._f('highpass', 1500, 0.7, bp);
      this._n('white', ti, 0.1, bp);
      this._perc(g.gain, ti, 0.012, 0.8, 0.06);
    }
    const g = this._g(out);
    this._n('white', t + 0.4, 0.2, this._f('bandpass', 1400 * p, 0.9, g));
    this._perc(g.gain, t + 0.4, 0.02, 0.35, 0.14);
  }
  _s_dig(out, t, p) {
    let ti = t;
    for (let i = 0; i < 5; i++) {
      const g = this._g(out);
      const bp = this._f('bandpass', rand(700, 1500) * p, 1.1, g);
      this._n(i % 2 ? 'white' : 'pink', ti, 0.12, bp);
      this._perc(g.gain, ti, 0.006, rand(0.6, 1), rand(0.05, 0.09));
      const th = this._g(out);
      const o = this._o('sine', 110 * p, ti, 0.08, th);
      o.frequency.exponentialRampToValueAtTime(60 * p, ti + 0.06);
      this._perc(th.gain, ti, 0.003, 0.5, 0.05);
      ti += rand(0.11, 0.17);
    }
  }
  _s_step_grass(out, t, p) {
    const f = rand(2000, 3200) * p;
    for (let i = 0; i < 2; i++) {
      const ti = t + i * rand(0.025, 0.045);
      const g = this._g(out);
      const bp = this._f('bandpass', f * (i ? 1.3 : 1), 0.8, g);
      this._f('highpass', 700, 0.7, bp);
      this._n('white', ti, 0.16, bp);
      this._perc(g.gain, ti, 0.012, i ? 0.6 : 1, 0.1);
    }
  }
  _s_step_rock(out, t, p) {
    const g = this._g(out);
    this._n('white', t, 0.06, this._f('bandpass', rand(1500, 2300) * p, 1.5, g));
    this._perc(g.gain, t, 0.002, 1, 0.035);
    const b = this._g(out);
    const o = this._o('sine', rand(130, 160) * p, t, 0.15, b);
    o.frequency.exponentialRampToValueAtTime(85 * p, t + 0.08);
    this._perc(b.gain, t, 0.003, 0.7, 0.08);
    const s = this._g(out);
    this._n('pink', t + 0.01, 0.1, this._f('bandpass', 4000 * p, 1, s));
    this._perc(s.gain, t + 0.01, 0.005, 0.3, 0.05);
  }
  _s_step_snow(out, t, p) {
    const body = this._g(out);
    this._n('pink', t, 0.22, this._f('bandpass', 900 * p, 0.9, body));
    this._perc(body.gain, t, 0.02, 0.6, 0.14);
    for (let i = 0; i < 7; i++) {
      const ti = t + rand(0, 0.13);
      const g = this._g(out);
      this._n('white', ti, 0.03, this._f('bandpass', rand(1200, 2800) * p, 2, g));
      this._perc(g.gain, ti, 0.002, rand(0.5, 1), 0.015);
    }
  }
  _s_step_wood(out, t, p) {
    const k = rand(0.95, 1.05) * p;
    const a = this._g(out);
    this._o('sine', 210 * k, t, 0.25, a);
    this._perc(a.gain, t, 0.002, 0.9, 0.12);
    const b = this._g(out);
    this._o('triangle', 470 * k, t, 0.15, b);
    this._perc(b.gain, t, 0.002, 0.4, 0.06);
    const c = this._g(out);
    this._n('white', t, 0.04, this._f('bandpass', 1100 * k, 1.5, c));
    this._perc(c.gain, t, 0.001, 0.6, 0.025);
  }
  _s_pickup(out, t, p) {
    const a = this._g(out);
    this._o('triangle', 523 * p, t, 0.5, a);
    this._perc(a.gain, t, 0.003, 0.7, 0.35);
    const b = this._g(out);
    this._o('sine', 1046 * p, t, 0.3, b);
    this._perc(b.gain, t, 0.002, 0.35, 0.15);
    [1568, 2093, 2637, 3136].forEach((f, i) => {
      const ti = t + 0.07 + i * 0.05;
      const g = this._g(this._pan(i % 2 ? 0.25 : -0.25, out));
      this._o('sine', f * p, ti, 0.4, g);
      this._perc(g.gain, ti, 0.003, 0.18, 0.3);
    });
  }
  _s_page(out, t, p) {
    const g = this._g(out);
    const bp = this._f('bandpass', 3200 * p, 0.7, g);
    this._f('highpass', 1200, 0.7, bp);
    this._n('white', t, 0.45, bp);
    g.gain.setValueAtTime(0, t);
    for (let i = 0; i < 18; i++) g.gain.linearRampToValueAtTime(rand(0.15, 0.7) * (1 - i / 20), t + 0.02 + i * 0.022);
    g.gain.linearRampToValueAtTime(0, t + 0.44);
    const tc = t + 0.18;
    [[1, 0.25, 1.3], [2.76, 0.08, 0.5], [5.4, 0.04, 0.25]].forEach(([r, a, d]) => {
      const c = this._g(out);
      this._o('sine', 1318 * p * r, tc, d + 0.1, c);
      this._perc(c.gain, tc, 0.004, a, d);
    });
  }
  _s_plate_down(out, t, p) {
    const a = this._g(out);
    const o = this._o('sine', 120 * p, t, 0.45, a);
    o.frequency.exponentialRampToValueAtTime(58 * p, t + 0.15);
    this._perc(a.gain, t, 0.003, 1, 0.35);
    const b = this._g(out);
    this._n('brown', t, 0.2, this._f('lowpass', 600 * p, 0.7, b));
    this._perc(b.gain, t, 0.003, 0.8, 0.12);
    const c = this._g(out);
    this._n('white', t, 0.03, this._f('bandpass', 2400 * p, 1.4, c));
    this._perc(c.gain, t, 0.001, 0.25, 0.02);
    const d = this._g(out);
    this._o('triangle', 190 * p, t, 0.15, d);
    this._perc(d.gain, t, 0.002, 0.35, 0.08);
  }
  _s_plate_up(out, t, p) {
    const a = this._g(out);
    const o = this._o('sine', 150 * p, t, 0.3, a);
    o.frequency.exponentialRampToValueAtTime(210 * p, t + 0.12);
    this._perc(a.gain, t, 0.004, 0.7, 0.2);
    const b = this._g(out);
    this._n('brown', t, 0.12, this._f('lowpass', 900 * p, 0.7, b));
    this._perc(b.gain, t, 0.003, 0.5, 0.07);
    const c = this._g(out);
    this._n('white', t + 0.05, 0.03, this._f('bandpass', 3000 * p, 1.4, c));
    this._perc(c.gain, t + 0.05, 0.001, 0.2, 0.02);
  }
  _s_gate(out, t, p) {
    const len = 1.45;
    // grinding body, amplitude-modulated for a stuttering scrape
    const env = this._g(out);
    const am = this._g(env, 0.6);
    this._n('brown', t, len, this._f('bandpass', 260 * p, 1.5, am));
    const lfo = this._o('sawtooth', 11, t, len, null);
    lfo.frequency.linearRampToValueAtTime(8, t + len);
    lfo.connect(this._g(am.gain, 0.4));
    this._ahr(env.gain, t, 0.15, 1, len - 0.45, 0.3);
    // scraping squeal
    const sq = this._g(out);
    const sbp = this._f('bandpass', 900 * p, 6, sq);
    sbp.frequency.linearRampToValueAtTime(1300 * p, t + len);
    this._n('white', t, len, sbp);
    this._ahr(sq.gain, t, 0.3, 0.35, len - 0.6, 0.3);
    // wooden creak
    const cr = this._g(out);
    const co = this._o('sawtooth', 68 * p, t, len, this._f('lowpass', 420 * p, 2, cr));
    for (let i = 1; i < 8; i++) co.frequency.linearRampToValueAtTime(rand(55, 85) * p, t + i * len / 8);
    this._ahr(cr.gain, t, 0.2, 0.25, len - 0.5, 0.3);
    // final thud
    const te = t + len - 0.05;
    const th = this._g(out);
    const o = this._o('sine', 75 * p, te, 0.5, th);
    o.frequency.exponentialRampToValueAtTime(42 * p, te + 0.25);
    this._perc(th.gain, te, 0.005, 1, 0.4);
    const tn = this._g(out);
    this._n('brown', te, 0.3, this._f('lowpass', 350 * p, 0.7, tn));
    this._perc(tn.gain, te, 0.004, 0.8, 0.2);
  }
  _s_boulder(out, t, p) {
    const a = this._g(out);
    const o = this._o('sine', 62 * p, t, 1.2, a);
    o.frequency.exponentialRampToValueAtTime(34 * p, t + 0.7);
    this._perc(a.gain, t, 0.006, 1, 0.9);
    const b = this._g(out);
    this._n('brown', t, 1.6, this._f('lowpass', 240 * p, 0.8, b));
    this._perc(b.gain, t, 0.01, 1, 1.3);
    const c = this._g(out);
    this._n('pink', t, 0.3, this._f('lowpass', 1100 * p, 0.7, c));
    this._perc(c.gain, t, 0.002, 0.6, 0.18);
  }
  _s_splash(out, t, p) {
    const g = this._g(out);
    const lp = this._f('lowpass', 7000 * p, 0.8, g);
    lp.frequency.exponentialRampToValueAtTime(700 * p, t + 0.55);
    this._n('white', t, 0.8, lp);
    this._perc(g.gain, t, 0.006, 1, 0.6);
    const b = this._g(out);
    this._n('brown', t, 0.4, this._f('lowpass', 400, 0.7, b));
    this._perc(b.gain, t, 0.004, 0.6, 0.25);
    for (let i = 0; i < 7; i++) this._bubble(out, t + 0.05 + rand(0, 0.6), rand(450, 1200) * p, 0.25);
  }
  _bubble(out, t, f, a) {
    const g = this._g(out);
    const o = this._o('sine', f, t, 0.08, g);
    o.frequency.exponentialRampToValueAtTime(f * 1.9, t + 0.05);
    this._perc(g.gain, t, 0.004, a, 0.05);
  }
  _s_sheep(out, t, p) {
    const base = 230 * p * rand(0.85, 1.2);
    const len = rand(0.6, 0.85);
    const env = this._g(out);
    const trem = this._g(env, 0.6);
    const lfoF = rand(6.5, 8.5);
    const lfo = this._o('sine', lfoF, t, len + 0.2, null);
    lfo.connect(this._g(trem.gain, 0.4));
    const o = this._o('sawtooth', base, t, len + 0.2, null);
    o.frequency.linearRampToValueAtTime(base * 1.06, t + 0.15);
    o.frequency.linearRampToValueAtTime(base * 0.92, t + len);
    lfo.connect(this._g(o.frequency, base * 0.035));
    [[700, 6, 1], [1200, 8, 0.6], [2600, 10, 0.25]].forEach(([f, q, a]) => {
      const bp = this._f('bandpass', f * rand(0.95, 1.05), q, this._g(trem, a));
      o.connect(bp);
    });
    const nz = this._g(trem, 0.06);
    this._n('white', t, len, this._f('bandpass', 2000, 1, nz));
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(1, t + 0.05);
    env.gain.linearRampToValueAtTime(0.75, t + len * 0.7);
    env.gain.linearRampToValueAtTime(0, t + len);
  }
  _s_bell(out, t, p) {
    const f = 392 * p * rand(0.99, 1.01);
    const parts = [[0.5, 0.45, 5], [1, 1, 4], [1.003, 0.5, 4], [1.19, 0.55, 3], [1.5, 0.35, 2.6],
      [2, 0.45, 2.2], [2.52, 0.25, 1.5], [2.66, 0.22, 1.3], [3.01, 0.18, 1.1], [4.1, 0.12, 0.7], [5.4, 0.06, 0.4]];
    for (const [r, a, d] of parts) {
      const g = this._g(out);
      this._o('sine', f * r, t, d + 0.1, g);
      this._perc(g.gain, t, 0.003, a * 0.3, d);
    }
    const s = this._g(out);
    this._n('white', t, 0.05, this._f('bandpass', 3000 * p, 1.5, s));
    this._perc(s.gain, t, 0.001, 0.15, 0.03);
  }
  _s_cowbell(out, t, p) {
    const f = 640 * p * rand(0.96, 1.04);
    const clank = (ti, amp) => {
      const bp = this._f('bandpass', 1500 * p, 0.7, out);
      [[1, 0.5, 0.7], [1.48, 0.35, 0.5], [2.03, 0.3, 0.4], [2.77, 0.2, 0.3], [3.6, 0.12, 0.2]].forEach(([r, a, d]) => {
        const g = this._g(bp);
        this._o(r === 1 ? 'triangle' : 'sine', f * r, ti, d + 0.1, g);
        this._perc(g.gain, ti, 0.002, a * amp, d);
      });
      const c = this._g(out);
      this._n('white', ti, 0.04, this._f('bandpass', 4000 * p, 1.2, c));
      this._perc(c.gain, ti, 0.001, 0.25 * amp, 0.02);
    };
    clank(t, 1);
    if (Math.random() < 0.7) clank(t + rand(0.28, 0.42), rand(0.4, 0.6));
  }
  _s_brew(out, t, p) {
    const len = 2.1;
    const h = this._g(out);
    this._n('white', t, len, this._f('highpass', 3500 * p, 0.7, h));
    this._ahr(h.gain, t, 0.35, 0.14, 1.1, 0.6);
    const r = this._g(out);
    this._n('brown', t, len, this._f('lowpass', 380 * p, 0.8, r));
    this._ahr(r.gain, t, 0.25, 0.5, 1.3, 0.5);
    for (let i = 0; i < 32; i++) this._bubble(out, t + rand(0.05, len - 0.15), rand(250, 750) * p, rand(0.12, 0.3));
  }
  _s_pour(out, t, p) {
    const len = 1.6;
    const g = this._g(out);
    const bp = this._f('bandpass', 500 * p, 4, g);
    bp.frequency.exponentialRampToValueAtTime(1700 * p, t + len);
    this._n('white', t, len, bp);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.8, t + 0.08);
    for (let i = 1; i < 45; i++) g.gain.linearRampToValueAtTime(rand(0.45, 0.9), t + 0.08 + i * 0.03);
    g.gain.linearRampToValueAtTime(0, t + len);
    const b = this._g(out);
    this._n('pink', t, len, this._f('lowpass', 700 * p, 0.8, b));
    this._ahr(b.gain, t, 0.08, 0.35, len - 0.4, 0.3);
    for (let i = 0; i < 8; i++) this._bubble(out, t + rand(0.1, len - 0.1), rand(700, 1500) * p, 0.12);
  }
  _s_sip_cheers(out, t, p) {
    [0, 0.06].forEach((dt, k) => {
      const k2 = rand(0.97, 1.03) * (k ? 1.06 : 1);
      [[2637, 0.3, 0.5], [3951, 0.2, 0.35], [5274, 0.12, 0.25], [6900, 0.06, 0.15]].forEach(([f, a, d]) => {
        const g = this._g(this._pan(k ? 0.2 : -0.2, out));
        this._o('sine', f * p * k2, t + dt, d + 0.1, g);
        this._perc(g.gain, t + dt, 0.001, a * (k ? 0.7 : 1), d);
      });
    });
    const ta = t + 0.5;
    const env = this._g(out);
    const o = this._o('sawtooth', 165 * p, ta, 0.8, null);
    o.frequency.linearRampToValueAtTime(120 * p, ta + 0.7);
    [[800, 5, 1], [1200, 6, 0.6], [2500, 8, 0.2]].forEach(([f, q, a]) => o.connect(this._f('bandpass', f * p, q, this._g(env, a))));
    const br = this._g(env, 0.5);
    this._n('white', ta, 0.8, this._f('bandpass', 1100 * p, 1, br));
    this._ahr(env.gain, ta, 0.08, 0.55, 0.3, 0.35);
  }
  _tone(out, t, f, type, a, d, attack = 0.004) {
    const g = this._g(out);
    this._o(type, f, t, d + attack + 0.05, g);
    this._perc(g.gain, t, attack, a, d);
  }
  _s_ui_click(out, t, p) {
    const g = this._g(out);
    const o = this._o('sine', 1500 * p, t, 0.07, g);
    o.frequency.exponentialRampToValueAtTime(900 * p, t + 0.03);
    this._perc(g.gain, t, 0.002, 0.8, 0.045);
  }
  _s_ui_open(out, t, p) {
    this._tone(out, t, 660 * p, 'triangle', 0.6, 0.18);
    this._tone(out, t + 0.07, 990 * p, 'triangle', 0.6, 0.25);
    this._tone(out, t + 0.07, 1980 * p, 'sine', 0.12, 0.15);
  }
  _s_ui_close(out, t, p) {
    this._tone(out, t, 880 * p, 'triangle', 0.55, 0.16);
    this._tone(out, t + 0.07, 587 * p, 'triangle', 0.6, 0.22);
  }
  _s_error(out, t, p) {
    const lp = this._f('lowpass', 1400, 0.7, out);
    this._tone(lp, t, 311 * p, 'triangle', 0.8, 0.22, 0.01);
    this._tone(lp, t + 0.14, 233 * p, 'triangle', 0.8, 0.35, 0.01);
  }
  _s_discover(out, t, p) {
    const notes = [67, 71, 74];
    notes.forEach((m, i) => this._kalimba(out, t + i * 0.16, mtof(m) * p, i === 2 ? 1 : 0.8, i === 2 ? 2 : 1.2));
    const pad = this._g(this._f('lowpass', 1500, 0.7, out));
    [55, 62, 71].forEach((m) => {
      this._o('triangle', mtof(m) * p, t + 0.3, 2.2, pad);
      this._o('triangle', mtof(m) * p * 1.004, t + 0.3, 2.2, pad);
    });
    this._ahr(pad.gain, t + 0.3, 0.3, 0.12, 0.4, 1.3);
  }
  _brass(out, t, f, len, amp) {
    const env = this._g(out);
    const lp = this._f('lowpass', 500, 1.2, env);
    lp.frequency.setValueAtTime(500, t);
    lp.frequency.linearRampToValueAtTime(1900, t + 0.12);
    lp.frequency.linearRampToValueAtTime(1300, t + len);
    const vib = this._o('sine', 5, t, len + 0.5, null);
    const vd = this._g(null, 0);
    vd.gain.setValueAtTime(0, t);
    vd.gain.linearRampToValueAtTime(f * 0.006, t + len * 0.8);
    vib.connect(vd);
    [1, 1.003].forEach((d) => {
      const o = this._o('sawtooth', f * d * 0.985, t, len + 0.5, lp);
      o.frequency.linearRampToValueAtTime(f * d, t + 0.06);
      vd.connect(o.frequency);
    });
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(amp, t + 0.07);
    env.gain.linearRampToValueAtTime(amp * 0.8, t + len);
    env.gain.linearRampToValueAtTime(0, t + len + 0.35);
  }
  _s_quest(out, t, p) {
    // alphorn-ish call on natural harmonics of F, then a held chord
    const seq = [[60, 0, 0.28], [65, 0.3, 0.28], [69, 0.6, 0.28], [72, 0.9, 1.2]];
    for (const [m, dt, len] of seq) this._brass(out, t + dt, mtof(m) * p, len, 0.35);
    this._brass(out, t + 0.9, mtof(65) * p, 1.2, 0.2);
    this._brass(out, t + 0.9, mtof(53) * p, 1.2, 0.22);
    [77, 81, 84].forEach((m, i) => this._kalimba(out, t + 1.0 + i * 0.12, mtof(m) * p, 0.5, 1.5));
  }
  _s_whistle(out, t, p) {
    const note = (ti, f0, f1, f2, len) => {
      const g = this._g(out);
      const o = this._o('sine', f0 * p, ti, len + 0.05, g);
      o.frequency.exponentialRampToValueAtTime(f1 * p, ti + len * 0.45);
      o.frequency.exponentialRampToValueAtTime(f2 * p, ti + len);
      const vib = this._o('sine', 7, ti, len, null);
      vib.connect(this._g(o.frequency, 18 * p));
      this._ahr(g.gain, ti, 0.03, 0.55, len - 0.09, 0.06);
      const b = this._g(out);
      this._n('white', ti, len, this._f('bandpass', f1 * p, 3, b));
      this._ahr(b.gain, ti, 0.03, 0.08, len - 0.09, 0.06);
    };
    note(t, 1500, 2300, 2350, 0.24);
    note(t + 0.34, 1600, 2500, 1850, 0.4);
  }

  // music instruments (also used by a few jingles)
  _kalimba(out, t, f, vel = 1, decay = 1.6) {
    const g = this._g(out);
    this._o('sine', f, t, decay + 0.1, g);
    this._perc(g.gain, t, 0.003, 0.3 * vel, decay);
    const h = this._g(out);
    this._o('sine', f * 2.01, t, 0.4, h);
    this._perc(h.gain, t, 0.002, 0.08 * vel, 0.3);
    const m = this._g(out);
    this._o('sine', f * 5.4, t, 0.12, m);
    this._perc(m.gain, t, 0.001, 0.05 * vel, 0.07);
  }
  _dulcimer(out, t, f, vel = 1, decay = 2.2) {
    const lp = this._f('lowpass', 3800, 0.7, out);
    lp.frequency.setValueAtTime(3800, t);
    lp.frequency.exponentialRampToValueAtTime(1100, t + 0.6);
    [0.9983, 1.0017].forEach((d) => {
      const g = this._g(lp);
      this._o('triangle', f * d, t, decay + 0.1, g);
      this._perc(g.gain, t, 0.002, 0.16 * vel, decay);
    });
    const h = this._g(lp);
    this._o('sine', f * 2, t, 0.7, h);
    this._perc(h.gain, t, 0.002, 0.08 * vel, 0.6);
    const n = this._g(out);
    this._n('white', t, 0.03, this._f('bandpass', Math.min(f * 3, 8000), 2, n));
    this._perc(n.gain, t, 0.001, 0.05 * vel, 0.015);
  }

  // ------------------------------------------------------------- ambience
  _buildAmbience() {
    const L = (this._amb = {});
    // wind
    L.windG = this._g(this.outdoor);
    L.windLp = this._f('lowpass', 1200, 0.5, L.windG);
    L.windBp = this._f('bandpass', 400, 0.6, L.windLp);
    this._loop('brown', L.windBp);
    L.whistleG = this._g(this.outdoor);
    L.whistle1 = this._f('bandpass', 1000, 18, L.whistleG);
    L.whistle2 = this._f('bandpass', 1500, 22, this._g(L.whistleG, 0.6));
    const ws = this._g(null, 1); ws.connect(L.whistle1); ws.connect(L.whistle2);
    this._loop('pink', ws);
    // rain
    L.rainG = this._g(this.outdoor);
    this._loop('white', this._f('highpass', 1200, 0.5, this._f('lowpass', 8000, 0.5, L.rainG)));
    L.rainLowG = this._g(this.outdoor);
    this._loop('pink', this._f('lowpass', 900, 0.5, L.rainLowG));
    // water
    L.waterLowG = this._g(this.outdoor);
    this._loop('brown', this._f('bandpass', 380, 0.9, L.waterLowG));
    L.waterHiG = this._g(this.outdoor);
    L.waterBp = this._f('bandpass', 1200, 3, L.waterHiG);
    this._loop('white', L.waterBp);
    // fire (not muffled — it's in the room with you)
    L.fireG = this._g(this.ambBus);
    this._loop('brown', this._f('lowpass', 260, 0.7, L.fireG));

    this._lv = { wind: 0, rain: 0, forest: 0, altitude: 0, night: 0, water: 0, snow: 0, indoors: 0, fire: 0 };
    this._gust = 0.5; this._gustTarget = 0.5; this._gustT = 0;
    this._whF = 1000; this._whTarget = 1000; this._whT = 0;
    this._paramT = 1;
    this._ev = {};
    this._thunderPrev = false; this._thunderLast = -99;
    this._species = [
      { type: 'chirp', f: rand(3300, 4300) },
      { type: 'trill', f: rand(2600, 3500), rate: rand(18, 28) },
      { type: 'twonote', f: rand(2700, 3300), r: rand(0.72, 0.82) },
      { type: 'warble', f: rand(2200, 2900), mod: rand(9, 14) },
      { type: 'coo', f: rand(520, 680) },
      { type: 'sweep', f: rand(3000, 3800) },
    ];
    this._crickets = [0, 1, 2].map(() => ({
      f: rand(4200, 5000), period: rand(0.55, 0.95), pulses: irand(3, 4), pan: rand(-0.8, 0.8), next: 0,
    }));
  }

  update(dt, state) {
    if (!this._built) return;
    try { this._update(dt, state); } catch (e) { /* never throw into the game loop */ }
  }

  _update(dt, state) {
    const s = state || {};
    dt = clamp(num(dt, 0.016), 0, 0.5);
    const T = {
      wind: clamp(num(s.wind)), rain: clamp(num(s.rain)), forest: clamp(num(s.forest)),
      altitude: clamp(num(s.altitude)), night: clamp(num(s.night)), water: clamp(num(s.water)),
      snow: clamp(num(s.snow)), indoors: clamp(num(s.indoors)), fire: clamp(num(s.fire)),
    };
    const lv = this._lv;
    const k = 1 - Math.exp(-dt / 1.2);
    for (const key in T) lv[key] += (T[key] - lv[key]) * k;

    // gusting & whistle drift
    this._gustT -= dt;
    if (this._gustT <= 0) { this._gustTarget = rand(0.15, 1); this._gustT = rand(1.5, 5); }
    this._gust += (this._gustTarget - this._gust) * (1 - Math.exp(-dt / 1.1));
    this._whT -= dt;
    if (this._whT <= 0) { this._whTarget = rand(700, 1500); this._whT = rand(2, 6); }
    this._whF += (this._whTarget - this._whF) * (1 - Math.exp(-dt / 2));

    const now = this.ctx.currentTime;
    const I = lv.indoors;
    const FI = Math.max(I, lv.fire); // fire crackle: brewery hearth or a nearby campfire
    this._paramT += dt;
    if (this._paramT >= 0.05) {
      this._paramT = 0;
      const A = this._amb, tc = 0.08, g = this._gust;
      const set = (param, v, c = tc) => param.setTargetAtTime(v, now, c);
      set(A.windG.gain, lv.wind * (0.2 + 0.8 * g) * (1 + 0.4 * lv.altitude));
      set(A.windBp.frequency, 220 + 380 * g + 500 * lv.altitude);
      set(A.windLp.frequency, 900 + 1400 * lv.altitude * g);
      set(A.whistleG.gain, lv.wind * lv.altitude * g * g * 0.5);
      set(A.whistle1.frequency, this._whF * (0.9 + 0.2 * g));
      set(A.whistle2.frequency, this._whF * 1.5 * (0.9 + 0.2 * g));
      set(A.rainG.gain, lv.rain * 0.11);
      set(A.rainLowG.gain, lv.rain * lv.rain * 0.3);
      set(A.waterLowG.gain, lv.water * 0.6);
      set(A.waterHiG.gain, lv.water * 0.3);
      set(A.waterBp.frequency, rand(800, 2000), 0.03);
      set(A.fireG.gain, FI * 0.3);
      set(this.muffle.frequency, 18000 * Math.pow(450 / 18000, I) * Math.pow(0.3, lv.snow * (1 - I)));
      set(this.outdoor.gain, 1 - 0.55 * I);
    }

    // stochastic events
    const day = 1 - lv.night;
    const dry = 1 - 0.75 * lv.rain;
    this._poisson('bird', lv.forest * day * dry * 0.7 + 0.05 * day * dry * (1 - lv.altitude), dt,
      () => this._bird(lv.forest * 0.6 + 0.2));
    this._poisson('drip', lv.rain * (6 + 8 * lv.forest), dt, () => this._drip(lv.rain));
    this._poisson('bubble', lv.water * 5, dt, () => this._ambBubble(lv.water));
    this._poisson('crackle', FI * 7, dt, () => this._crackle(FI, false));
    this._poisson('pop', FI * 0.35, dt, () => this._crackle(FI, true));
    this._poisson('owl', lv.night * (1 - lv.rain) * 0.03, dt, () => this._owl(lv.night));
    const cr = lv.night * (1 - 0.7 * lv.rain) * (1 - lv.snow) * (1 - 0.6 * lv.altitude);
    if (cr > 0.02) {
      for (const c of this._crickets) {
        if (c.next < now - 1) c.next = now + rand(0, c.period);
        while (c.next < now + 0.1) {
          this._cricket(c, Math.max(c.next, now), cr);
          c.next += c.period * rand(0.92, 1.08);
        }
      }
    }
    // thunder: rising edge, rate-limited
    const th = !!s.thunder;
    if (th && !this._thunderPrev && now - this._thunderLast > 2.5) { this._thunderLast = now; this._thunder(); }
    this._thunderPrev = th;

    this._musicTick(now + 0.3);
  }

  _poisson(key, rate, dt, fn) {
    const e = this._ev;
    e[key] = (e[key] ?? rand(0, 1)) - dt;
    if (e[key] <= 0) {
      if (rate > 1e-3) { fn(); e[key] = Math.min(8, -Math.log(1 - Math.random()) / rate); } else e[key] = 0.5;
    }
  }

  _ambVoice(vol, pan, dur, dest = this.outdoor) {
    return this._voice('amb', dest, vol, pan, dur);
  }

  _bird(level) {
    const sp = pick(this._species);
    const out0 = this._ambVoice(level * rand(0.3, 1) * 0.35, rand(-0.9, 0.9), 1.6);
    if (!out0) return;
    const out = this._f('lowpass', rand(3500, 12000), 0.5, out0);
    const t = this.ctx.currentTime + 0.02;
    const f = sp.f * rand(0.96, 1.04);
    const sine = (ti, f0, f1, len, a) => {
      const g = this._g(out);
      const o = this._o('sine', f0, ti, len + 0.02, g);
      o.frequency.exponentialRampToValueAtTime(f1, ti + len);
      this._perc(g.gain, ti, Math.min(0.01, len * 0.3), a, len);
      return o;
    };
    if (sp.type === 'chirp') {
      const n = irand(2, 5);
      for (let i = 0; i < n; i++) sine(t + i * rand(0.09, 0.13), f * 1.15, f * 0.7, 0.06, 0.5);
    } else if (sp.type === 'trill') {
      const len = rand(0.4, 0.9);
      const g = this._g(out);
      const am = this._g(g, 0.5);
      const o = this._o('sine', f, t, len, am);
      o.frequency.linearRampToValueAtTime(f * rand(0.85, 1.1), t + len);
      this._o('square', sp.rate, t, len, this._g(am.gain, 0.5));
      this._ahr(g.gain, t, 0.05, 0.6, len - 0.15, 0.1);
    } else if (sp.type === 'twonote') {
      const reps = irand(1, 3);
      for (let i = 0; i < reps; i++) {
        const ti = t + i * 0.45;
        sine(ti, f, f * 0.98, 0.14, 0.5);
        sine(ti + 0.18, f * sp.r, f * sp.r * 0.97, 0.18, 0.45);
      }
    } else if (sp.type === 'warble') {
      const len = rand(0.5, 0.9);
      const g = this._g(out);
      const o = this._o('sine', f, t, len, g);
      this._o('sine', sp.mod * rand(0.9, 1.1), t, len, this._g(o.frequency, f * 0.15));
      this._ahr(g.gain, t, 0.04, 0.45, len - 0.12, 0.08);
    } else if (sp.type === 'coo') {
      const g = this._g(out);
      [0, 0.45, 0.75].forEach((dt, i) => {
        const ti = t + dt;
        const o = this._o('sine', f * (i ? 0.92 : 1), ti, 0.36, g);
        o.frequency.linearRampToValueAtTime(f * (i ? 0.88 : 0.96), ti + 0.3);
      });
      g.gain.setValueAtTime(0, t);
      [0, 0.45, 0.75].forEach((dt) => {
        g.gain.linearRampToValueAtTime(0, t + dt);
        g.gain.linearRampToValueAtTime(0.9, t + dt + 0.06);
        g.gain.linearRampToValueAtTime(0, t + dt + 0.28);
      });
    } else { // sweep
      sine(t, f * 0.7, f * 1.25, 0.35, 0.4);
      if (Math.random() < 0.5) sine(t + 0.45, f * 0.75, f * 1.3, 0.3, 0.35);
    }
  }

  _drip(level) {
    const out = this._ambVoice(level * rand(0.3, 1) * 0.18, rand(-1, 1), 0.2);
    if (!out) return;
    const t = this.ctx.currentTime + rand(0.01, 0.05);
    const f = rand(1500, 3800);
    const g = this._g(out);
    const o = this._o('sine', f, t, 0.05, g);
    o.frequency.exponentialRampToValueAtTime(f * 0.5, t + 0.03);
    this._perc(g.gain, t, 0.002, 1, 0.03);
  }

  _ambBubble(level) {
    const out = this._ambVoice(level * rand(0.3, 1) * 0.2, rand(-0.6, 0.6), 0.2);
    if (!out) return;
    this._bubble(out, this.ctx.currentTime + rand(0.01, 0.05), rand(400, 1100), 1);
  }

  _crackle(level, pop) {
    const out = this._ambVoice(level * (pop ? 0.5 : rand(0.1, 0.35)), rand(-0.3, 0.3), 0.2, this.ambBus);
    if (!out) return;
    const t = this.ctx.currentTime + rand(0.01, 0.05);
    const g = this._g(out);
    this._n('white', t, 0.05, this._f(pop ? 'bandpass' : 'highpass', pop ? 900 : rand(1500, 3500), 1, g));
    this._perc(g.gain, t, 0.001, 1, pop ? 0.04 : rand(0.005, 0.02));
  }

  _owl(level) {
    const out0 = this._ambVoice(level * 0.35, rand(-0.8, 0.8), 2.5);
    if (!out0) return;
    const out = this._f('lowpass', 900, 0.7, out0);
    const t = this.ctx.currentTime + 0.05;
    const f = rand(340, 420);
    [[0, 0.45], [0.75, 0.2], [1.0, 0.6]].forEach(([dt, len]) => {
      const g = this._g(out);
      const o = this._o('sine', f, t + dt, len + 0.1, g);
      o.frequency.linearRampToValueAtTime(f * 0.93, t + dt + len);
      this._ahr(g.gain, t + dt, 0.06, 0.8, len - 0.12, 0.08);
    });
  }

  _cricket(c, t, level) {
    const out = this._ambVoice(level * 0.05, c.pan, 0.3);
    if (!out) return;
    const g = this._g(out);
    this._o('sine', c.f, t, 0.2, g);
    g.gain.setValueAtTime(0, t);
    for (let i = 0; i < c.pulses; i++) {
      const ti = t + i * 0.032;
      g.gain.setValueAtTime(0, ti);
      g.gain.linearRampToValueAtTime(1, ti + 0.004);
      g.gain.linearRampToValueAtTime(0, ti + 0.02);
    }
  }

  _thunder() {
    const out = this._ambVoice(0.9, rand(-0.5, 0.5), 7, this.ambBus);
    if (!out) return;
    const t = this.ctx.currentTime + rand(0.05, 0.4);
    const near = Math.random() < 0.4;
    const g = this._g(out);
    const lp = this._f('lowpass', near ? 400 : 180, 0.7, g);
    lp.frequency.exponentialRampToValueAtTime(120, t + 5);
    this._n('brown', t, 6, lp);
    g.gain.setValueAtTime(0, t);
    let ti = t;
    for (let i = 0; i < 5; i++) {
      ti += rand(0.2, 0.9);
      g.gain.linearRampToValueAtTime(rand(0.4, 1) * (1 - i * 0.15), ti);
    }
    g.gain.linearRampToValueAtTime(0, t + 5.8);
    if (near) {
      const c = this._g(out);
      this._n('white', t, 0.4, this._f('lowpass', 3000, 0.7, c));
      this._perc(c.gain, t, 0.005, 0.5, 0.3);
    }
  }

  // ------------------------------------------------------------- music
  setMusic(mood) {
    if (!(mood in MOODS) && mood !== 'none') return;
    if (!this._built) { this._mood = mood; return; }
    if (mood === this._mood) return;
    this._mood = mood;
    const now = this.ctx.currentTime;
    const fade = 3;
    if (this._music) {
      const old = this._music;
      old.bus.gain.cancelScheduledValues(now);
      old.bus.gain.setValueAtTime(old.bus.gain.value, now);
      old.bus.gain.linearRampToValueAtTime(0, now + fade);
      if (!this._offline) setTimeout(() => { try { old.bus.disconnect(); } catch (e) { /* */ } }, (fade + 6) * 1000);
      this._music = null;
    }
    if (mood === 'none') return;
    const cfg = MOODS[mood];
    const bus = this._g(this.musicBus, 0);
    bus.gain.setValueAtTime(0, now);
    bus.gain.linearRampToValueAtTime(1, now + fade);
    this._music = {
      cfg, bus, nextNote: now + rand(1.5, 3), nextChord: now + 0.1, chordIdx: -1,
      chord: cfg.chords[0], phrase: 0, deg: irand(0, cfg.scale.length),
    };
  }

  _musicTick(horizon) {
    const m = this._music;
    if (!m) return;
    const now = this.ctx.currentTime;
    const c = m.cfg;
    if (m.nextChord < now - 2) m.nextChord = now;
    if (m.nextNote < now - 2) m.nextNote = now + 0.1;
    let guard = 0;
    while (m.nextChord <= horizon && guard++ < 50) {
      const t = Math.max(m.nextChord, now);
      m.chordIdx = (m.chordIdx + 1 + (Math.random() < 0.25 ? 1 : 0)) % c.chords.length;
      m.chord = c.chords[m.chordIdx];
      const len = rand(c.chordEvery[0], c.chordEvery[1]);
      if (c.pad && !(c.padSkip && Math.random() < c.padSkip)) this._pad(m.bus, t, m.chord.map((x) => mtof(c.root - 12 + x)), len + 3, c.pad, c.padLp);
      if (c.drone) this._accordion(m.bus, t, [c.root - 12, c.root - 5, c.root + m.chord[2] - 12].map(mtof), len + 1.5, c.drone);
      if (c.bass) this._bass(m.bus, t, mtof(c.root - 24 + ((m.chord[0] % 12) + 12) % 12), c.bass);
      m.nextChord = t + len;
    }
    guard = 0;
    const scale = c.scale, n = scale.length;
    while (m.nextNote <= horizon && guard++ < 50) {
      const t = Math.max(m.nextNote, now);
      if (m.phrase <= 0) {
        // rest between phrases, then start a new one
        m.phrase = irand(c.phrase[0], c.phrase[1]);
        m.nextNote = t + c.beat * rand(c.rest[0], c.rest[1]);
        continue;
      }
      m.phrase--;
      m.deg += pick([-2, -1, -1, 0, 1, 1, 2]);
      const hi = 2 * n - 1; // two-octave melodic range above the root
      if (m.deg < 0) m.deg = 1;
      if (m.deg > hi) m.deg = hi - 1;
      const oct = Math.floor(m.deg / n), idx = m.deg % n;
      let midi = c.root + oct * 12 + scale[idx];
      if (m.phrase === 0) { // phrase ending: snap to nearest chord tone
        const pcs = m.chord.map((x) => ((x % 12) + 12) % 12);
        let best = midi, bd = 99;
        for (let d = -3; d <= 3; d++) {
          if (pcs.includes((((midi + d - c.root) % 12) + 12) % 12) && Math.abs(d) < bd) { bd = Math.abs(d); best = midi + d; }
        }
        midi = best;
      }
      if (Math.random() < c.density) {
        const vel = c.vel * rand(0.6, 1) * (m.phrase === 0 ? 1 : 0.85);
        this._musNote(m.bus, t, mtof(midi), pick(c.inst), vel);
        if (c.bass && Math.random() < 0.08) this._musNote(m.bus, t, mtof(midi - 5), pick(c.inst), vel * 0.5);
      }
      m.nextNote = t + c.beat * pick(c.rhythm) * rand(0.97, 1.05);
    }
  }

  _musNote(bus, t, f, inst, vel) {
    const out = this._voice('mus', bus, 1, rand(-0.4, 0.4), 3);
    if (!out) return;
    if (inst === 'dulcimer') this._dulcimer(out, t, f, vel);
    else this._kalimba(out, t, f, vel);
  }

  _pad(bus, t, freqs, len, amp, lpf) {
    const out = this._voice('mus', bus, 1, 0, len + 1);
    if (!out) return;
    const env = this._g(out);
    const lp = this._f('lowpass', lpf, 0.6, env);
    for (const f of freqs) {
      this._o('triangle', f * 0.9965, t, len + 0.2, lp);
      this._o('triangle', f * 1.0035, t, len + 0.2, lp);
    }
    const a = amp * 0.05 / Math.sqrt(freqs.length);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(a, t + len * 0.35);
    env.gain.setValueAtTime(a, t + len * 0.6);
    env.gain.linearRampToValueAtTime(0, t + len);
  }

  _accordion(bus, t, freqs, len, amp) {
    const out = this._voice('mus', bus, 1, 0, len + 1);
    if (!out) return;
    const env = this._g(out);
    const lp = this._f('lowpass', 1300, 0.8, env);
    for (const f of freqs) {
      this._o('sawtooth', f * 0.996, t, len + 0.2, this._g(lp, 0.5));
      this._o('square', f * 1.004, t, len + 0.2, this._g(lp, 0.3));
    }
    const a = amp * 0.035 / Math.sqrt(freqs.length);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(a, t + 1.5);
    env.gain.setValueAtTime(a, t + len - 2);
    env.gain.linearRampToValueAtTime(0, t + len);
  }

  _bass(bus, t, f, amp) {
    const out = this._voice('mus', bus, 1, 0, 3);
    if (!out) return;
    const g = this._g(this._f('lowpass', 600, 0.7, out));
    this._o('triangle', f, t, 2.6, g);
    this._perc(g.gain, t, 0.01, 0.35 * amp, 2.4);
  }

  // ------------------------------------------------------------- testing
  // Render something into an OfflineAudioContext. fn(engine) sets things up at t=0.
  // Starts fn at t=`at` because Chrome's compressor needs a moment to settle after creation.
  static async renderOffline(fn, seconds = 3, { dry = false, sampleRate = 44100, at = 0.3 } = {}) {
    const ctx = new OfflineAudioContext(2, Math.ceil((seconds + at) * sampleRate), sampleRate);
    const e = new AudioEngine();
    e._build(ctx, true, { dry });
    ctx.suspend(at).then(async () => { try { await fn(e); } finally { ctx.resume(); } });
    return ctx.startRendering();
  }

  // Current output peak (0..1+) from the live analyser — handy for meters/tests.
  getPeak() {
    if (!this._built) return 0;
    const a = this.analyser;
    if (!this._peakBuf) this._peakBuf = new Float32Array(a.fftSize);
    a.getFloatTimeDomainData(this._peakBuf);
    let p = 0;
    for (const v of this._peakBuf) { const x = Math.abs(v); if (x > p) p = x; }
    return p;
  }
}

export default AudioEngine;
