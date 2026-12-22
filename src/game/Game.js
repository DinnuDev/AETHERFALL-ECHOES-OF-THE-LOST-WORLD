import { Renderer, detectQuality } from '../render/Renderer.js';
import { WorldManager } from '../world/WorldManager.js';
import { LEVELS, levelIndex, completeLevel } from '../world/LevelManager.js';
import { ThirdPersonCamera } from '../camera/ThirdPersonCamera.js';
import { Cinematics, shots } from '../camera/Cinematics.js';
import { PlayerController } from '../player/PlayerController.js';
import { emptyIntent } from '../player/Player.js';
import { AudioManager } from '../audio/AudioManager.js';
import { SaveManager, freshProgress, defaultSettings } from '../save/SaveManager.js';
import { MainMenu } from '../ui/MainMenu.js';
import { HUD } from '../ui/HUD.js';
import { TouchControls } from '../ui/TouchControls.js';
import { GameLoop } from './GameLoop.js';
import { GameState } from './GameState.js';
import { h, arc } from '../ui/dom.js';
import { Display } from '../ui/Display.js';

import { RELICS, buy } from '../player/Skills.js';

/** Wires simulation, view, sound, interface and saving together. Holds no game rules of its own. */
export class Game {
  constructor(canvas, ui) {
    this.canvas = canvas; this.ui = ui; this.settings = defaultSettings(); this.progress = null; this.save = new SaveManager(); this.audio = new AudioManager(); this.cam = new ThirdPersonCamera(); this.cine = new Cinematics(); this.freeze = 0; this.menuT = 0;
    this.renderer = new Renderer(canvas); this.stage = new WorldManager(this.renderer); this.input = new PlayerController(canvas, this.settings); this.state = new GameState((to, from) => this.changed(to, from));
    this.display = new Display(); this.display.onChange = () => this.fit(); this.hud = new HUD(ui); this.touch = new TouchControls(ui, this.input, { pause: () => this.pause(), at: (e) => this.display.at(e) }); this.menu = new MainMenu(ui, this.api());
    this.loading = h('div.loading', {}, h('svg', { viewBox: '0 0 120 120' }, h('path', { d: arc(50, 195, 345) }), h('path', { d: arc(50, 15, 165) })), (this.loadText = h('p', { role: 'status' }, 'Waking the world'))); ui.append(this.loading);
    this.loop = new GameLoop({ step: (dt, first) => this.step(dt, first), frame: (dt, a, real) => this.frame(dt, a, real) });
    this.stage.onThunder = () => this.audio.ctx && this.audio.thunder(0.3, Math.random() * 1.4 - 0.7);
    this.renderer.onLost = () => { this.pause(); this.hud.toast('The graphics driver reset. Restoring…', 6); }; this.renderer.onRestored = () => this.reload();
    this.listen();
  }

