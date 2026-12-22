import { h, clearEl, time } from './dom.js';
import { settingsView } from './Settings.js';
import { SKILLS, RELICS, rank, price } from '../player/Skills.js';
import { LEVELS } from '../world/LevelManager.js';

/** Every full-screen menu: title, levels, settings, credits, pause, defeat and level end. */
export class MainMenu {
  constructor(root, api) { this.api = api; this.el = h('div.menu', { hidden: true }); root.append(this.el); this.stack = []; window.addEventListener('keydown', (e) => this.open && this.key(e)); /* on the window, so keys work before anything in the menu has focus */ this.el.addEventListener('focusin', () => api.sound('move')); }

  show(view, kind) { clearEl(this.el); this.el.hidden = false; this.el.className = `menu ${kind}`; this.el.append(view); this.kind = kind; requestAnimationFrame(() => { this.el.classList.add('in'); (this.el.querySelector('[data-first]') || this.el.querySelector('button:not([disabled])'))?.focus({ preventScroll: true }); }); }
  hide() { this.el.hidden = true; this.kind = null; clearEl(this.el); }
  get open() { return !this.el.hidden; }

  items() { return [...this.el.querySelectorAll('button:not([disabled]),input,select')]; }
  move(d) { const l = this.items(), i = l.indexOf(document.activeElement); l[(i + d + l.length) % l.length]?.focus(); }
  key(e) { const t = e.target.tagName; if (e.key === 'ArrowDown' && t !== 'SELECT') { e.preventDefault(); this.move(1); } else if (e.key === 'ArrowUp' && t !== 'SELECT') { e.preventDefault(); this.move(-1); } else if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.back(); } }
  back() { this.el.querySelector('[data-back]')?.click(); }
  pad(i) { const a = document.activeElement; if (i === 12) this.move(-1); if (i === 13) this.move(1); if (i === 0) { if (a?.tagName === 'SELECT') { a.selectedIndex = (a.selectedIndex + 1) % a.options.length; a.dispatchEvent(new Event('change')); } else a?.click(); } if (i === 1) this.back(); if ((i === 14 || i === 15) && a?.type === 'range') { i === 15 ? a.stepUp() : a.stepDown(); a.dispatchEvent(new Event('input')); } }

  btn(label, f, o = {}) { return h('button', { disabled: o.disabled, 'data-first': o.first, 'data-back': o.back, 'data-id': o.id, class: o.cls, onclick: () => { this.api.sound(o.back ? 'back' : 'ok'); f(); } }, h('span', {}, label), o.note && h('small', {}, o.note)); }

  title(notice) {
    const { progress: p } = this.api, has = !!(p && (p.run || p.completed.length)), at = p?.run ? LEVELS.find((l) => l.id === p.run.level).name : has ? LEVELS.find((l) => !p.completed.includes(l.id))?.name || 'All cores restored' : null;
    this.show(h('div.title', {},
      h('h1', {}, 'Aetherfall', h('span', {}, 'Echoes of the Lost World')),
      h('nav', {}, this.btn('Continue', () => this.api.resume(), { id: 'continue', disabled: !has, first: has, note: at }), this.btn('New game', () => (has ? this.confirmNew() : this.api.newGame()), { id: 'new', first: !has }), this.btn('Upgrades', () => this.upgrades(() => this.title()), { id: 'upgrades' }), this.btn('Level selection', () => this.levels(), { id: 'levels' }), this.btn('Settings', () => this.settings(() => this.title()), { id: 'settings' }), !this.api.display.installed && this.btn('Install game', () => this.install(), { id: 'install' }), this.btn('Credits', () => this.credits(), { id: 'credits' })),
      (this.notice = notice) && h('p.notice', { role: 'status' }, notice)), 'at-title'); this.api.atTitle?.();
  }

  /** Installs straight away where the browser lets a page ask; otherwise shows the two taps that do it. */
  async install() {
    if (this.api.installPrompt) { if (await this.api.install()) this.title('Aetherfall is installed. Open it from your home screen or apps to play full screen.'); return; }
    const d = this.api.display, touch = this.api.device() === 'touch', steps = d.apple && touch ? ['Tap the Share button in Safari.', 'Choose Add to Home Screen, then Add.'] : d.apple ? ['Open this page in Safari or Chrome.', 'In Safari choose File, then Add to Dock. In Chrome, use the install icon in the address bar.'] : touch ? ['Open your browser’s menu.', 'Choose Install app, or Add to Home screen.'] : ['Open this page in Chrome or Edge.', 'Use the install icon at the end of the address bar.'];
    this.show(h('div.sheet.small', {}, h('h2', {}, 'Install Aetherfall'), h('ol.steps', {}, steps.map((t) => h('li', {}, t))), h('p', {}, 'It then opens full screen in landscape, works offline and keeps itself up to date.'), h('div.foot', {}, this.btn('Back', () => this.title(), { back: true, first: true }))), 'over');
  }

  confirmNew() { this.show(h('div.sheet.small', {}, h('h2', {}, 'Start a new journey?'), h('p', {}, 'Your current journey is set aside, not deleted. You can bring it back from Settings.'), h('div.foot', {}, this.btn('Keep playing this one', () => this.title(), { back: true, first: true }), this.btn('Start new', () => this.api.newGame(), { id: 'confirm-new', cls: 'go' }))), 'over'); }

  levels() {
    const { progress: p } = this.api;
    this.show(h('div.sheet.levels', {}, h('header', {}, h('h2', {}, 'Level selection'), this.btn('Back', () => this.title(), { back: true, cls: 'go' })), h('ol', {}, LEVELS.map((l, i) => { const open = p?.unlocked.includes(l.id), done = p?.completed.includes(l.id); return h('li', { class: `${l.id}${open ? '' : ' shut'}` }, h('button', { disabled: !open, 'data-id': `level-${l.id}`, 'data-first': i === 0, onclick: () => { this.api.sound('ok'); this.api.playLevel(l.id); } }, h('b', {}, l.numeral), h('span', {}, l.name, h('small', {}, open ? l.blurb : `Restore the core in ${LEVELS[i - 1].name} to open this`)), done && h('em', { 'aria-label': `Core restored, ${p.stars?.[l.id] || 1} of 3 marks` }, marks(p.stars?.[l.id] || 1)))); }))), 'over');
  }

  /** Spend fragments. Opened from the title, the pause menu and the end of a level. */
  upgrades(done, focus) {
    const { bank, skills, upgrades } = this.api.purse(), groups = [...new Set(SKILLS.map((s) => s.group))], relics = Object.keys(RELICS).filter((k) => upgrades[k]);
    const card = (s) => { const n = rank(skills, s.id), c = price(skills, s.id), can = c !== null && bank >= c; return h('li', {}, h('button', { 'data-id': `skill-${s.id}`, 'aria-disabled': !can && 'true', class: c === null ? 'full' : can ? 'can' : '', onclick: () => { if (this.api.buy(s.id)) { this.api.sound('ok'); this.upgrades(done, s.id); } else this.api.sound('back'); } }, h('span', {}, s.name, h('small', {}, s.text)), h('i.ranks', { 'aria-label': `Rank ${n} of ${s.costs.length}` }, s.costs.map((_, i) => h(i < n ? 'u.on' : 'u'))), h('em', {}, c === null ? 'Complete' : `${c}`))); };
    const at = this.el.querySelector('.sheet')?.scrollTop || 0;
    this.show(h('div.sheet.skills', {}, h('header', {}, h('h2', {}, 'Upgrades'), h('p.purse', { role: 'status' }, h('b', {}, `${bank}`), ' fragments'), h('button.go', { 'data-back': true, 'data-first': !focus, onclick: () => { this.api.sound('back'); done(); } }, 'Done')), h('div.groups', {}, groups.map((g) => h('section', {}, h('h3', {}, g), h('ol', {}, SKILLS.filter((s) => s.group === g).map(card))))),
      h('p.note', {}, relics.length ? `Relics found: ${relics.map((k) => RELICS[k][0]).join(', ')}.` : 'Defeat enemies and explore for fragments. Every level also hides one relic.')), 'over');
    if (focus) { const e = this.el.querySelector(`[data-id=skill-${focus}]`); e.dataset.first = ''; this.el.classList.add('in'); this.el.querySelector('.sheet').scrollTop = at; }
  }

  settings(done) { const a = this.api; this.show(settingsView(a.settings, { change: a.changeSetting, backup: a.save.backup, persistent: a.save.persistent, restore: async () => { await a.restore(); this.title('Your previous journey is back.'); }, display: a.display, done: () => { a.sound('back'); done(); } }), 'over'); }

  credits() {
    this.show(h('div.sheet', {}, h('h2', {}, 'Credits'), h('div.cols', {}, h('section', {}, h('h3', {}, 'Aetherfall'), h('p', {}, 'Story, world, characters, code, models, textures, score and sound were all made for this game. Every surface is computed and every note is synthesised as you play.'), h('p', {}, 'Direction by DinnuDev. Built with Claude.')), h('section', {}, h('h3', {}, 'With thanks to'), h('p', {}, 'three.js, for drawing it. MIT licence.'), h('p', {}, 'Forum by Denis Masharov and Jura by Daniel Johnson, for the lettering. SIL Open Font Licence.'), h('p', {}, 'Vite, Vitest and Playwright, for building and testing it.'))), h('div.foot', {}, this.btn('Back', () => this.title(), { back: true }))), 'over');
  }

  pause(info) {
    this.show(h('div.sheet.small', {}, h('h2', {}, 'Paused'), h('p', {}, `${info.level}. ${info.objective}.`), h('nav', {}, this.btn('Resume', () => this.api.unpause(), { first: true, back: true, id: 'resume' }), this.btn('Save progress', async () => { const ok = await this.api.saveNow(); this.el.querySelector('[data-id=save] span').textContent = ok ? 'Progress saved' : 'This browser will not store data'; }, { id: 'save', note: 'Keeps everything collected' }), this.btn('Upgrades', () => this.upgrades(() => this.pause(info)), { id: 'upgrades' }), this.btn('Return to checkpoint', () => this.api.toCheckpoint(), { id: 'checkpoint' }), this.btn('Settings', () => this.settings(() => this.pause(info)), { id: 'settings' }), this.btn('Leave to title', () => this.api.quit(), { id: 'quit' })), this.controls()), 'over paused');
  }
  controls() { const d = this.api.device(); const rows = { keys: [['WASD', 'Move'], ['Mouse', 'Look'], ['Space', 'Jump, twice for a second lift'], ['Shift', 'Dash, hold to sprint'], ['Q', 'Dodge'], ['Left click', 'Blade'], ['Right click', 'Bolt, hold to aim'], ['E', 'Interact']], pad: [['Left stick', 'Move'], ['Right stick', 'Look'], ['A', 'Jump'], ['RB', 'Dash, hold to sprint'], ['B', 'Dodge'], ['X', 'Blade'], ['RT', 'Bolt, hold LT to aim'], ['Y', 'Interact']], touch: [['Left thumb', 'Move'], ['Right side, swipe', 'Look'], ['Dash, held', 'Sprint']] }[d]; return h('dl', {}, rows.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])); }

  dead() { this.show(h('div.sheet.small', {}, h('h2', {}, 'The light went out'), h('p', {}, 'Your last checkpoint still remembers you.'), h('nav', {}, this.btn('Rise again', () => this.api.respawn(), { first: true, id: 'respawn' }), this.btn('Leave to title', () => this.api.quit(), { id: 'quit' }))), 'over fallen'); }

  complete(r) {
    this.show(h('div.sheet.small.done', {}, h('h2', {}, r.last ? 'The land comes down gently' : `${r.name} is restored`), r.last && h('p', {}, 'Six cores burn, and the people inside them are lowering a world to the ground. Somewhere below, someone has left a lamp in the window. Kael goes to find out who.'), h('p.marks', { 'aria-label': `${r.stars} of 3 marks` }, marks(r.stars), h('small', {}, 'Core restored, every echo heard, never fallen in battle')), h('dl', {}, h('dt', {}, 'Fragments'), h('dd', {}, `${r.fragments}`), h('dt', {}, 'Echoes heard'), h('dd', {}, `${r.echoes[0]} of ${r.echoes[1]}`), h('dt', {}, 'Time'), h('dd', {}, time(r.time)), h('dt', {}, 'Times fallen'), h('dd', {}, `${r.deaths}`)), h('nav', {}, r.next && this.btn(`Go on to ${r.next.name}`, () => this.api.playLevel(r.next.id), { first: true, id: 'next' }), r.last && this.btn('Credits', () => { this.api.quit(true); }, { first: true, id: 'credits' }), this.btn('Upgrades', () => this.upgrades(() => this.complete(r)), { id: 'upgrades' }), this.btn('Leave to title', () => this.api.quit(), { id: 'quit' }))), 'over');
  }
}
/** Three marks per level, filled as they are earned. */
const marks = (n) => [0, 1, 2].map((i) => h(i < n ? 'i.mark.on' : 'i.mark'));
