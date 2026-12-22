/** The smallest frame, in CSS pixels, the interface is laid out for. */
export const LEAST = { w: 640, h: 360, upright: 320 };

/** Full screen, installed-app detection and keeping the screen awake, with every browser's gaps covered. */
export class Display {
  constructor(doc = document, nav = navigator, win = window) {
    Object.assign(this, { doc, nav, win, z: 1, turned: false }); this.measure(); for (const e of ['fullscreenchange', 'webkitfullscreenchange']) doc.addEventListener(e, () => this.onChange?.());
    doc.addEventListener('visibilitychange', () => { if (!doc.hidden && this.awake) this.keepAwake(true); });
  }
  /** Running from the home screen or as an installed app: already without browser bars. */
  get installed() { return !!this.nav.standalone || ['fullscreen', 'standalone'].some((m) => this.win.matchMedia(`(display-mode: ${m})`).matches) && !this.active; }
  get active() { return !!(this.doc.fullscreenElement || this.doc.webkitFullscreenElement); }
  get possible() { const e = this.doc.documentElement; return !!(e.requestFullscreen || e.webkitRequestFullscreen) && (this.doc.fullscreenEnabled ?? this.doc.webkitFullscreenEnabled ?? false); }
  /** iPhones and iPads install from the Share menu; there is no button a page can offer. iPads report themselves as Macs. */
  get apple() { return /iPhone|iPad|iPod/.test(this.nav.userAgent) || (/Mac/.test(this.nav.userAgent) && this.nav.maxTouchPoints > 1); }

  /** A phone or tablet. Some Samsung devices with a pen or a mouse attached do not call touch their main pointer, so the device's own name counts too. */
  get handheld() { const q = (m) => this.win.matchMedia(m).matches; return q('(pointer: coarse)') || (q('(any-pointer: coarse)') && (this.apple || /Android/.test(this.nav.userAgent))); }
  /** Fit the game to the space there really is. Held upright, the frame is shown turned a quarter so it is landscape either way. Below the
   *  smallest size the interface is drawn for (a phone with its browser bars showing), the whole interface shrinks together. */
  measure() {
    const c = this.doc.documentElement.classList, f = (this.frame ||= this.doc.getElementById('frame')); if (!f) return;
    this.turned = this.handheld && this.win.innerHeight > this.win.innerWidth; c.toggle('turned', this.turned); c.toggle('app', this.installed);
    const w = f.clientWidth, h = f.clientHeight; if (!w || !h) return;
    const z = Math.max(0.4, w > h ? Math.min(1, w / LEAST.w, h / LEAST.h) : Math.min(1, w / LEAST.upright)); if (z !== this.z) { this.z = z; f.style.setProperty('--z', z.toFixed(4)); }
  }
  /** Where a pointer is on the interface, turned, scaled or neither. */
  at(e) { const z = this.z; return this.turned ? { x: e.clientY / z, y: (this.frame.clientHeight - e.clientX) / z } : { x: e.clientX / z, y: e.clientY / z }; }
  /** Ask the device itself to stay landscape. Android agrees in full screen and in the installed app; iPhones have no such request. */
  async landscape() { try { await this.win.screen?.orientation?.lock?.('landscape'); return true; } catch { return false; } }

  async enter() { if (this.installed) { this.landscape(); return false; } if (!this.possible || this.active) return false; const e = this.doc.documentElement; try { await (e.requestFullscreen ? e.requestFullscreen({ navigationUI: 'hide' }) : e.webkitRequestFullscreen()); this.landscape(); return true; } catch { return false; } }
  async leave() { try { await (this.doc.exitFullscreen?.() ?? this.doc.webkitExitFullscreen?.()); } catch { /* already out */ } }
  toggle() { return this.active ? this.leave() : this.enter(); }

  async keepAwake(on) { this.awake = on; try { if (on && !this.lock) { const l = (this.lock = await this.nav.wakeLock?.request('screen')); l?.addEventListener('release', () => { this.lock = null; }); if (!this.awake) l?.release(); } else if (!on) { await this.lock?.release(); this.lock = null; } } catch { this.lock = null; } }
}
