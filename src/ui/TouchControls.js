import { h } from './dom.js';

const ICON = {
  jump: 'M12 19V6M6 12l6-6 6 6', dash: 'M5 6l6 6-6 6M12 6l6 6-6 6', dodge: 'M18.5 12a6.5 6.5 0 1 1-2.2-4.9M17 3.5v4h-4', attack: 'M5 19L17.5 6.5 19 5l-1 4L8.5 18.5M5.5 14.5l4 4', fire: 'M12 3v5M12 16v5M3 12h5M16 12h5M12 10.8a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4', interact: 'M8 12V6.5a1.4 1.4 0 0 1 2.8 0V11V5a1.4 1.4 0 0 1 2.8 0v6-5a1.4 1.4 0 0 1 2.8 0v8a6 6 0 0 1-6 6c-3 0-4-1.5-5.4-4.2L4.7 13a1.4 1.4 0 0 1 2.3-1.5z', pause: 'M9 6v12M15 6v12',
};
const STICK = 58;
/** Keep a finger's events coming to one element. Throws if the finger has already lifted, which is harmless. */
const capture = (el, id) => { try { el.setPointerCapture(id); } catch { /* already gone */ } };

/** Joystick, swipe-look and buttons. Each finger is tracked separately, so moving, looking and attacking combine. */
export class TouchControls {
  constructor(root, ctl, { pause, at }) {
    this.at = at;
    this.ctl = ctl; this.knob = h('i'); this.base = h('div.stick', {}, this.knob); this.move = h('div.zone.left', { 'data-id': 'touch-move' }); this.look = h('div.zone.right', { 'data-id': 'touch-look' });
    const b = (k) => { const e = h(`button.tb.${k}`, { 'aria-label': { jump: 'Jump', dash: 'Dash', dodge: 'Dodge', attack: 'Blade', fire: 'Bolt', interact: 'Interact', pause: 'Pause' }[k], 'data-id': `touch-${k}`, tabindex: -1 }, h('svg', { viewBox: '0 0 24 24' }, h('path', { d: ICON[k] }))); this.bind(e, k, pause); return e; };
    this.btn = Object.fromEntries(['jump', 'dash', 'dodge', 'attack', 'fire', 'interact', 'pause'].map((k) => [k, b(k)]));
    this.el = h('div.touch', { hidden: true }, this.move, this.look, this.base, Object.values(this.btn)); root.append(this.el); this.sticks(); this.looks();
    for (const t of ['touchstart', 'touchmove', 'touchend', 'gesturestart', 'dblclick', 'contextmenu']) this.el.addEventListener(t, (e) => e.cancelable && e.preventDefault(), { passive: false });
  }
  show(on) { this.el.hidden = !on; if (!on) this.release(); }
  release() { this.sid = null; this.base.classList.remove('on'); this.ctl.stick.x = this.ctl.stick.y = 0; Object.values(this.btn).forEach((b) => b.classList.remove('down')); }
  buzz(ms = 8) { try { navigator.vibrate?.(ms); } catch { /* not allowed */ } }

  bind(e, k, pause) {
    e.addEventListener('pointerdown', (ev) => { ev.preventDefault(); capture(e, ev.pointerId); e.classList.add('down'); this.buzz(); if (k === 'pause') pause(); else this.ctl.press(k); if (k === 'attack' || k === 'fire') { const q = this.at(ev); e._x = q.x; e._y = q.y; } });
    e.addEventListener('pointermove', (ev) => { if (e._x === undefined) return; const q = this.at(ev); this.ctl.look.x += (q.x - e._x) * 0.0052; this.ctl.look.y += (q.y - e._y) * 0.0042; e._x = q.x; e._y = q.y; }); // drag off a button to keep steering the view
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) e.addEventListener(t, () => { e.classList.remove('down'); e._x = undefined; this.ctl.up(k); });
  }
  sticks() {
    const m = this.move, end = (e) => { if (e.pointerId !== this.sid) return; this.sid = null; this.base.classList.remove('on'); this.ctl.stick.x = this.ctl.stick.y = 0; this.knob.style.transform = ''; };
    m.addEventListener('pointerdown', (e) => { if (this.sid != null) return; e.preventDefault(); this.sid = e.pointerId; capture(m, e.pointerId); const q = this.at(e); this.ox = q.x; this.oy = q.y; this.base.style.left = `${q.x}px`; this.base.style.top = `${q.y}px`; this.base.classList.add('on'); });
    m.addEventListener('pointermove', (e) => { if (e.pointerId !== this.sid) return; const q = this.at(e); let x = q.x - this.ox, y = q.y - this.oy; const l = Math.hypot(x, y); if (l > STICK) { this.ox += (x / l) * (l - STICK) * 0.35; this.oy += (y / l) * (l - STICK) * 0.35; x = (x / l) * STICK; y = (y / l) * STICK; } this.knob.style.transform = `translate(${x}px,${y}px)`; const k = Math.min(1, l / STICK), n = k < 0.14 ? 0 : (k - 0.14) / 0.72; this.ctl.stick.x = l ? (x / Math.max(1, Math.min(l, STICK))) * Math.min(1, n) : 0; this.ctl.stick.y = l ? (y / Math.max(1, Math.min(l, STICK))) * Math.min(1, n) : 0; });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) m.addEventListener(t, end);
  }
  looks() {
    const r = this.look; let id = null, x = 0, y = 0; r.addEventListener('pointerdown', (e) => { if (id !== null) return; e.preventDefault(); id = e.pointerId; capture(r, id); ({ x, y } = this.at(e)); });
    r.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; const s = 3.4 / Math.max(420, Math.min(this.el.clientWidth, 900)); const q = this.at(e); this.ctl.look.x += (q.x - x) * s; this.ctl.look.y += (q.y - y) * s * 0.8; ({ x, y } = q); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) r.addEventListener(t, (e) => { if (e.pointerId === id) id = null; });
  }
  update(w) { const on = !!w.prompt; if (on !== this.on) { this.on = on; this.btn.interact.classList.toggle('ready', on); } const d = Math.round((1 - w.player.dashCd / w.player.dashEvery) * 10) / 10; if (d !== this.d) { this.d = d; this.btn.dash.style.setProperty('--k', d); } }
}
