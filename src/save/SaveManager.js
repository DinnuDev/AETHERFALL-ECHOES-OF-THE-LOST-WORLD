import { cleanSkills, RELICS } from '../player/Skills.js';

export const SCHEMA = 2;
const LEVEL_IDS = ['garden', 'archive', 'machine', 'frost', 'ember', 'throne'], UPGRADES = Object.keys(RELICS);

export const freshProgress = () => ({ version: SCHEMA, unlocked: ['garden'], completed: [], upgrades: {}, skills: {}, bank: 0, best: {}, stars: {}, run: null, playTime: 0, savedAt: 0 });
export const defaultSettings = () => ({ version: SCHEMA, master: 0.8, music: 0.7, effects: 0.85, sensitivity: 1, invertY: false, quality: 'auto', shake: 1, subtitles: true, difficulty: 'normal', brightness: 1 });

const strings = (a, ok) => Array.isArray(a) && a.every((x) => typeof x === 'string' && (!ok || ok.includes(x)));
const num = (v, a, b, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d);

/** Bring any older save up to date. Returns null when it cannot be trusted. */
export function migrate(s) {
  if (!s || typeof s !== 'object') return null;
  let d = s;
  if (d.version === 1) { // v1 kept a flat list of upgrades and no best scores
    d = { ...d, version: 2, upgrades: Object.fromEntries((Array.isArray(d.upgrades) ? d.upgrades : []).map((u) => [u, true])), best: {}, playTime: d.playTime || 0 };
  }
  if (d.version !== SCHEMA || !strings(d.unlocked, LEVEL_IDS) || !d.unlocked.length || !strings(d.completed, LEVEL_IDS) || !d.upgrades || typeof d.upgrades !== 'object') return null;
  let run = null;
  if (d.run) { const r = d.run; if (!LEVEL_IDS.includes(r.level) || !Number.isInteger(r.checkpoint) || r.checkpoint < 0 || !strings(r.done) || !strings(r.collected)) return null; run = { level: r.level, checkpoint: r.checkpoint, done: r.done, collected: r.collected, fragments: num(r.fragments, 0, 1e6, 0) }; }
  // Saves from before the upgrade screen: everything collected so far can be spent. Levels added since open up behind the ones already finished.
  const best = Object.fromEntries(LEVEL_IDS.filter((l) => d.best?.[l]).map((l) => [l, num(d.best[l], 0, 1e6, 0)])), earned = Object.values(best).reduce((a, n) => a + n, run?.fragments || 0);
  const unlocked = LEVEL_IDS.filter((l, i) => d.unlocked.includes(l) || d.completed.includes(l) || d.completed.includes(LEVEL_IDS[i - 1]));
  return { version: SCHEMA, unlocked, completed: d.completed, upgrades: Object.fromEntries(UPGRADES.filter((u) => d.upgrades[u]).map((u) => [u, true])), skills: cleanSkills(d.skills), bank: d.bank === undefined ? earned : Math.floor(num(d.bank, 0, 1e7, 0)), best, stars: Object.fromEntries(LEVEL_IDS.filter((l) => d.completed.includes(l)).map((l) => [l, num(d.stars?.[l], 1, 3, 1)])), run, playTime: num(d.playTime, 0, 1e9, 0), savedAt: num(d.savedAt, 0, 1e15, 0) };
}
export function cleanSettings(s) {
  const d = defaultSettings(); if (!s || typeof s !== 'object') return d; const pick = (k, o) => (o.includes(s[k]) ? s[k] : d[k]);
  return { version: SCHEMA, master: num(s.master, 0, 1, d.master), music: num(s.music, 0, 1, d.music), effects: num(s.effects, 0, 1, d.effects), sensitivity: num(s.sensitivity, 0.2, 3, 1), shake: num(s.shake, 0, 1, 1), brightness: num(s.brightness, 0.6, 1.6, 1), invertY: !!s.invertY, subtitles: s.subtitles !== false, quality: pick('quality', ['auto', 'low', 'medium', 'high', 'ultra']), difficulty: pick('difficulty', ['story', 'normal', 'hard']) };
}

/** Thin promise wrapper over one IndexedDB store. */
class Db {
  constructor(idb, name = 'aetherfall') { this.idb = idb; this.name = name; }
  open() { return (this.p ||= new Promise((ok, no) => { if (!this.idb) { no(new Error('IndexedDB is not available')); return; } const r = this.idb.open(this.name, 1); r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('kv')) r.result.createObjectStore('kv'); }; r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); this.p = null; }; ok(r.result); }; r.onerror = () => no(r.error); r.onblocked = () => no(new Error('Save storage is busy in another tab')); }).catch((e) => { this.p = null; throw e; })); }
  async run(mode, f) { const db = await this.open(); return new Promise((ok, no) => { const t = db.transaction('kv', mode), r = f(t.objectStore('kv')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); }
  get(k) { return this.run('readonly', (s) => s.get(k)); }
  put(k, v) { return this.run('readwrite', (s) => s.put(v, k)); }
  del(k) { return this.run('readwrite', (s) => s.delete(k)); }
}

/**
 * Progress and settings. A save is only replaced by one that validated; starting
 * over moves the old journey to a backup; unreadable saves are set aside, not erased.
 */
export class SaveManager {
  constructor(idb = globalThis.indexedDB, name) { this.db = new Db(idb, name); this.memory = {}; this.persistent = true; this.queue = Promise.resolve(); }
  async read(k) { if (!this.persistent) return this.memory[k]; try { return await this.db.get(k); } catch { this.persistent = false; return this.memory[k]; } }
  write(k, v) { // writes are serialised so an older save can never land after a newer one
    this.memory[k] = v; this.queue = this.queue.then(async () => { if (!this.persistent) return false; try { await (v === undefined ? this.db.del(k) : this.db.put(k, v)); return true; } catch { this.persistent = false; return false; } }); return this.queue;
  }

  async load() {
    const raw = await this.read('progress'); let status = 'ok', progress = raw === undefined ? null : migrate(raw);
    if (raw !== undefined && !progress) { await this.write('damaged', { at: Date.now(), raw }); const b = migrate(await this.read('backup')); progress = b; status = b ? 'restored-backup' : 'damaged'; }
    if (!this.persistent) status = 'unavailable';
    const settings = cleanSettings(await this.read('settings')); this.backup = migrate(await this.read('backup'));
    return { progress, settings, status };
  }
  async save(progress) { const p = migrate({ ...progress, savedAt: Date.now() }); if (!p) throw new Error('Refusing to store an invalid save'); return this.write('progress', p); }
  saveSettings(s) { return this.write('settings', cleanSettings(s)); }
  /** Begin again, keeping the previous journey recoverable. */
  async startNew(previous) { if (previous && (previous.run || previous.completed.length)) { this.backup = migrate(previous); await this.write('backup', this.backup); } const p = freshProgress(); await this.save(p); return p; }
  async restoreBackup(current) { if (!this.backup) return null; const b = this.backup; this.backup = current && (current.run || current.completed.length) ? migrate(current) : null; await this.write('backup', this.backup || undefined); await this.save(b); return b; }
}
