import { h, clearEl, arc } from './dom.js';

const HINTS = {
  move: { keys: [['WASD', 'move'], ['Mouse', 'look']], pad: [['Left stick', 'move'], ['Right stick', 'look']], touch: 'Left thumb moves. Swipe the right side to look.' },
  jump: { keys: [['Space', 'jump']], pad: [['A', 'jump']], touch: 'Tap the up arrow to jump.' },
  double: { keys: [['Space', 'again in the air']], pad: [['A', 'again in the air']], touch: 'Tap jump again in the air to rise further.' },
  attack: { keys: [['Left click', 'blade'], ['Right click', 'bolt']], pad: [['X', 'blade'], ['RT', 'bolt']], touch: 'Tap the blade up close, or the bolt from afar.' },
  dodge: { keys: [['Q', 'dodge through an attack']], pad: [['B', 'dodge through an attack']], touch: 'Tap the roll button to slip through an attack.' },
  dash: { keys: [['Shift', 'dash, even in the air']], pad: [['RB', 'dash, even in the air']], touch: 'Tap dash, even in the air. Hold it to sprint.' },
  interact: { keys: [['E', 'interact']], pad: [['Y', 'interact']], touch: 'Tap the hand to interact.' },
  deflect: { keys: [['Left click', 'swing at a shot to send it back']], pad: [['X', 'swing at a shot to send it back']], touch: 'Swing at a shot to send it back.' },
};
const LEN = 150; // degrees covered by each half of the ring

/** In-play interface. The gauge is Kael's own broken reactor ring: outer arcs are health, inner arcs energy. */
export class HUD {
  constructor(root) {
    const p = (cls, r, a0) => { const e = h('path', { class: cls, d: arc(r, a0, a0 + LEN), pathLength: 100 }); return e; };
    this.hp = [p('hp', 52, 195), p('hp', 52, 15)]; this.en = [p('en', 43, 195), p('en', 43, 15)];
    this.count = h('b', {}, '0'); this.dash = h('i.cd.dash', {}); this.bolt = h('i.cd.bolt', {});
    this.obj = h('p.objective', { 'aria-live': 'polite' }); this.prompt = h('div.prompt', { hidden: true }); this.key = h('kbd'); this.ptext = h('span'); this.prompt.append(this.key, this.ptext);
    this.sub = h('div.subtitle', { 'aria-live': 'polite' }); this.hint = h('div.hint', { 'aria-live': 'polite' }); this.cross = h('div.cross'); this.card = h('div.card'); this.toastEl = h('div.toast', { role: 'status' });
    this.bossName = h('strong'); this.segs = [0, 1, 2].map(() => h('i', {}, h('u'))); this.bossPips = h('span.pips'); this.boss = h('div.boss', { hidden: true }, h('div', {}, this.bossName, this.bossPips), h('div.bar', {}, this.segs), (this.tip = h('p.tip'))); this.timer = h('div.timer', { hidden: true }, h('u'));
    this.skip = h('div.skip', { hidden: true }, 'Press any button to skip'); this.bars = h('div.bars');
    this.el = h('div.hud', { hidden: true }, h('div.gauge', { role: 'img', 'aria-label': 'Health and energy' }, h('svg', { viewBox: '0 0 120 120' }, p('bg', 52, 195), p('bg', 52, 15), p('bg thin', 43, 195), p('bg thin', 43, 15), this.hp, this.en, h('path.frag', { d: 'M60 36l5 9-5 13-5-13z' })), this.count), h('div.cds', {}, this.dash, this.bolt), this.obj, this.boss, this.timer, this.cross, this.prompt, this.hint);
    root.append(this.bars, this.el, this.sub, this.card, this.toastEl, this.skip); this.queue = []; this.last = {}; this.subT = 0; this.subtitles = true;
  }

  show(on) { this.el.hidden = !on; }
  set(k, v, f) { if (this.last[k] !== v) { this.last[k] = v; f(v); } }

