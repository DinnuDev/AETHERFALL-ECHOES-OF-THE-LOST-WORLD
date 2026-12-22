const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

/**
 * Original score, composed as data and performed live. Each place has a mode,
 * a chord cycle and a motif; layers join as the danger rises:
 *   0 explore   pads and motif      1 combat   + bass and pulse     2 boss   + drums and counter-line
 */
const SCORES = {
  menu: { bpm: 58, root: 50, chords: [[0, 7, 14, 16], [-4, 8, 12, 15], [-2, 5, 14, 17], [-5, 7, 11, 14]], motif: [19, null, null, 16, null, null, 14, null, null, null, 12, null, 14, null, null, null], bright: 900, pluck: 0.8 },
  garden: { bpm: 84, root: 50, chords: [[0, 7, 14, 18], [2, 9, 14, 18], [-5, 7, 11, 14], [-3, 9, 12, 16]], motif: [14, null, 18, null, 21, null, 19, 18, null, null, 14, null, 16, null, null, null], bright: 1300, pluck: 1 },
  archive: { bpm: 76, root: 48, chords: [[0, 7, 14, 15], [-4, 8, 15, 19], [3, 10, 14, 19], [-2, 5, 14, 17]], motif: [22, null, null, 19, null, 15, null, null, 14, null, null, 15, null, null, 19, null], bright: 1000, pluck: 1 },
  frost: { bpm: 80, root: 52, chords: [[0, 7, 11, 16], [-3, 9, 12, 16], [-5, 7, 14, 16], [2, 9, 14, 17]], motif: [23, null, null, null, 19, null, 21, null, 16, null, null, 19, null, null, null, null], bright: 1500, pluck: 1.1 },
  ember: { bpm: 88, root: 50, chords: [[0, 7, 12, 16], [1, 8, 13, 17], [-2, 7, 10, 14], [1, 8, 12, 17]], motif: [12, null, 13, 16, null, null, 17, null, 16, null, 13, null, 12, null, null, 10], bright: 1000, pluck: 0.95 },
  machine: { bpm: 96, root: 45, chords: [[0, 7, 12, 15], [0, 8, 12, 15], [1, 8, 13, 17], [-2, 7, 10, 14]], motif: [12, null, null, 12, null, 13, null, null, 15, null, null, 13, null, null, 12, null], bright: 700, pluck: 0.7, metal: true },
  throne: { bpm: 92, root: 47, chords: [[0, 7, 12, 15], [-4, 8, 12, 15], [3, 10, 15, 19], [-2, 7, 10, 17]], motif: [15, null, 19, null, 22, null, null, 19, 24, null, 22, null, 19, null, 17, null], bright: 1100, pluck: 1 },
};

export class Music {
  constructor(ctx, out, verb, noise) {
    this.c = ctx; this.noise = noise; const g = (v, ...to) => { const n = ctx.createGain(); n.gain.value = v; to.forEach((t) => n.connect(t)); return n; };
    this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 18000; this.lp.connect(out); const send = g(0.5, verb); this.lp.connect(send);
    this.bus = { pad: g(0.5, this.lp), motif: g(0.42, this.lp), bass: g(0, this.lp), pulse: g(0, this.lp), drums: g(0, this.lp), lead: g(0, this.lp) }; this.level = 0; this.step = 0; this.next = 0; this.score = null;
  }
  setTheme(name) { const s = SCORES[name] || SCORES.menu; if (s === this.score) return; this.score = s; this.step = 0; this.next = this.c.currentTime + 0.25; this.setIntensity(0); }
  setIntensity(n) { if (n === this.level && this.set) return; this.set = true; this.level = n; const t = this.c.currentTime, v = { pad: [0.5, 0.36, 0.32], motif: [0.42, 0.3, 0.26], bass: [0, 0.5, 0.6], pulse: [0, 0.3, 0.34], drums: [0, 0.42, 0.72], lead: [0, 0, 0.3] }; for (const k in v) this.bus[k].gain.setTargetAtTime(v[k][n], t, n ? 0.35 : 1.6); }
  muffle(on) { this.lp.frequency.setTargetAtTime(on ? 420 : 18000, this.c.currentTime, 0.15); }

  update() { if (!this.score || this.c.state !== 'running') return; if (this.next < this.c.currentTime - 0.3) this.next = this.c.currentTime + 0.05; const sp = 60 / (this.score.bpm * (this.level === 2 ? 1.2 : 1)) / 4; while (this.next < this.c.currentTime + 0.18) { this.play(this.step, this.next, sp); this.step++; this.next += sp; } }

