import { h } from './dom.js';

/** Settings form. Every change applies at once and is stored straight away. */
export function settingsView(s, { change, backup, restore, done, installable, install, persistent, display }) {
  const slider = (key, label, min, max, step, fmt) => { const out = h('output', {}, fmt(s[key])); return h('label.row', {}, h('span', {}, label), h('input', { type: 'range', min, max, step, value: s[key], 'data-key': key, oninput: (e) => { s[key] = Number(e.target.value); out.textContent = fmt(s[key]); change(key); } }), out); };
  const choice = (key, label, opts, note) => h('label.row', {}, h('span', {}, label, note && h('small', {}, note)), h('select', { 'data-key': key, onchange: (e) => { s[key] = e.target.value; change(key); } }, opts.map(([v, t]) => h('option', { value: v, selected: s[key] === v }, t))));
  const toggle = (key, label) => h('label.row', {}, h('span', {}, label), h('input', { type: 'checkbox', role: 'switch', 'data-key': key, checked: s[key], onchange: (e) => { s[key] = e.target.checked; change(key); } }));
  const pct = (v) => `${Math.round(v * 100)}%`;
  return h('div.sheet', {}, h('h2', {}, 'Settings'),
    h('div.cols', {},
      h('section', {}, h('h3', {}, 'Sound'), slider('master', 'Overall volume', 0, 1, 0.05, pct), slider('music', 'Music', 0, 1, 0.05, pct), slider('effects', 'Effects', 0, 1, 0.05, pct), toggle('subtitles', 'Subtitles'),
        h('h3', {}, 'Camera'), slider('sensitivity', 'Look speed', 0.2, 3, 0.1, (v) => `${v.toFixed(1)}×`), toggle('invertY', 'Invert up and down'), slider('shake', 'Screen shake', 0, 1, 0.1, pct)),
      h('section', {}, h('h3', {}, 'Picture'), choice('quality', 'Detail', [['auto', 'Automatic'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']], 'Texture and foliage changes appear when a level next loads'), slider('brightness', 'Brightness', 0.6, 1.6, 0.05, pct),
        display.possible && !display.installed && h('div.row', {}, h('span', {}, 'Full screen'), h('button.plain', { 'data-id': 'fullscreen', onclick: async (e) => { const b = e.currentTarget; await display.toggle(); b.textContent = display.active ? 'Leave' : 'Turn on'; } }, display.active ? 'Leave' : 'Turn on')),
        h('h3', {}, 'Challenge'), choice('difficulty', 'Damage taken', [['story', 'Light'], ['normal', 'Standard'], ['hard', 'Heavy']]),
        h('h3', {}, 'Journey'), !persistent && h('p.note', {}, 'This browser is not letting the game store data, so progress will be lost when you close it.'), backup ? h('div.row', {}, h('span', {}, 'Previous journey', h('small', {}, `${backup.completed.length} of 3 cores restored`)), h('button.plain', { onclick: restore }, 'Bring it back')) : h('p.note', {}, 'Starting a new game keeps your last journey here.'),
        !display.installed && display.apple && h('p.note', { 'data-id': 'apple-install' }, 'To play full screen and offline, open this page in Safari, tap Share, then Add to Home Screen.'),
        installable && h('div.row', {}, h('span', {}, 'Play offline', h('small', {}, 'Adds Aetherfall to this device, full screen')), h('button.plain', { onclick: install }, 'Install')))),
    h('div.foot', {}, h('button.go', { onclick: done, 'data-back': true }, 'Done')));
}
