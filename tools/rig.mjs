import * as THREE from 'three';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Superellipse cross-sections stacked up the y axis: the base shape of every armour plate. */
export function loft(rings, seg = 14, crease = 0.6) {
  const pos = [], idx = [];
  rings.forEach((r) => {
    const n = r.n ?? 2.6;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2 + (r.tw || 0), c = Math.cos(a), s = Math.sin(a);
      const k = Math.pow(Math.pow(Math.abs(c), n) + Math.pow(Math.abs(s), n), -1 / n);
      pos.push((r.ox || 0) + c * k * r.rx, r.y, (r.oz || 0) + s * k * (r.rz ?? r.rx));
    }
  });
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) {
    const a = j * seg + i, b = j * seg + ((i + 1) % seg), c = a + seg, d = b + seg;
    idx.push(a, c, b, b, c, d);
  }
  for (const [j, flip] of [[0, false], [rings.length - 1, true]]) {
    const r = rings[j], ci = pos.length / 3;
    pos.push(r.ox || 0, r.y, r.oz || 0);
    for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + ((i + 1) % seg); flip ? idx.push(ci, b, a) : idx.push(ci, a, b); }
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  if (rings[rings.length - 1].y < rings[0].y) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } }
  return toCreasedNormals(g, crease);
}

/** Chamfered block, optionally narrower at the top. */
export function block(w, h, d, { taper = 1, taperZ = taper, bevel = 0.12, n = 7, seg = 16 } = {}) {
  const b = Math.min(w, h, d) * bevel;
  return loft([
    { y: -h / 2, rx: w / 2 - b, rz: d / 2 - b, n }, { y: -h / 2 + b, rx: w / 2, rz: d / 2, n },
    { y: h / 2 - b, rx: (w / 2) * taper, rz: (d / 2) * taperZ, n }, { y: h / 2, rx: (w / 2) * taper - b, rz: (d / 2) * taperZ - b, n },
  ], seg, 0.5);
}

/** Flat blade/fin: outline points in the xy plane, thinned toward the edge. */
export function fin(points, thick) {
  const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: thick * 0.4, bevelEnabled: true, bevelThickness: thick * 0.3, bevelSize: thick * 0.5, bevelOffset: -thick * 0.5, bevelSegments: 1, curveSegments: 6 });
  g.translate(0, 0, -thick * 0.2); g.deleteAttribute('uv');
  return toCreasedNormals(g.index ? g.toNonIndexed() : g, 0.5);
}
export const torus = (r, t, arc = Math.PI * 2, a = 8, b = 28) => { const g = new THREE.TorusGeometry(r, t, a, b, arc).toNonIndexed(); g.deleteAttribute('uv'); return g; };
export const ball = (r, d = 2) => { const g = new THREE.IcosahedronGeometry(r, d); g.deleteAttribute('uv'); return toCreasedNormals(g, 1.2); };
export const tube = (pts, r, seg = 12, rad = 6) => { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, rad).toNonIndexed(); g.deleteAttribute('uv'); return g; };
export const place = (g, { p = [0, 0, 0], r = [0, 0, 0], s = 1 } = {}) => {
  g = g.clone();
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...(Array.isArray(s) ? s : [s, s, s]))));
  if (Array.isArray(s) && s[0] * s[1] * s[2] < 0) { // mirrored: restore winding
    for (const k of Object.keys(g.attributes)) { const a = g.attributes[k].array, n = g.attributes[k].itemSize; for (let i = 0; i < a.length; i += n * 3) for (let j = 0; j < n; j++) { const t = a[i + j]; a[i + j] = a[i + n + j]; a[i + n + j] = t; } }
  }
  return g;
};

/** Collects parts per bone, then emits one skinned mesh per material: a whole character in a few draw calls. */
export class Rig {
  constructor(name) { this.name = name; this.bones = {}; this.parts = {}; this.order = []; this.bone('root', null, [0, 0, 0]); }
  bone(name, parent, p) { const b = new THREE.Bone(); b.name = name; b.position.set(...p); this.bones[name] = b; this.order.push(name); if (parent) this.bones[parent].add(b); return this; }
  add(bone, mat, geo, t) { (this.parts[mat] ||= []).push({ bone, geo: place(geo.index ? geo.toNonIndexed() : geo, t) }); return this; }

  build(materials) {
    const root = this.bones.root;
    root.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(this.order.map((n) => this.bones[n]));
    const group = new THREE.Group(); group.name = this.name; group.add(root);
    let tris = 0;
    for (const [mat, list] of Object.entries(this.parts)) {
      const geos = list.map(({ bone, geo }) => {
        const g = geo.clone().applyMatrix4(this.bones[bone].matrixWorld), n = g.attributes.position.count, i = this.order.indexOf(bone);
        const si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), col = new Uint8Array(n * 3);
        const box = new THREE.Box3().setFromBufferAttribute(g.attributes.position), h = Math.max(1e-3, box.max.y - box.min.y);
        const tint = 0.93 + ((i * 37 + list.length * 11) % 13) / 100;
        for (let k = 0; k < n; k++) {
          si[k * 4] = i; sw[k * 4] = 255;
          // Baked occlusion: undersides and lower edges of each plate sit darker.
          const up = g.attributes.normal.getY(k) * 0.5 + 0.5, hy = (g.attributes.position.getY(k) - box.min.y) / h;
          const v = tint * (0.62 + 0.24 * up + 0.14 * hy); col.fill(Math.round(Math.min(1, v) * 255), k * 3, k * 3 + 3);
        }
        g.normalizeNormals(); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
        return g;
      });
      const merged = mergeVertices(mergeGeometries(geos), 1e-4); tris += merged.index.count / 3;
      const mesh = new THREE.SkinnedMesh(merged, materials[mat]);
      mesh.name = `${this.name}_${mat}`; mesh.bind(skeleton, new THREE.Matrix4()); group.add(mesh);
    }
    console.log(`${this.name}: ${this.order.length} bones, ${tris} triangles, ${Object.keys(this.parts).length} draw calls`);
    return group;
  }
}