  note(bus, m, t, d, v, type, cut, o = {}) { const c = this.c, g = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = o.q || 0.8; f.frequency.setValueAtTime(cut, t); f.frequency.exponentialRampToValueAtTime(Math.max(80, cut * (o.sweep ?? 0.5)), t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + (o.a ?? 0.01)); if (o.hold) g.gain.setValueAtTime(v, t + d * 0.6); g.gain.exponentialRampToValueAtTime(0.0005, t + d); f.connect(g).connect(this.bus[bus]); for (const det of o.det || [0]) { const s = c.createOscillator(); s.type = type; s.frequency.value = mtof(m); s.detune.value = det; s.connect(f); s.start(t); s.stop(t + d + 0.05); } }
  bell(bus, m, t, d, v) { const c = this.c, o = c.createOscillator(), n = c.createOscillator(), mg = c.createGain(), g = c.createGain(), f = mtof(m); o.frequency.value = f; n.frequency.value = f * 2.005; mg.gain.setValueAtTime(f * 1.1, t); mg.gain.exponentialRampToValueAtTime(1, t + d * 0.6); n.connect(mg).connect(o.frequency); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0005, t + d); o.connect(g).connect(this.bus[bus]); for (const x of [o, n]) { x.start(t); x.stop(t + d + 0.05); } }
  hit(t, kind) { const c = this.c, g = c.createGain(); g.connect(this.bus.drums); if (kind === 'kick' || kind === 'tom') { const o = c.createOscillator(), k = kind === 'kick' ? [130, 38, 0.42, 1] : [190, 80, 0.34, 0.55]; o.frequency.setValueAtTime(k[0], t); o.frequency.exponentialRampToValueAtTime(k[1], t + k[2]); g.gain.setValueAtTime(k[3], t); g.gain.exponentialRampToValueAtTime(0.001, t + k[2]); o.connect(g); o.start(t); o.stop(t + k[2] + 0.05); } else { const s = c.createBufferSource(), f = c.createBiquadFilter(), sn = kind === 'snare'; s.buffer = this.noise; f.type = sn ? 'bandpass' : 'highpass'; f.frequency.value = sn ? 1700 : 7500; f.Q.value = 0.7; g.gain.setValueAtTime(sn ? 0.5 : 0.13, t); g.gain.exponentialRampToValueAtTime(0.001, t + (sn ? 0.22 : 0.05)); s.connect(f).connect(g); s.start(t, Math.random()); s.stop(t + 0.3); } }

  play(step, t, sp) {
    const S = this.score, i = step % 16, bar = Math.floor(step / 16), ch = S.chords[Math.floor(bar / (this.level ? 1 : 2)) % 4], R = S.root, L = this.level, len = sp * 16 * (L ? 1 : 2);
    if (i === 0 && (L || bar % 2 === 0)) ch.forEach((n, k) => this.note('pad', R + n, t, len * 1.15, 0.13 - k * 0.012, k === 0 ? 'triangle' : 'sawtooth', S.bright * (0.7 + k * 0.12), { a: len * 0.3, hold: true, det: [-7, 6], sweep: 1.25 }));
    const v = (bar * 7) % 5, m = S.motif[(i + (v === 3 ? 4 : 0)) % 16]; if (m !== null && !(v === 2 && i > 8) && !(L === 0 && bar % 4 === 3)) { const n = R + m + (v === 4 ? 12 : 0), tone = snap(n, R, ch); this.bell('motif', tone + 12, t, S.metal ? 0.9 : 2.0, 0.17 * S.pluck); if (v === 1) this.bell('motif', tone + 24, t + sp * 3, 1.2, 0.05); }
    if (!L) return;
    if ([0, 3, 6, 8, 11, 14].includes(i)) this.note('bass', R - 12 + ch[0] + (i === 14 ? 7 : 0), t, sp * 2.4, 0.5, 'sawtooth', 420, { sweep: 0.3, det: [0, 5] });
    this.note('pulse', R + 12 + ch[(i * 3) % 4], t, sp * 1.1, i % 4 === 0 ? 0.24 : 0.13, 'square', 1500 + 700 * Math.sin(step * 0.13), { sweep: 0.35, q: 3 });
    if (i === 0 || i === 6 || i === 10) this.hit(t, 'kick'); if (i === 4 || i === 12) this.hit(t, 'snare'); if (i % 2 === 0) this.hit(t, 'hat'); if (L === 2 && (i >= 13 || (S.metal && i === 7))) this.hit(t, 'tom');
    if (L === 2 && i % 8 === 0) { const line = [3, 2, 1, 2, 3, 3, 2, 0][(bar * 2 + i / 8) % 8]; this.note('lead', R + 12 + ch[line], t, sp * 8, 0.3, 'sawtooth', 2400, { a: 0.08, det: [-9, 0, 9], hold: true, sweep: 0.7 }); }
  }
}
/** Pull a melody note onto the nearest chord tone when it would clash. */
function snap(n, root, ch) { let best = n, d = 2; for (const c of ch) for (let o = -12; o <= 24; o += 12) { const k = Math.abs(root + c + o - n); if (k < d) { d = k; best = root + c + o; } } return best; }
