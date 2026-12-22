import { Music } from './Music.js';

const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

/** Everything heard in the game is synthesised here at runtime; there are no audio files. */
export class AudioManager {
  constructor() { this.vol = { master: 0.8, music: 0.7, effects: 0.85 }; this.ctx = null; this.theme = 'menu'; this.last = {}; }

  /** Browsers only allow sound after a gesture, so this is called from the first one. */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return;
    let c; try { c = this.ctx = new AC({ latencyHint: 'interactive' }); } catch { return; }
    const g = (to, v = 1) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; };
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 5; this.comp.attack.value = 0.004; this.comp.connect(c.destination);
    this.master = g(this.comp); this.musicBus = g(this.master); this.duck = g(this.musicBus); this.fxBus = g(this.master); this.ambBus = g(this.fxBus, 0.75);
    const rev = c.createConvolver(); rev.buffer = this.impulse(3.4, 2.6); this.verb = g(rev); const ret = g(this.master, 0.55); rev.connect(ret);
    this.fxSend = g(this.verb, 0.3); this.fxBus.connect(this.fxSend); this.noiseBuf = this.noise(2);
    this.apply(); this.music = new Music(c, this.duck, this.verb, this.noiseBuf); this.ambience(); this.setTheme(this.theme);
  }
  noise(sec) { const c = this.ctx, b = c.createBuffer(1, sec * c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
  impulse(sec, decay) { const c = this.ctx, n = sec * c.sampleRate, b = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n; lp += (Math.random() * 2 - 1 - lp) * (0.75 - 0.55 * t); d[i] = lp * (1 - t) ** decay * Math.min(1, i / 300); } } return b; }
  apply() { if (!this.ctx) return; const t = this.ctx.currentTime, s = (n, v) => n.gain.setTargetAtTime(v * v, t, 0.05); s(this.master, this.vol.master); s(this.musicBus, this.vol.music); s(this.fxBus, this.vol.effects); }
  setVolumes(v) { this.vol = { master: v.master, music: v.music, effects: v.effects }; this.apply(); }
  suspend(on) { if (this.ctx) on ? this.ctx.suspend() : this.ctx.resume(); }
  setTheme(name) { this.theme = name; if (!this.ctx) return; this.music.setTheme(name); this.setAmbience(name); }
  setIntensity(n) { this.music?.setIntensity(n); }
  muffle(on) { this.music?.muffle(on); }

  // ---- layered ambience: wind, a tonal bed, and small events -------------
  ambience() {
    const c = this.ctx; const layer = (type, f, q, v) => { const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = v; const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 0.05 + Math.random() * 0.1; lg.gain.value = f * 0.35; l.connect(lg).connect(fl.frequency); l.start(); s.connect(fl).connect(g).connect(this.ambBus); s.start(0, Math.random()); return { fl, g }; };
    this.amb = { wind: layer('bandpass', 420, 0.7, 0), air: layer('highpass', 3800, 0.4, 0), low: layer('lowpass', 95, 1.2, 0) }; const h = c.createOscillator(), h2 = c.createOscillator(); this.hum = c.createGain(); this.hum.gain.value = 0; h.type = 'sawtooth'; h.frequency.value = 49; h2.type = 'square'; h2.frequency.value = 98.6; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 170; h.connect(f); h2.connect(f); f.connect(this.hum).connect(this.ambBus); h.start(); h2.start();
  }
  setAmbience(n) { const t = this.ctx.currentTime, v = { menu: [0.1, 0.012, 0.12, 0], garden: [0.09, 0.02, 0.1, 0], archive: [0.08, 0.05, 0.2, 0], frost: [0.24, 0.03, 0.12, 0], ember: [0.2, 0.012, 0.16, 0], machine: [0.03, 0.005, 0.5, 0.07], throne: [0.26, 0.014, 0.34, 0] }[n] || [0.1, 0, 0.1, 0]; [this.amb.wind.g, this.amb.air.g, this.amb.low.g, this.hum].forEach((g, i) => g.gain.setTargetAtTime(v[i], t, 1.5)); this.ambName = n; this.nextDetail = 2; }
  update(dt) {
    if (!this.ctx) return; this.music.update();
    if ((this.nextDetail -= dt) < 0) { this.nextDetail = 2.5 + Math.random() * 5; const q = 0.05 + Math.random() * 0.05, p = Math.random() * 1.6 - 0.8; if (this.ambName === 'garden' || this.ambName === 'menu') { const b = 82 + [0, 2, 5, 7, 9][Math.floor(Math.random() * 5)]; for (let i = 0; i < 2 + Math.random() * 3; i++) this.tone({ f: mtof(b + (i % 2 ? 4 : 0)), to: mtof(b + 3), d: 0.12, v: q * 0.6, at: i * 0.15, pan: p }); } else if (this.ambName === 'machine') { this.tone({ f: 90 + Math.random() * 120, d: 1.4, v: q * 1.6, type: 'triangle', pan: p, fm: [2.76, 220] }); if (Math.random() < 0.4) this.hiss({ f: 2600, d: 0.9, v: q * 0.8, pan: p }); } else if (this.ambName !== 'throne') this.bell([76, 79, 83, 88][Math.floor(Math.random() * 4)] - (this.ambName === 'ember' ? 24 : 0), q * 0.5, 2.6, 0, p); else if (Math.random() < 0.6) this.thunder(0.35, p); }
  }

  // ---- synth voices ------------------------------------------------------
  out(v, pan = 0, at = 0) { const c = this.ctx, g = c.createGain(), t = c.currentTime + at; g.gain.value = 0; let n = g; if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); n = p; } n.connect(this.fxBus); return { g, t, v }; }
  tone({ f, to, d = 0.2, v = 0.2, type = 'sine', at = 0, a = 0.005, pan = 0, fm, lp }) {
    const c = this.ctx, { g, t } = this.out(v, pan, at), o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + d);
    if (fm) { const m = c.createOscillator(), mg = c.createGain(); m.frequency.value = f * fm[0]; mg.gain.setValueAtTime(fm[1], t); mg.gain.exponentialRampToValueAtTime(1, t + d); m.connect(mg).connect(o.frequency); m.start(t); m.stop(t + d + 0.05); }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0004, t + d + a);
    if (lp) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(lp[0], t); fl.frequency.exponentialRampToValueAtTime(Math.max(40, lp[1]), t + d); o.connect(fl).connect(g); } else o.connect(g); o.start(t); o.stop(t + d + a + 0.05);
  }
  hiss({ f = 1200, to, q = 1, d = 0.2, v = 0.2, type = 'bandpass', at = 0, a = 0.004, pan = 0 }) { const c = this.ctx, { g, t } = this.out(v, pan, at), s = c.createBufferSource(), fl = c.createBiquadFilter(); s.buffer = this.noiseBuf; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t); if (to) fl.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0004, t + d + a); s.connect(fl).connect(g); s.start(t, Math.random()); s.stop(t + d + a + 0.05); }
  thunder(v = 1, pan = 0) { this.hiss({ f: 1800, to: 60, type: 'lowpass', d: 2.2, v: 0.5 * v, a: 0.02, pan }); this.hiss({ f: 260, to: 40, type: 'lowpass', d: 3.4, v: 0.8 * v, a: 0.2, pan, at: 0.12 }); }
  bell(m, v = 0.16, d = 1.2, at = 0, pan = 0) { this.tone({ f: mtof(m), d, v, fm: [3.01, mtof(m) * 1.4], at, pan }); }
  slam(v = 1, pan = 0) { this.tone({ f: 120, to: 32, d: 0.7, v: 0.75 * v, pan }); this.hiss({ f: 900, to: 90, type: 'lowpass', d: 0.55, v: 0.6 * v, pan }); }

  step(theme, speed) { if (!this.ctx) return; const v = 0.045 + speed * 0.006, k = 0.9 + Math.random() * 0.2; if (theme === 'machine') { this.hiss({ f: 1900 * k, d: 0.06, v, q: 3 }); this.tone({ f: 240 * k, to: 120, d: 0.08, v: v * 0.9, type: 'triangle' }); } else if (theme === 'throne' || theme === 'archive') { this.hiss({ f: 1300 * k, d: 0.07, v, q: 1.4 }); this.tone({ f: 150 * k, to: 80, d: 0.07, v }); } else { this.hiss({ f: 700 * k, to: 300, d: 0.11, v: v * 1.3, q: 0.8 }); this.tone({ f: 100 * k, to: 60, d: 0.07, v }); } }
  ui(kind = 'move') { if (!this.ctx) return; if (kind === 'move') this.tone({ f: 660, d: 0.07, v: 0.04 }); else if (kind === 'ok') { this.bell(76, 0.08, 0.7); this.bell(83, 0.06, 0.9, 0.06); } else if (kind === 'back') this.bell(69, 0.06, 0.5); }

  /** Sound for a simulation event, panned by where it happened relative to the view. */
  on(e, cam, boss) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime, gap = { enemyHit: 0.03, shotPop: 0.05, clang: 0.08, bossChip: 0.06, fragment: 0.03, blast: 0.05, crumble: 0.1, blink: 0.05 }[e.type]; if (gap && now - (this.last[e.type] || 0) < gap) return; this.last[e.type] = now;
    let pan = 0, k = 1; if (e.x !== undefined && cam) { const dx = e.x - cam.pos.x, dz = e.z - cam.pos.z, d = Math.hypot(dx, dz) || 1; pan = ((-Math.cos(cam.yaw) * dx + Math.sin(cam.yaw) * dz) / d) * 0.65 * Math.min(1, d / 6); k = Math.min(1, 14 / Math.max(6, d)); }
    const voice = { orrum: 0.72, karrion: 0.95, vael: 1.7, neris: 1.45, iskarn: 0.62, tharn: 0.55 }[boss?.kind] || 1;
    switch (e.type) {
      case 'jump': this.hiss({ f: 500, to: 1500, d: 0.13, v: 0.09 }); this.tone({ f: 210, to: 380, d: 0.12, v: 0.07, type: 'triangle' }); break;
      case 'doubleJump': this.hiss({ f: 900, to: 4200, d: 0.24, v: 0.12 }); this.bell(79, 0.07, 0.5); this.tone({ f: 330, to: 880, d: 0.2, v: 0.07 }); break;
      case 'land': this.tone({ f: 130, to: 52, d: 0.14, v: 0.12 + 0.28 * e.power }); this.hiss({ f: 800, to: 200, d: 0.12, v: 0.07 + 0.16 * e.power }); break;
      case 'dash': this.hiss({ f: 3800, to: 500, d: 0.3, v: 0.22, q: 0.7 }); this.tone({ f: 720, to: 150, d: 0.24, v: 0.1, type: 'sawtooth', lp: [2600, 300] }); break;
      case 'dodge': this.hiss({ f: 1100, to: 380, d: 0.24, v: 0.15, q: 0.8 }); break;
      case 'swing': { const h = e.combo === 2; this.hiss({ f: h ? 700 : 1400, to: h ? 3600 : 5200, d: h ? 0.26 : 0.16, v: 0.2, q: 1.6 }); this.tone({ f: h ? 150 : 230 + e.combo * 40, to: h ? 420 : 520, d: h ? 0.26 : 0.17, v: 0.085, type: 'sawtooth', lp: [1800, 900] }); break; }
      case 'enemyHit': case 'bossHit': this.hiss({ f: 2600, to: 500, d: 0.13, v: 0.3 * k, pan }); this.tone({ f: e.heavy ? 160 : 260, to: 60, d: 0.18, v: 0.34 * k, pan, type: 'triangle' }); if (e.type === 'bossHit') this.bell(55 + Math.random() * 3, 0.12, 0.6, 0, pan); break;
      case 'bossChip': this.tone({ f: 420, to: 160, d: 0.16, v: 0.16 * k, pan, type: 'triangle' }); this.hiss({ f: 3400, to: 900, d: 0.09, v: 0.2 * k, pan }); break;
      case 'heal': this.bell(72, 0.1, 0.8); this.bell(79, 0.09, 1, 0.07); this.bell(84, 0.07, 1.1, 0.14); break;
      case 'secondWind': [57, 64, 69, 76, 81].forEach((m, i) => this.bell(m, 0.17, 2.2, i * 0.07)); break;
      case 'bellLit': this.bell(64, 0.16, 2.4, 0, pan); break;
      case 'geyser': this.hiss({ f: 900, to: 3600, d: 0.6, v: 0.18 * k, a: 0.05, pan }); break;
      case 'lob': this.tone({ f: 150, to: 420, d: 0.24, v: 0.2 * k, type: 'triangle', pan }); this.hiss({ f: 500, to: 1800, d: 0.2, v: 0.12 * k, pan }); break;
      case 'clang': this.tone({ f: 640, d: 0.4, v: 0.13 * k, fm: [2.41, 900], pan }); this.hiss({ f: 5200, d: 0.05, v: 0.12 * k, pan }); break;
      case 'shoot': this.tone({ f: 1500, to: 280, d: 0.17, v: 0.13, type: 'square', lp: [5200, 600] }); this.bell(88, 0.04, 0.25); break;
      case 'shotPop': this.hiss({ f: 2100, to: 600, d: 0.1, v: 0.1 * k, pan }); break;
      case 'enemyShoot': this.tone({ f: 420, to: 760, d: 0.2, v: 0.12 * k, type: 'triangle', fm: [1.5, 200], pan }); break;
      case 'enemySwing': this.hiss({ f: 500, to: 2600, d: 0.22, v: 0.22 * k, pan }); break;
      case 'windup': if (e.foe === 'boss') this.tone({ f: 82 * voice, to: 150 * voice, d: 0.75, v: 0.16 * k, type: 'sawtooth', lp: [220, 1400], a: 0.12, pan }); else this.tone({ f: 330, to: 620, d: 0.36, v: 0.075 * k, type: 'triangle', a: 0.05, pan }); break;
      case 'enemySpawn': this.hiss({ f: 300, to: 2400, d: 0.55, v: 0.14 * k, a: 0.18, pan }); this.tone({ f: 140, to: 280, d: 0.5, v: 0.1 * k, pan }); break;
      case 'enemyDeath': this.hiss({ f: 3000, to: 200, d: 0.5, v: 0.28 * k, pan }); this.tone({ f: 420, to: 60, d: 0.5, v: 0.2 * k, type: 'sawtooth', lp: [2000, 200], pan }); this.bell(74, 0.07, 0.8, 0.06, pan); break;
      case 'blink': this.tone({ f: 1200, to: 240, d: 0.28, v: 0.09 * k, fm: [1.41, 700], pan }); break;
      case 'deflect': case 'clash': this.bell(86, 0.24, 1.0); this.bell(93, 0.14, 0.9, 0.02); this.hiss({ f: 6500, d: 0.12, v: 0.25 }); this.tone({ f: 190, to: 70, d: 0.22, v: 0.3 }); break;
      case 'fragment': this.combo = now - (this.fragT || 0) < 1.4 ? Math.min(7, (this.combo || 0) + 1) : 0; this.fragT = now; this.bell([76, 78, 81, 83, 85, 88, 90, 93][this.combo], 0.1, 0.7, 0, pan); break;
      case 'upgrade': [69, 73, 76, 81, 85, 88].forEach((m, i) => this.bell(m, 0.13, 1.6, i * 0.09)); break;
      case 'checkpoint': [64, 71, 76, 80].forEach((m, i) => this.bell(m, 0.12, 1.8, i * 0.11)); break;
      case 'switch': this.tone({ f: 180, to: 90, d: 0.12, v: 0.2, type: 'square', lp: [900, 200] }); this.bell(e.on ? 81 : 69, 0.12, 0.8, 0.05); break;
      case 'switchOff': case 'puzzleFail': this.bell(62, 0.13, 0.7); this.bell(61, 0.13, 0.9, 0.12); break;
      case 'prism': this.tone({ f: 320, to: 250, d: 0.35, v: 0.09, type: 'triangle' }); this.bell(83, 0.08, 0.7, 0.18); break;
      case 'puzzleSolved': [69, 76, 81, 85].forEach((m, i) => this.bell(m, 0.14, 2.0, i * 0.13)); this.tone({ f: 110, d: 1.8, v: 0.14, a: 0.3 }); break;
      case 'mechanism': this.hiss({ f: 160, to: 420, type: 'lowpass', d: 1.5, v: 0.4, a: 0.2 }); this.tone({ f: 56, to: 84, d: 1.3, v: 0.26, type: 'triangle', a: 0.1 }); break;
      case 'pillar': this.bell(57 + e.n * 5, 0.22, 2.2); this.tone({ f: 80, to: 160, d: 0.8, v: 0.24 }); break;
      case 'vent': this.hiss({ f: 5200, to: 2400, type: 'highpass', d: 2.6, v: 0.22, a: 0.1, pan }); break;
      case 'crusher': this.slam(0.55 * k, pan); this.tone({ f: 520, d: 0.35, v: 0.1 * k, fm: [2.2, 500], pan }); break;
      case 'blast': if (!e.silent) this.slam((e.boss ? 0.95 : 0.55) * k, pan); break;
      case 'bossSlam': this.slam(1, pan); this.tone({ f: 44 * voice, to: 28, d: 1.0, v: 0.6 }); break;
      case 'bossCharge': this.tone({ f: 60 * voice, to: 260 * voice, d: 1.5, v: 0.24, type: 'sawtooth', lp: [260, 3200], a: 0.4 }); this.hiss({ f: 200, to: 3000, d: 1.5, v: 0.16, a: 0.6 }); break;
      case 'bossMortar': for (let i = 0; i < 4; i++) this.tone({ f: 170 * voice, to: 70, d: 0.22, v: 0.25, at: i * 0.12, type: 'triangle' }); break;
      case 'beamStart': this.tone({ f: 94, d: 2.1, v: 0.3, type: 'sawtooth', lp: [3600, 1400], fm: [1.01, 40] }); this.hiss({ f: 2600, d: 2.0, v: 0.2, q: 0.6 }); break;
      case 'beamReflect': case 'shock': case 'bossExposed': this.bell(69, 0.24, 2.4); this.bell(76, 0.2, 2.4, 0.05); this.hiss({ f: 7000, to: 700, d: 0.9, v: 0.3 }); this.slam(0.7); break;
      case 'crownBreak': case 'anchorCut': this.bell(90 - e.left * 4, 0.22, 1.8); this.hiss({ f: 6000, to: 1500, d: 0.4, v: 0.26 }); this.tone({ f: 300, to: 60, d: 0.4, v: 0.3 }); break;
      case 'lightning': this.hiss({ f: 6000, to: 900, d: 0.16, v: 0.4 * k, pan }); this.thunder(0.55 * k, pan); break;
      case 'lance': this.tone({ f: 1100, to: 140, d: 0.35, v: 0.2, type: 'sawtooth', lp: [5000, 400] }); break;
      case 'crumble': this.hiss({ f: 500, to: 160, type: 'lowpass', d: 0.7, v: 0.35 }); break;
      case 'bossIntro': this.roar(voice, 2.4, 0.4); break;
      case 'bossPhase': this.roar(voice * 1.12, 1.7, 0.5); break;
      case 'bossDefeat': this.roar(voice * 0.8, 3.2, 0.5); for (let i = 0; i < 6; i++) this.hiss({ f: 1600, to: 90, type: 'lowpass', d: 0.8, v: 0.35, at: 0.5 + i * 0.5 }); break;
      case 'playerHurt': this.tone({ f: 220, to: 70, d: 0.24, v: 0.34, type: 'square', lp: [1600, 200] }); this.hiss({ f: 1500, to: 300, d: 0.2, v: 0.24 }); this.dip(0.5, 0.35); break;
      case 'playerDeath': this.tone({ f: 330, to: 41, d: 1.8, v: 0.34, type: 'sawtooth', lp: [1600, 80] }); [64, 60, 57, 52].forEach((m, i) => this.bell(m, 0.14, 2.2, 0.3 + i * 0.28)); this.dip(0.15, 2.5); break;
      case 'respawn': case 'fall': this.hiss({ f: 400, to: 2600, d: 0.4, v: 0.14, a: 0.1 }); this.bell(71, 0.09, 1); break;
      case 'noEnergy': this.tone({ f: 130, d: 0.1, v: 0.14, type: 'square', lp: [500, 200] }); break;
      case 'lore': [81, 76, 72].forEach((m, i) => this.bell(m, 0.08, 2.4, i * 0.16)); this.hiss({ f: 2400, d: 1.6, v: 0.05, a: 0.4, q: 4 }); break;
      case 'coreRestored': this.dip(0.4, 1); [45, 57, 64, 69, 73, 76, 81, 85, 88].forEach((m, i) => this.bell(m, 0.15, 4, i * 0.14)); break;
      default:
    }
  }
  roar(voice, d, v) { this.tone({ f: 58 * voice, to: 38 * voice, d, v, type: 'sawtooth', a: 0.3, lp: [500 * voice, 120], fm: [0.51, 60] }); this.tone({ f: 87 * voice, to: 52 * voice, d: d * 0.9, v: v * 0.7, type: 'square', a: 0.25, lp: [700 * voice, 140], fm: [1.48, 90] }); this.hiss({ f: 420 * voice, to: 120, d, v: v * 0.9, a: 0.3, q: 1.2 }); }
  dip(to, sec) { const g = this.duck.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(to, t, 0.04); g.setTargetAtTime(1, t + sec, 0.6); }
}
