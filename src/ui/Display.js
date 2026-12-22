/** Full screen, installed-app detection and keeping the screen awake, with every browser's gaps covered. */
export class Display {
  constructor(doc = document, nav = navigator, win = window) {
    Object.assign(this, { doc, nav, win }); for (const e of ['fullscreenchange', 'webkitfullscreenchange']) doc.addEventListener(e, () => this.onChange?.());
    doc.addEventListener('visibilitychange', () => { if (!doc.hidden && this.awake) this.keepAwake(true); });
  }
  /** Running from the home screen or as an installed app: already without browser bars. */
  get installed() { return !!this.nav.standalone || ['fullscreen', 'standalone'].some((m) => this.win.matchMedia(`(display-mode: ${m})`).matches) && !this.active; }
  get active() { return !!(this.doc.fullscreenElement || this.doc.webkitFullscreenElement); }
  get possible() { const e = this.doc.documentElement; return !!(e.requestFullscreen || e.webkitRequestFullscreen) && (this.doc.fullscreenEnabled ?? this.doc.webkitFullscreenEnabled ?? false); }
  /** iPhones and iPads install from the Share menu; there is no button a page can offer. iPads report themselves as Macs. */
  get apple() { return /iPhone|iPad|iPod/.test(this.nav.userAgent) || (/Mac/.test(this.nav.userAgent) && this.nav.maxTouchPoints > 1); }

  /** Held upright on a touch screen: style.css shows the game turned a quarter, so it is landscape either way. */
  get turned() { return !!this.win.matchMedia('(pointer: coarse) and (orientation: portrait)').matches; }
  /** Where a pointer is inside the game's own frame, turned or not. */
  at(e) { return this.turned ? { x: e.clientY, y: this.win.innerWidth - e.clientX } : { x: e.clientX, y: e.clientY }; }
  /** Ask the device itself to stay landscape. Android agrees in full screen and in the installed app; iPhones have no such request. */
  async landscape() { try { await this.win.screen?.orientation?.lock?.('landscape'); return true; } catch { return false; } }

  async enter() { if (this.installed) { this.landscape(); return false; } if (!this.possible || this.active) return false; const e = this.doc.documentElement; try { await (e.requestFullscreen ? e.requestFullscreen({ navigationUI: 'hide' }) : e.webkitRequestFullscreen()); this.landscape(); return true; } catch { return false; } }
  async leave() { try { await (this.doc.exitFullscreen?.() ?? this.doc.webkitExitFullscreen?.()); } catch { /* already out */ } }
  toggle() { return this.active ? this.leave() : this.enter(); }

  async keepAwake(on) { this.awake = on; try { if (on && !this.lock) { const l = (this.lock = await this.nav.wakeLock?.request('screen')); l?.addEventListener('release', () => { this.lock = null; }); if (!this.awake) l?.release(); } else if (!on) { await this.lock?.release(); this.lock = null; } } catch { this.lock = null; } }
}