  listen() {
    const wake = () => this.audio.unlock(); for (const t of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(t, wake, { passive: true });
    let rt; const size = () => { this.display.measure(); clearTimeout(rt); rt = setTimeout(() => this.fit(), 60); }; window.addEventListener('resize', size); window.addEventListener('orientationchange', size); window.visualViewport?.addEventListener('resize', size); new ResizeObserver(() => this.fit()).observe(this.canvas); // whatever caused the change, the picture follows its frame
    document.addEventListener('visibilitychange', () => { this.audio.suspend(document.hidden); if (document.hidden) this.pause(); });
    window.addEventListener('keydown', (e) => { if (this.cine.locks && !e.repeat) { this.skip(); return; } if (e.code === 'Escape' || e.code === 'KeyP') { if (this.state.is('playing')) this.pause(); } });
    this.ui.addEventListener('pointerdown', () => this.cine.locks && this.skip()); this.canvas.addEventListener('pointerdown', () => this.cine.locks && this.skip());
    this.input.onUnlock = () => { if (!this.cine.locks) this.pause(); }; this.input.onPause = () => (this.state.is('playing') ? this.pause() : this.state.is('paused') && this.unpause());
    this.input.onPadButton = (i) => { if (this.menu.open) this.menu.pad(i); else if (this.cine.locks) this.skip(); }; this.input.onDevice = (d) => { document.body.dataset.device = d; this.touch.show(d === 'touch' && this.state.is('playing') && !this.cine.locks); this.hud.last.dev = null; };
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); this.installPrompt = e; this.refreshTitle(); }); window.addEventListener('appinstalled', () => { this.installPrompt = null; this.refreshTitle(); });
    window.addEventListener('contextmenu', (e) => e.preventDefault()); document.addEventListener('gesturestart', (e) => e.preventDefault());
  }

  /** Match the canvas's real size: on phones the window size can be stale after a turn or in an installed app. */
  fit() { this.display.measure(); const { clientWidth: w, clientHeight: h } = this.canvas; if (w === this.renderer.w && h === this.renderer.h) return; this.renderer.resize(this.canvas.clientWidth || innerWidth, this.canvas.clientHeight || innerHeight); this.renderer.redraw(); }

  refreshTitle() { if (this.state.is('menu') && this.menu.kind === 'at-title') this.menu.title(this.menu.notice); }

  /** A newer version is on the device. Move to it now if nothing would be interrupted, otherwise on the way back to the title. */
  updateReady() { this.newer = true; this.takeUpdate(); }
  takeUpdate() { if (!this.newer || !this.state.is('menu') || this.busy || (this.menu.open && this.menu.kind !== 'at-title')) return false; this.newer = false; this.cover('Updating to the latest version'); this.save.queue.finally(() => (this.reloadPage || (() => location.reload()))()); return true; }

  api() {
    const g = this; return {
      get progress() { return g.progress; }, get settings() { return g.settings; }, get save() { return g.save; }, get installPrompt() { return g.installPrompt; }, get display() { return g.display; }, device: () => g.input.device, sound: (k) => g.audio.ui(k),
      resume: () => { const r = g.progress.run; if (r) g.start(r.level, r); else g.start((LEVELS.find((l) => !g.progress.completed.includes(l.id)) || LEVELS[0]).id); }, newGame: async () => { g.progress = await g.save.startNew(g.progress); g.start('garden'); }, playLevel: (id) => g.start(id),
      changeSetting: (k) => g.applySetting(k), restore: async () => { g.progress = (await g.save.restoreBackup(g.progress)) || g.progress; }, install: async () => { const p = g.installPrompt; if (!p) return false; g.installPrompt = null; await p.prompt(); return (await p.userChoice)?.outcome === 'accepted'; },
      purse: () => g.purse(), buy: (id) => g.buySkill(id), unpause: () => g.unpause(), saveNow: () => g.store(), toCheckpoint: () => { g.unpause(); g.stage.world.respawn(); g.facing(); }, respawn: () => { g.state.go('playing'); g.stage.world.respawn(); g.facing(); }, quit: (credits) => g.title(credits), atTitle: () => g.takeUpdate(),
    };
  }

  async boot() {
    const { progress, settings, status } = await this.save.load(); Object.assign(this.settings, settings); this.progress = progress || freshProgress(); this.applyAll();
    await this.backdrop(); this.fit(); this.state.go('menu'); this.loop.start(); this.reveal();
    this.menu.title({ damaged: 'Your save could not be read. It was set aside, and a new journey is ready.', 'restored-backup': 'Your latest save could not be read, so your previous journey was restored.', unavailable: 'This browser is not letting the game store data. You can play, but progress will not be kept.' }[status] || (this.renderer.software ? 'This browser is not using your graphics card, so the game will run slowly. Turn on graphics (hardware) acceleration in your browser settings, then restart the browser.' : undefined));
  }
  /** Title screen: Kael waits in the place the player last reached. */
  async backdrop() { const id = this.progress.run?.level || 'garden'; if (this.stage.world?.level.id !== id || this.stage.used) await this.stage.load(id, this.kept()); this.stage.used = false; this.menuT = 0; const w = this.stage.world; w.player.yaw = w.spawnPoint().yaw + Math.PI + 0.25; this.stage.kael.yaw = null; this.audio.setTheme('menu'); this.audio.muffle(false); }

  async title(credits) {
    this.cover('Returning'); this.audio.setTheme('menu'); await this.wait(420); if (!this.state.go('menu')) return; this.stage.used = true; if (this.takeUpdate()) return;
    try { await this.backdrop(); } catch (e) { this.fail(e); return; } this.reveal(); credits === true ? this.menu.credits() : this.menu.title();
  }

  async start(id, run = null) {
    if (this.busy) return; this.busy = true; const meta = LEVELS[levelIndex(id)];
    try {
      this.cover(meta.name); this.menu.hide(); if (this.input.device === 'keys') this.input.lock(); else if (this.input.device === 'touch') this.display.enter(); await this.wait(420); this.state.go('loading');
      const fresh = !run && this.stage.world?.level.id === id && !this.stage.used && Object.keys(this.progress.upgrades).every((u) => this.stage.world.upgrades[u]);
      if (!fresh) await this.stage.load(id, { snapshot: run, ...this.kept() });
      const w = this.stage.world; w.learn({ ...this.progress.skills }, this.progress.bank); w.player.hp = w.player.maxHp; w.player.yaw = w.spawnPoint().yaw; this.stage.kael.yaw = null; w.challenge(this.settings.difficulty); this.stage.used = true; this.levelTime = 0; this.hud.reset(); this.facing(); this.audio.setTheme(id); this.state.go('playing'); if (!run) this.store(); this.reveal();
      if (!run) { const dur = this.hud.say(w.level.intro); this.cine.play({ ...shots.arrival(w.player, w.player.yaw), done: () => {} }); setTimeout(() => this.state.is('playing') && this.hud.title(w.level.name, w.level.subtitle, 4.6), 900); this.introEnds = dur; } else this.hud.title(w.level.name, 'Continuing from your checkpoint', 3);
    } catch (e) { this.fail(e, () => this.start(id, run)); } finally { this.busy = false; }
  }
  async reload() { const w = this.stage.world; if (!w) return; const s = w.snapshot(), id = w.level.id, st = this.state.current; await this.stage.load(id, { snapshot: s, upgrades: w.upgrades, skills: w.skills, bank: w.bank }); this.stage.world.challenge(this.settings.difficulty); if (st === 'menu') this.stage.used = false; this.facing(); }

  facing() { this.cam.snap(this.stage.world.player.yaw); this.input.release(); }
  wait(ms) { return new Promise((r) => setTimeout(r, ms)); }
  cover(text) { this.loadText.textContent = text; this.loading.classList.remove('off'); }
  reveal() { this.loading.classList.add('off'); this.renderer.fx.fade = 1; this.renderer.fadeTo = 0; }
  fail(e, retry) { console.error(e); this.input.unlock(); const off = navigator.onLine === false; this.loadText.textContent = off ? 'You are offline and this part of the game has not been saved to your device yet. Connect once to finish the download.' : 'This level could not be loaded. Check your connection and try again.'; this.loading.querySelector('button')?.remove(); this.loading.append(h('button', { onclick: (ev) => { ev.target.remove(); retry ? retry() : location.reload(); } }, 'Try again')); }

  changed(to) {
    const play = to === 'playing'; this.display.keepAwake(play); this.input.enabled = play; this.hud.show(play || to === 'dead'); this.touch.show(play && this.input.device === 'touch'); if (!play) this.input.release(); if (!play && to !== 'loading') this.input.unlock(); if (play && this.menu.open) this.menu.hide(); document.body.dataset.state = to;
  }
  pause() { if (!this.state.is('playing') || !this.stage.world || this.stage.world.complete || this.stage.world.player.dead) return; this.state.go('paused'); this.input.unlock(); this.audio.muffle(true); const w = this.stage.world; this.menu.pause({ level: w.level.name, objective: w.objective }); }
  unpause() { if (!this.state.go('playing')) return; this.audio.muffle(false); this.input.lock(); }
  skip() { if (this.cine.shot && this.cine.shot.t > 0.5) { const b = this.stage.world.boss; this.cine.skip(); this.hud.card.classList.remove('on'); if (b.state === 'intro') b.endIntro(); if (this.cine.shot?.hush) this.hud.hush(); } }

  autoQuality() { return this.renderer.software ? 'low' : detectQuality(); }
  applyAll() { this.renderer.onStruggle = () => { if (this.settings.quality === 'auto') this.renderer.setQuality('low'); }; this.renderer.setQuality(this.settings.quality === 'auto' ? this.autoQuality() : this.settings.quality); this.applySetting(); }
  applySetting(k) { const s = this.settings; this.audio.setVolumes(s); this.hud.subtitles = s.subtitles; this.renderer.bright = s.brightness; if (this.stage.world) this.stage.world.challenge(s.difficulty); if (k === 'quality') this.renderer.setQuality(s.quality === 'auto' ? this.autoQuality() : s.quality); if (k) this.save.saveSettings(s); }

  store() { const w = this.stage.world; this.progress = { ...this.progress, upgrades: { ...w.upgrades }, skills: { ...w.skills }, bank: w.bank, run: w.complete ? null : w.snapshot(), playTime: this.progress.playTime + (this.levelTime - (this.storedAt || 0)) }; this.storedAt = this.levelTime; return this.save.save(this.progress).catch(() => false); }

  // ---- simulation --------------------------------------------------------
  step(dt, first) {
    const w = this.stage.world; if (!w || !this.state.is('playing', 'dead')) return;
    if (this.freeze > 0) { this.freeze -= dt; return; }
    const lock = this.cine.locks || w.complete, i = lock ? emptyIntent() : this.input.intent(this.cam, first); if (lock) this.input.pressed.clear();
    this.stage.savePrev(); w.step(dt, i); this.levelTime += dt; for (const e of w.drain()) this.on(e, w);
  }

  on(e, w) {
    this.stage.on(e); this.audio.on(e, this.cam, w.boss); const H = this.hud, R = this.renderer.fx, sh = (n) => this.cam.kick(n);
    switch (e.type) {
      case 'say': H.say(e.lines); break; case 'hint': H.showHint(e, this.input.device); break;
      case 'checkpoint': this.store().then((ok) => H.toast(ok ? 'Checkpoint saved' : 'Checkpoint reached')); break;
      case 'lore': H.hush(); H.say([{ who: 'echo', text: e.lore.text }]); H.toast(e.lore.title, 5); break;
      case 'upgrade': { const [a, b] = RELICS[e.kind]; H.title(a, b, 3.6); this.store(); break; }
      case 'puzzleSolved': if (e.focus) this.cine.play(shots.focus(e.focus, w.player)); break;
      case 'puzzleFail': H.toast('That was not the order'); break; case 'noEnergy': H.toast('Not enough energy', 1); break;
      case 'enemyHit': this.freeze = e.heavy ? 0.06 : 0.032; sh(e.heavy ? 0.3 : 0.14); break; case 'bossHit': this.freeze = e.heavy ? 0.07 : 0.035; sh(0.24); break; case 'enemyDeath': sh(0.3); break; case 'bossChip': this.freeze = e.heavy ? 0.03 : 0.015; sh(0.1); break; case 'heal': H.healed(); break; case 'secondWind': H.toast('Second wind', 2.4); R.speed = 1; break;
      case 'deflect': case 'clash': this.freeze = 0.08; sh(0.36); break; case 'playerHurt': R.hurt = 1; sh(0.55); this.input.device === 'touch' && this.touch.buzz(40); break;
      case 'dash': R.speed = 0.9; break; case 'land': if (e.power > 0.55) sh(0.24); break; case 'bossSlam': sh(0.5); break; case 'blast': sh(e.boss ? 0.45 : 0.2); break; case 'crusher': if (Math.abs(e.z - w.player.z) < 14) sh(0.14); break; case 'lightning': sh(0.22); break; case 'beamReflect': case 'shock': case 'crownBreak': case 'anchorCut': sh(0.5); this.freeze = 0.09; break;
      case 'fall': this.renderer.fx.fade = 1; this.cam.ready = false; break; case 'respawn': this.renderer.fx.fade = 1; if (w.tries) H.toast('You know its rhythm now. Its blows land softer', 4); break;
      case 'bossIntro': H.hush(); this.cine.play({ ...shots.bossIntro(e.boss, w.player), done: () => e.boss.endIntro() }); setTimeout(() => this.cine.active && H.title(e.boss.name[0] + e.boss.name.slice(1).toLowerCase(), e.boss.title, 3.2), 2100); break;
      case 'bossPhase': sh(0.6); break; case 'bossDefeat': H.hush(); this.cine.play({ ...shots.bossDefeat(e.boss), skippable: false }); this.slow = 1.5; this.freeze = 0.18; break;
      case 'coreRestored': { this.input.unlock(); H.hush(); const d = Math.max(7, 2.2 + w.level.outro.reduce((t, l) => t + HUD.duration(l) + 0.2, 0)); setTimeout(() => this.state.is('playing') && H.say(w.level.outro), 1800); this.cine.play({ ...shots.core(w.boss, w.player, d), hush: true, done: () => this.finish(w) }); this.store(); break; }
      case 'playerDeath': this.input.unlock(); R.hurt = 1; setTimeout(() => { if (this.stage.world === w && w.player.dead && this.state.go('dead')) { this.menu.dead(); this.audio.muffle(false); } }, 1700); break; default:
    }
  }

  /** What Kael carries from place to place. */
  kept() { const { upgrades, skills, bank } = this.progress; return { upgrades, skills, bank }; }
  /** Fragments, ranks and relics as they stand now, in a level or on the title screen. */
  purse() { const w = this.state.is('paused') ? this.stage.world : null; return w ? { bank: w.bank, skills: w.skills, upgrades: w.upgrades } : this.kept(); }
  buySkill(id) {
    const p = this.purse(), r = buy(p.bank, p.skills, id); if (!r) return false;
    if (this.state.is('paused')) { this.stage.world.learn(r.skills, r.bank); this.store(); } else { this.progress = { ...this.progress, ...r }; this.save.save(this.progress).catch(() => {}); }
    return true;
  }

  finish(w) {
    const id = w.level.id, i = levelIndex(id), stars = 1 + (w.level.lore.every((l) => w.done.has(l.id)) ? 1 : 0) + (w.deaths ? 0 : 1); this.progress = completeLevel({ ...this.progress, upgrades: { ...w.upgrades }, skills: { ...w.skills }, bank: w.bank }, id, w.fragmentCount, stars); this.save.save(this.progress).catch(() => {});
    this.state.go('complete'); this.audio.setTheme('menu'); this.menu.complete({ name: w.level.name, last: i === LEVELS.length - 1, next: LEVELS[i + 1], fragments: w.fragmentCount, echoes: [w.level.lore.filter((l) => w.done.has(l.id)).length, w.level.lore.length], time: this.levelTime, deaths: w.deaths + w.falls, stars });
  }

  // ---- drawing -----------------------------------------------------------
  frame(dt, alpha, real) {
    const w = this.stage.world; if (!w || this.state.is('loading')) return; const t = Math.min(real, 0.1), paused = this.state.is('paused');
    this.slow = Math.max(0, (this.slow || 0) - t); this.loop.timeScale = this.slow > 0 ? 0.3 : 1; this.input.pollPad(t);
    const vdt = paused ? 0 : dt; if (this.stage.kael) this.stage.kael.onStep ||= (s) => { this.audio.step(w.level.id, s); if (s > 6) this.stage.fx.burst(this.stage.pos.x, this.stage.pos.y + 0.05, this.stage.pos.z, { n: 2, color: 0x9c8f78, speed: 1.2, flat: true, size: 0.14, life: 0.35 }); };
    this.stage.update(vdt, this.state.is('menu') ? 1 : alpha);
    const p = w.player, o = this.stage.pos, C = this.renderer.camera; let v;
    if (this.state.is('menu')) { this.menuT += t; v = this.menuView(w, C.aspect); } else {
      const look = this.input.takeLook(t), b = w.boss, boss = b.active || b.state === 'dying' ? { x: b.x, z: b.z, tall: b.kind !== 'karrion' && !(b.kind === 'vael' && b.phase === 3) } : null, aiming = p.aiming && !this.cine.locks;
      const lz = aiming ? 0.6 : 1; this.cam.update(vdt || 1e-4, { x: o.x, y: o.y, z: o.z, vx: p.vx, vz: p.vz, grounded: p.grounded }, w.physics, { dx: paused || this.cine.locks ? 0 : look.dx * lz, dy: paused || this.cine.locks ? 0 : look.dy * lz, aiming, boss, assist: this.input.device !== 'keys', sprint: p.sprinting && p.speed > 9, shakeScale: this.settings.shake });
      v = this.cine.update(paused ? 0 : t, { pos: this.cam.pos, look: this.cam.look, fov: this.cam.fov }); if (C.aspect < 1) v = { ...v, fov: Math.min(80, v.fov * 1.24) };
    }
    C.position.set(v.pos.x, v.pos.y, v.pos.z); C.lookAt(v.look.x, v.look.y, v.look.z); if (Math.abs(C.fov - v.fov) > 0.01) { C.fov = v.fov; C.updateProjectionMatrix(); } C.updateMatrixWorld();
    // Fade Kael out of the way when a wall pushes the camera into him.
    if (!this.state.is('menu') && !this.cine.active && this.cam.dist < 1.1) this.stage.kael.inst.root.visible = false;
    this.stage.late(vdt); const cine = this.cine.locks; if (cine !== this.wasCine) { this.wasCine = cine; this.hud.cinema(!!cine, cine && this.cine.shot.skippable !== false && this.cine.shot.dur > 3); this.touch.show(!cine && this.state.is('playing') && this.input.device === 'touch'); }
    if (this.state.is('playing', 'dead')) { this.hud.update(t, w, { device: this.input.device, aiming: p.aiming, cine }); this.touch.update(w); this.audio.setIntensity(w.boss.active ? 2 : w.enemies.length ? 1 : 0); }
    if (!paused && !this.state.is('menu')) this.hud.tick(t); this.renderer.fx.low = this.state.is('playing') && p.hp / p.maxHp < 0.3 ? 1 : 0; this.audio.update(t); this.renderer.render(vdt, real, this.menuT + (this.levelTime || 0));
  }

  menuView(w, aspect) {
    const p = w.player, t = this.menuT, a = p.yaw + 0.5 + Math.sin(t * 0.07) * 0.16, wide = aspect > 1, r = wide ? 3.5 : 4.6, f = { x: Math.sin(a), z: Math.cos(a) }, side = wide ? Math.min(1.25, aspect * 0.7) : 0;
    const pos = { x: p.x + f.x * r, y: p.y + 1.05 + Math.sin(t * 0.11) * 0.08, z: p.z + f.z * r }, rx = f.z, rz = -f.x; // slide the view so Kael stands clear of the menu
    return { pos: { x: pos.x - rx * side, y: pos.y, z: pos.z - rz * side }, look: { x: p.x - rx * side, y: p.y + (wide ? 1.28 : 0.72), z: p.z - rz * side }, fov: wide ? 40 : 46 };
  }
}
