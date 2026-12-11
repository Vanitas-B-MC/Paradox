// Musique d'ambiance générative + bruitages, tout en Web Audio (aucun fichier).

const SCALES = [
  [0, 2, 4, 7, 9], // pentatonique majeure
  [0, 3, 5, 7, 10], // pentatonique mineure
  [0, 2, 4, 6, 7, 9, 11], // lydien
];

const midi = (n) => 440 * 2 ** ((n - 69) / 12);

export class Sound {
  constructor() {
    this.ctx = null;
    this.volume = 0.7;
    this.muted = false;
    this.root = 50;
    this.scale = SCALES[0];
    this.chordTimer = 0;
    this.noteTimer = 2;
    this.step = 0;
    try {
      const s = JSON.parse(localStorage.getItem('paradox-son') || '{}');
      if (typeof s.volume === 'number') this.volume = s.volume;
      this.muted = !!s.muted;
    } catch {
      /* rien */
    }
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      const c = new AC();
      this.ctx = c;
      this.master = c.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(c.destination);
      // réverbération : réponse impulsionnelle générée
      this.reverb = c.createConvolver();
      const len = c.sampleRate * 3.5;
      const ir = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.6;
      }
      this.reverb.buffer = ir;
      this.wet = c.createGain();
      this.wet.gain.value = 0.55;
      this.reverb.connect(this.wet).connect(this.master);
      this.musicBus = c.createGain();
      this.musicBus.gain.value = 0.5;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2200;
      this.musicBus.connect(lp);
      lp.connect(this.master);
      lp.connect(this.reverb);
      this.sfxBus = c.createGain();
      this.sfxBus.connect(this.master);
      this.sfxBus.connect(this.reverb);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return true;
  }

  save() {
    try {
      localStorage.setItem('paradox-son', JSON.stringify({ volume: this.volume, muted: this.muted }));
    } catch {
      /* rien */
    }
  }

  setVolume(v) {
    this.volume = v;
    if (this.master && !this.muted) this.master.gain.value = v;
    this.save();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : this.volume;
    this.save();
    return this.muted;
  }

  // Chaque dimension a sa tonalité et son mode
  setRoom(n) {
    const roots = [50, 53, 48, 52, 45, 55, 47, 50, 54, 51, 49, 46, 52];
    const modes = [0, 2, 0, 1, 2, 1, 2, 0, 2, 0, 1, 2, 1];
    this.root = roots[n % roots.length];
    this.scale = SCALES[modes[n % modes.length]];
    this.chordTimer = 0;
  }

  voice(freq, { type = 'sine', dur = 1, vol = 0.1, attack = 0.02, delay = 0, bus = 'sfx', slide = null, detune = 0 }) {
    if (!this.ctx) return;
    const c = this.ctx;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.detune.value = detune;
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + dur);
    o.connect(g).connect(bus === 'music' ? this.musicBus : this.sfxBus);
    o.start(t);
    o.stop(t + attack + dur + 0.1);
  }

  noise({ dur = 0.4, vol = 0.1, freq = 1000, q = 1, type = 'bandpass', sweep = null, delay = 0 }) {
    if (!this.ctx) return;
    const c = this.ctx;
    const t = c.currentTime + delay;
    const buf = c.createBuffer(1, c.sampleRate * dur, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource();
    s.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur);
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.sfxBus);
    s.start(t);
  }

  note(deg, oct = 0) {
    const sc = this.scale;
    const o = Math.floor(deg / sc.length);
    const i = ((deg % sc.length) + sc.length) % sc.length;
    return midi(this.root + sc[i] + 12 * (o + oct));
  }

  // Musique : nappes lentes + notes de cristal éparses
  update(dt) {
    if (!this.ctx) return;
    this.chordTimer -= dt;
    if (this.chordTimer <= 0) {
      this.chordTimer = 8;
      const prog = [0, 3, 4, 2];
      const deg = prog[this.step % prog.length];
      this.step++;
      for (const k of [0, 2, 4]) {
        const f = this.note(deg + k, -1);
        this.voice(f, { type: 'triangle', dur: 9, vol: 0.035, attack: 3, bus: 'music', detune: -6 });
        this.voice(f, { type: 'sine', dur: 9, vol: 0.03, attack: 3, bus: 'music', detune: 7 });
      }
      this.voice(this.note(deg, -2), { type: 'sine', dur: 9, vol: 0.05, attack: 2.5, bus: 'music' });
    }
    this.noteTimer -= dt;
    if (this.noteTimer <= 0) {
      this.noteTimer = 1.2 + Math.random() * 3;
      const deg = Math.floor(Math.random() * 8);
      this.voice(this.note(deg, 1), { type: 'sine', dur: 2.5, vol: 0.025, attack: 0.01, bus: 'music' });
    }
  }

  // ------------------------------------------------------------ Bruitages
  gravity() {
    this.noise({ dur: 0.7, vol: 0.18, freq: 300, sweep: 2400, q: 2 });
    this.voice(this.note(0, 0), { type: 'sine', dur: 0.7, vol: 0.08, slide: this.note(4, 1) });
  }
  pick() { this.voice(this.note(2, 1), { type: 'triangle', dur: 0.15, vol: 0.08 }); this.voice(this.note(4, 1), { type: 'sine', dur: 0.2, vol: 0.06, delay: 0.05 }); }
  drop() { this.voice(this.note(4, 0), { type: 'triangle', dur: 0.2, vol: 0.07, slide: this.note(0, 0) }); }
  plateOn() { this.voice(this.note(0, 1), { dur: 0.6, vol: 0.09 }); this.voice(this.note(4, 1), { dur: 0.8, vol: 0.07, delay: 0.08 }); }
  plateOff() { this.voice(this.note(4, 0), { dur: 0.5, vol: 0.06 }); this.voice(this.note(1, 0), { dur: 0.6, vol: 0.05, delay: 0.08 }); }
  door(open) { this.noise({ dur: 0.9, vol: 0.12, freq: open ? 200 : 900, sweep: open ? 900 : 200, q: 1.5 }); }
  recStart() { [0, 0.15, 0.3].forEach((d) => this.voice(1200, { type: 'square', dur: 0.06, vol: 0.03, delay: d })); }
  recEnd() { this.voice(this.note(0, 1), { dur: 1.2, vol: 0.08, slide: this.note(4, 2) }); this.noise({ dur: 1, vol: 0.06, freq: 3000, sweep: 600 }); }
  teleport() { this.noise({ dur: 0.5, vol: 0.08, freq: 4000, sweep: 800, q: 3 }); this.voice(this.note(4, 2), { dur: 0.6, vol: 0.05 }); }
  jump() { this.voice(220, { type: 'sine', dur: 0.12, vol: 0.04, slide: 330 }); }
  land(force) { this.noise({ dur: 0.18, vol: Math.min(0.25, force * 0.012), freq: 180, type: 'lowpass' }); }
  respawn() { this.noise({ dur: 1.2, vol: 0.12, freq: 3000, sweep: 200, q: 1 }); }
  exit() { [0, 2, 4, 7, 9].forEach((d, i) => this.voice(this.note(d, 1), { type: 'triangle', dur: 1.6, vol: 0.07, delay: i * 0.12 })); }
  illusion() {
    [0, 2, 4, 7, 9].forEach((d, i) => this.voice(this.note(d, 2), { type: 'sine', dur: 1.6, vol: 0.05, delay: i * 0.07 }));
    this.noise({ dur: 0.9, vol: 0.08, freq: 500, sweep: 5200, q: 3 });
  }
  click() { this.voice(1800, { type: 'square', dur: 0.03, vol: 0.02 }); }
}