  update(dt, w, { device, aiming, cine }) {
    const p = w.player, pct = (v) => Math.round(v * 200) / 2, two = (els) => (v) => { els[0].style.strokeDasharray = `${Math.min(100, v * 2)} 300`; els[1].style.strokeDasharray = `${Math.max(0, v * 2 - 100)} 300`; };
    this.set('hp', pct(p.hp / p.maxHp), two(this.hp)); this.set('en', pct(p.energy / p.maxEnergy), two(this.en)); this.set('low', p.hp / p.maxHp < 0.3, (v) => this.el.classList.toggle('low', v)); this.set('n', w.bank, (v) => { this.count.textContent = v; });
    this.set('dash', p.dashCd > 0 ? Math.ceil((1 - p.dashCd / p.dashEvery) * 12) / 12 : p.energy < p.dashCost ? 0 : 1, (v) => this.dash.style.setProperty('--k', v)); this.set('bolt', p.energy < p.boltCost ? 0 : p.boltCd > 0 ? 0.4 : 1, (v) => this.bolt.style.setProperty('--k', v));
    this.set('obj', w.objective, (v) => { this.obj.textContent = v; this.obj.classList.remove('new'); void this.obj.offsetWidth; this.obj.classList.add('new'); });
    this.set('prompt', cine ? '' : w.prompt?.label || '', (v) => { this.prompt.hidden = !v; this.ptext.textContent = v; }); this.set('dev', device, (d) => { this.key.textContent = { keys: 'E', pad: 'Y', touch: '' }[d]; document.body.dataset.device = d; });
    this.set('aim', !!aiming && !cine, (v) => this.cross.classList.toggle('on', v));
    const b = w.boss, on = b.active && !cine; this.set('boss', on, (v) => { this.boss.hidden = !v; if (v) this.bossName.textContent = `${cap(b.name)}, ${b.title}`; }); if (on) { const k = b.hp / b.maxHp; this.set('bhp', Math.round(k * 300), () => this.segs.forEach((s, i) => s.firstChild.style.setProperty('transform', `scaleX(${Math.min(1, Math.max(0, k * 3 - i))})`))); this.set('bex', b.exposed, (v) => this.boss.classList.toggle('open', v)); const n = b.exposed ? [0, 0] : b.steps(); this.set('tip', b.exposed ? 'The core is open. Strike!' : b.tip(), (v) => { this.tip.textContent = v; }); this.set('pips', n.join(), () => { clearEl(this.bossPips).append(...Array.from({ length: n[1] }, (_, i) => h(i < n[0] ? 'i.on' : 'i'))); }); }
    const tm = w.puzzles.find((q) => q.type === 'timed' && !q.solved), left = tm ? Math.min(...w.switches.filter((s) => tm.inputs.includes(s.id) && s.on).map((s) => s.t), Infinity) : Infinity; this.set('tm', Number.isFinite(left) ? Math.round((left / tm.window) * 100) : -1, (v) => { this.timer.hidden = v < 0; if (v >= 0) this.timer.firstChild.style.transform = `scaleX(${v / 100})`; });
    if (this.hintT > 0 && (this.hintT -= dt) <= 0) this.hint.classList.remove('on');
  }

  tick(dt) { // subtitles run on their own clock so they continue through cinematics
    if (this.subT > 0) { this.subT -= dt; if (this.subT <= 0) { this.sub.classList.remove('on'); this.gap = 0.18; } } else if ((this.gap = (this.gap || 0) - dt) <= 0 && this.queue.length) { const l = this.queue.shift(); this.subT = l.dur; if (this.subtitles) { clearEl(this.sub).append(h('b', { class: l.who.toLowerCase() }, cap(l.who)), h('p', {}, l.text)); this.sub.classList.add('on'); } }
  }
  static duration(l) { return Math.max(2.4, 1.3 + l.text.length * 0.052); }
  say(lines) { this.queue.push(...lines.map((l) => ({ ...l, dur: HUD.duration(l) }))); return lines.reduce((t, l) => t + HUD.duration(l) + 0.2, 0); }
  hush() { this.queue = []; this.subT = 0; this.sub.classList.remove('on'); }
  showHint({ text, key }, device) { clearEl(this.hint); const m = HINTS[key]?.[device]; if (Array.isArray(m)) m.forEach(([k, v]) => this.hint.append(h('span', {}, h('kbd', {}, k), v))); else this.hint.append(h('span', {}, m || text)); this.hint.classList.add('on'); this.hintT = key ? 6 : 7.5; }
  title(big, small, sec = 4, cls = '') { clearEl(this.card).append(h('h2', {}, big), h('p', {}, small)); this.card.className = `card on ${cls}`; clearTimeout(this.ct); this.ct = setTimeout(() => this.card.classList.remove('on'), sec * 1000); }
  healed() { this.el.classList.remove('healed'); void this.el.offsetWidth; this.el.classList.add('healed'); }
  toast(t, sec = 2.6) { this.toastEl.textContent = t; this.toastEl.classList.add('on'); clearTimeout(this.tt); this.tt = setTimeout(() => this.toastEl.classList.remove('on'), sec * 1000); }
  cinema(on, skip = true) { this.bars.classList.toggle('on', on); this.skip.hidden = !(on && skip); this.el.classList.toggle('dim', on); }
  reset() { this.last = {}; this.hush(); this.hint.classList.remove('on'); this.card.classList.remove('on'); }
}
const cap = (s) => s[0] + s.slice(1).toLowerCase();
