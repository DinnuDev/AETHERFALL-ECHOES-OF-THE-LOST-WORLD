import { emptyIntent } from './Player.js';
import { clamp } from '../utils/math.js';

const KEYS = { KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', Space: 'jump', ShiftLeft: 'dash', ShiftRight: 'dash', KeyE: 'interact', KeyQ: 'dodge', KeyC: 'dodge', KeyJ: 'attack', KeyK: 'fire', ArrowLeft: 'lookL', ArrowRight: 'lookR', ArrowUp: 'lookU', ArrowDown: 'lookD', KeyR: 'recentre' };
const PAD = { 0: 'jump', 1: 'dodge', 2: 'attack', 3: 'interact', 5: 'dash', 7: 'fire', 11: 'recentre' };

/**
 * Merges keyboard, mouse, gamepad and touch into one intent. Presses are latched
 * until a simulation step consumes them, so a tap between frames is never lost.
 */
export class PlayerController {
  constructor(el, settings) {
    this.el = el; this.settings = settings; this.held = new Set(); this.pressed = new Set(); this.look = { x: 0, y: 0 }; this.stick = { x: 0, y: 0 }; this.pad = { x: 0, y: 0, held: new Set() }; this.device = matchMedia?.('(pointer: coarse)').matches ? 'touch' : 'keys'; this.enabled = false; this.rmb = 0; this.aimHeld = false; this.free = false; this.off = [];
    const on = (t, e, f, o) => { t.addEventListener(e, f, o); this.off.push(() => t.removeEventListener(e, f, o)); };
    on(window, 'keydown', (e) => { const k = KEYS[e.code]; if (!k || !this.enabled) return; e.preventDefault(); if (!e.repeat) this.press(k); this.use('keys'); });
    on(window, 'keyup', (e) => { const k = KEYS[e.code]; if (k) this.held.delete(k); });
    on(el, 'mousedown', (e) => { if (!this.enabled || this.device === 'touch') return; if (!this.locked && !this.free) { this.lock(); if (e.button === 0) return; } if (e.button === 0) this.press('attack'); if (e.button === 2) { this.rmb = performance.now(); this.aimHeld = true; } });
    on(window, 'mouseup', (e) => { if (e.button === 0) this.held.delete('attack'); if (e.button === 2 && this.aimHeld) { this.aimHeld = false; if (performance.now() - this.rmb < 220 && this.enabled) this.pressed.add('fire'); } });
    on(window, 'mousemove', (e) => { if (!this.enabled || (!this.locked && !this.free) || this.device === 'touch') return; const m = 0.0023; this.look.x += clamp(e.movementX, -300, 300) * m; this.look.y += clamp(e.movementY, -300, 300) * m; });
    on(el, 'contextmenu', (e) => e.preventDefault()); on(window, 'blur', () => this.release());
    on(document, 'pointerlockchange', () => { const was = this.wasLocked; this.wasLocked = this.locked; if (was && !this.locked && this.enabled) this.onUnlock?.(); });
    on(window, 'touchstart', () => this.use('touch'), { passive: true }); on(window, 'pointermove', (e) => { if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) this.use(this.device === 'pad' ? 'pad' : 'keys'); });
  }

  get locked() { return document.pointerLockElement === this.el; }
  lock() { // some embedded pages refuse pointer lock: fall back to plain mouse movement
    if (this.device !== 'keys') return;
    try { const r = this.el.requestPointerLock?.(); if (!r && !this.el.requestPointerLock) this.free = true; r?.catch?.(() => { this.free = true; }); } catch { this.free = true; }
  }
  unlock() { if (document.pointerLockElement) document.exitPointerLock?.(); }
  use(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  press(k) { this.held.add(k); this.pressed.add(k); }
  up(k) { this.held.delete(k); }
  release() { this.held.clear(); this.pressed.clear(); this.stick.x = this.stick.y = 0; this.aimHeld = false; this.look.x = this.look.y = 0; }

  pollPad(dt) {
    const g = [...(navigator.getGamepads?.() || [])].find((p) => p?.connected && p.mapping === 'standard'); if (!g) { this.pad.x = this.pad.y = 0; return null; }
    const dz = (x, y) => { const l = Math.hypot(x, y); return l < 0.18 ? [0, 0] : [(x / l) * Math.min(1, (l - 0.18) / 0.78), (y / l) * Math.min(1, (l - 0.18) / 0.78)]; }, [x, y] = dz(g.axes[0], g.axes[1]), [lx, ly] = dz(g.axes[2], g.axes[3]); this.pad.x = x; this.pad.y = y; if (x || y || lx || ly) this.use('pad');
    this.look.x += lx * Math.abs(lx) * 3.1 * dt; this.look.y += ly * Math.abs(ly) * 2.1 * dt; this.pad.aim = g.buttons[6]?.value > 0.4; const now = new Set(); g.buttons.forEach((b, i) => { if (b.pressed) { now.add(i); if (!this.pad.held.has(i)) { this.use('pad'); if (PAD[i] && this.enabled) this.pressed.add(PAD[i]); if (i === 9) this.onPause?.(); this.onPadButton?.(i); } } }); this.pad.held = now; return g;
  }

  /** Look input for this frame, in radians. */
  takeLook(dt) {
    const s = this.settings.sensitivity, inv = this.settings.invertY ? -1 : 1; if (this.held.has('lookL')) this.look.x -= 2.2 * dt; if (this.held.has('lookR')) this.look.x += 2.2 * dt; if (this.held.has('lookU')) this.look.y -= 1.4 * dt; if (this.held.has('lookD')) this.look.y += 1.4 * dt;
    const r = { dx: this.look.x * s, dy: this.look.y * s * inv }; this.look.x = this.look.y = 0; return r;
  }

  get aiming() { return (this.aimHeld && performance.now() - this.rmb >= 160) || !!this.pad.aim; }

  /** Build the intent for one simulation step. `first` consumes latched presses. */
  intent(camera, first = true) {
    const i = emptyIntent(); if (!this.enabled) return i;
    const h = this.held, p = this.pressed; let x = (h.has('right') ? 1 : 0) - (h.has('left') ? 1 : 0) + this.stick.x + this.pad.x, y = (h.has('up') ? 1 : 0) - (h.has('down') ? 1 : 0) - this.stick.y - this.pad.y; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    const s = Math.sin(camera.yaw), c = Math.cos(camera.yaw); i.mx = s * y - c * x; i.mz = c * y + s * x;
    i.jumpHeld = h.has('jump') || this.pad.held.has(0); i.sprint = h.has('dash') || this.pad.held.has(5); i.aiming = this.aiming; i.aim = camera.forward;
    if (first) { for (const k of ['jump', 'dash', 'dodge', 'attack', 'fire', 'interact']) i[k] = p.has(k); p.clear(); }
    return i;
  }
  dispose() { this.off.forEach((f) => f()); }
}
