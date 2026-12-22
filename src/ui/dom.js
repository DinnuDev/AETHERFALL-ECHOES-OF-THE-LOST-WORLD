/** Tiny element builder: h('button.primary', { onclick }, 'Text', child) */
export function h(sel, attrs = {}, ...kids) {
  const [tag, ...cls] = sel.split('.'), svg = /^(svg|path|g|circle)$/.test(tag), e = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag || 'div');
  if (cls.length) e.setAttribute('class', cls.join(' '));
  for (const [k, v] of Object.entries(attrs)) { if (v === undefined || v === null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'html') e.innerHTML = v; else e.setAttribute(k, v === true ? '' : v); }
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) e.append(c);
  return e;
}
export const clearEl = (e) => { while (e.firstChild) e.firstChild.remove(); return e; };
export const time = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** SVG arc path between two angles in degrees, clockwise from 12 o'clock. */
export function arc(r, a0, a1, c = 60) { const p = (a) => { const t = ((a - 90) * Math.PI) / 180; return `${(c + r * Math.cos(t)).toFixed(2)} ${(c + r * Math.sin(t)).toFixed(2)}`; }; return `M${p(a0)}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${p(a1)}`; }
