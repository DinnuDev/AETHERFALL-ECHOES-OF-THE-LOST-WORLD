/**
 * Authors every character in code and writes optimised, skinned .glb files.
 *   npm run models
 */
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { Rig, loft, block, fin, torus, ball, tube } from './rig.mjs';
import { buildClips } from './kael-anim.mjs';

globalThis.FileReader = class { readAsArrayBuffer(b) { b.arrayBuffer().then((r) => { this.result = r; this.onloadend(); }); } readAsDataURL(b) { b.arrayBuffer().then((r) => { this.result = `data:${b.type};base64,${Buffer.from(r).toString('base64')}`; this.onloadend(); }); } };

const M = (name, color, metalness, roughness, emissive, power = 1) => {
  const m = new THREE.MeshStandardMaterial({ name, color, metalness, roughness, vertexColors: true });
  if (emissive !== undefined) { m.emissive = new THREE.Color(emissive); m.emissiveIntensity = power; }
  return m;
};
const PI = Math.PI;

function kael() {
  const r = new Rig('kael');
  r.bone('hips', 'root', [0, 0.98, 0]).bone('spine', 'hips', [0, 0.1, 0]).bone('chest', 'spine', [0, 0.17, 0]).bone('neck', 'chest', [0, 0.31, 0]).bone('head', 'neck', [0, 0.07, 0.01]);
  for (const [k, s] of [['L', 1], ['R', -1]]) {
    r.bone(`arm${k}`, 'chest', [0.235 * s, 0.22, 0]).bone(`fore${k}`, `arm${k}`, [0, -0.29, 0]).bone(`hand${k}`, `fore${k}`, [0, -0.27, 0]);
    r.bone(`leg${k}`, 'hips', [0.115 * s, -0.05, 0]).bone(`shin${k}`, `leg${k}`, [0, -0.44, 0]).bone(`foot${k}`, `shin${k}`, [0, -0.42, 0]);
  }
  r.bone('blade', 'foreR', [-0.055, -0.2, 0.03]).bone('halo', 'chest', [0, 0.16, -0.2]);

  // Torso
  r.add('hips', 'dark', loft([{ y: -0.12, rx: 0.12, rz: 0.1 }, { y: -0.02, rx: 0.175, rz: 0.125 }, { y: 0.1, rx: 0.145, rz: 0.105 }]));
  r.add('hips', 'trim', loft([{ y: 0.045, rx: 0.172, rz: 0.13 }, { y: 0.06, rx: 0.18, rz: 0.138 }, { y: 0.095, rx: 0.172, rz: 0.13 }]));
  for (const s of [1, -1]) r.add('hips', 'slate', block(0.13, 0.2, 0.05, { taper: 1.15 }), { p: [0.15 * s, -0.07, 0.035], r: [-0.12, 1.15 * s, 0.16 * s] });
  r.add('hips', 'slate', block(0.12, 0.19, 0.04, { taper: 1.35 }), { p: [0, -0.08, 0.125], r: [-0.12, 0, 0] });
  r.add('hips', 'slate', block(0.17, 0.16, 0.045, { taper: 1.3 }), { p: [0, -0.05, -0.12], r: [0.18, 0, 0] });
  r.add('spine', 'dark', loft([{ y: -0.02, rx: 0.14, rz: 0.1 }, { y: 0.09, rx: 0.13, rz: 0.098 }, { y: 0.19, rx: 0.16, rz: 0.115 }]));
  for (let i = 0; i < 3; i++) r.add('spine', i === 1 ? 'trim' : 'slate', block(0.17 + i * 0.02, 0.044, 0.05, { bevel: 0.25 }), { p: [0, 0.02 + i * 0.058, 0.092 + i * 0.006] });
  r.add('chest', 'dark', loft([{ y: -0.02, rx: 0.165, rz: 0.12 }, { y: 0.12, rx: 0.21, rz: 0.14 }, { y: 0.26, rx: 0.17, rz: 0.11 }, { y: 0.32, rx: 0.075, rz: 0.075 }]));
  r.add('chest', 'armor', loft([{ y: 0.0, rx: 0.15, rz: 0.07, oz: 0.07, n: 3.4 }, { y: 0.08, rx: 0.205, rz: 0.098, oz: 0.075, n: 3.4 }, { y: 0.2, rx: 0.2, rz: 0.085, oz: 0.065, n: 3.4 }, { y: 0.275, rx: 0.12, rz: 0.055, oz: 0.05, n: 3 }], 18, 0.42));
  r.add('chest', 'armor', loft([{ y: 0.0, rx: 0.15, rz: 0.06, oz: -0.08, n: 3.4 }, { y: 0.1, rx: 0.2, rz: 0.075, oz: -0.085, n: 3.4 }, { y: 0.25, rx: 0.17, rz: 0.06, oz: -0.07, n: 3 }], 18, 0.42));
  r.add('chest', 'trim', torus(0.052, 0.013), { p: [0, 0.135, 0.172], r: [-0.08, 0, 0] });
  r.add('chest', 'energy', ball(0.038, 1), { p: [0, 0.135, 0.166], s: [1, 1, 0.5] });
  for (const s of [1, -1]) { r.add('chest', 'energy', block(0.012, 0.11, 0.012), { p: [0.1 * s, 0.075, 0.155], r: [0, 0.3 * s, -0.5 * s] }); r.add('chest', 'trim', block(0.06, 0.05, 0.17), { p: [0.11 * s, 0.285, 0], r: [0, 0, -0.35 * s] }); }
  r.add('chest', 'dark', loft([{ y: 0.27, rx: 0.085, rz: 0.085 }, { y: 0.36, rx: 0.062, rz: 0.065 }]));
  r.add('chest', 'armor', torus(0.098, 0.022, PI * 1.5, 7, 22), { p: [0, 0.3, -0.005], r: [PI / 2 - 0.12, 0, PI * 0.25 + PI] });

  // Back reactor: a broken ring, the thing you see most in third person.
  r.add('halo', 'dark', loft([{ y: -0.03, rx: 0.1 }, { y: 0.03, rx: 0.085 }]), { r: [-PI / 2, 0, 0] });
  r.add('halo', 'energy', ball(0.055, 2), { p: [0, 0, -0.035], s: [1, 1, 0.55] });
  r.add('halo', 'armor', torus(0.17, 0.02, PI * 0.72, 7, 22), { p: [0, 0, -0.05], r: [0, 0, PI * 0.14] });
  r.add('halo', 'armor', torus(0.17, 0.02, PI * 0.72, 7, 22), { p: [0, 0, -0.05], r: [0, 0, PI * 1.14] });
  r.add('halo', 'energy', torus(0.142, 0.007, PI * 0.6, 5, 20), { p: [0, 0, -0.052], r: [0, 0, PI * 0.2] }); r.add('halo', 'energy', torus(0.142, 0.007, PI * 0.6, 5, 20), { p: [0, 0, -0.052], r: [0, 0, PI * 1.2] });
  for (const a of [0.5, 1.5]) r.add('halo', 'trim', block(0.03, 0.08, 0.04), { p: [Math.cos(a * PI) * 0.17, Math.sin(a * PI) * 0.17, -0.05], r: [0, 0, a * PI + PI / 2] });

  // Helmet: swept shell, wraparound visor, single crest and trailing vanes.
  r.add('head', 'dark', loft([{ y: -0.03, rx: 0.07, rz: 0.075 }, { y: 0.06, rx: 0.1, rz: 0.115, oz: 0.01 }, { y: 0.16, rx: 0.1, rz: 0.12, oz: 0.005 }]));
  r.add('head', 'armor', loft([{ y: 0.115, rx: 0.121, rz: 0.142, oz: -0.004, n: 2.3 }, { y: 0.17, rx: 0.124, rz: 0.152, oz: -0.014, n: 2.3 }, { y: 0.23, rx: 0.098, rz: 0.134, oz: -0.03, n: 2.2 }, { y: 0.272, rx: 0.05, rz: 0.085, oz: -0.05, n: 2 }, { y: 0.285, rx: 0.012, rz: 0.03, oz: -0.06, n: 2 }], 20, 0.7));
  r.add('head', 'armor', loft([{ y: -0.055, rx: 0.04, rz: 0.034, oz: 0.1, n: 3 }, { y: -0.01, rx: 0.075, rz: 0.055, oz: 0.085, n: 3 }, { y: 0.05, rx: 0.1, rz: 0.075, oz: 0.062, n: 3 }], 16, 0.5));
  r.add('head', 'visor', loft([{ y: 0.055, rx: 0.106, rz: 0.13, oz: 0.004, n: 2.4 }, { y: 0.085, rx: 0.114, rz: 0.142, oz: 0.004, n: 2.4 }, { y: 0.115, rx: 0.113, rz: 0.139, oz: 0, n: 2.4 }], 20, 1));
  r.add('head', 'dark', loft([{ y: 0.03, rx: 0.108, rz: 0.085, oz: -0.062, n: 2.6 }, { y: 0.12, rx: 0.12, rz: 0.092, oz: -0.06, n: 2.6 }], 16));
  r.add('head', 'trim', fin([[-0.02, -0.02], [0.1, 0.06], [0.2, 0.105], [0.31, 0.12], [0.2, 0.05], [0.08, -0.02]], 0.022), { p: [0, 0.225, 0.05], r: [0, PI / 2, 0] });
  for (const s of [1, -1]) {
    r.add('head', 'armor', fin([[0, -0.03], [0.1, 0.02], [0.24, 0.05], [0.12, -0.05], [0.02, -0.07]], 0.016), { p: [0.118 * s, 0.13, 0.0], r: [0, PI / 2 + 0.16 * s, 0] });
    r.add('head', 'energy', block(0.008, 0.012, 0.09), { p: [0.129 * s, 0.17, -0.02], r: [0.2, 0, 0] });
  }

  // Limbs
  for (const [k, s] of [['L', 1], ['R', -1]]) {
    r.add(`arm${k}`, 'dark', loft([{ y: 0.03, rx: 0.058, rz: 0.06 }, { y: -0.12, rx: 0.052, rz: 0.055 }, { y: -0.3, rx: 0.042, rz: 0.044 }]));
    r.add(`arm${k}`, 'slate', loft([{ y: -0.1, rx: 0.062, rz: 0.066, ox: 0.006 * s, n: 3.2 }, { y: -0.17, rx: 0.064, rz: 0.068, ox: 0.008 * s, n: 3.2 }, { y: -0.24, rx: 0.05, rz: 0.055, ox: 0.006 * s, n: 3.2 }]));
    r.add(`fore${k}`, 'dark', ball(0.046, 1));
    r.add(`fore${k}`, 'trim', loft([{ y: 0.02, rx: 0.03, rz: 0.02 }, { y: -0.03, rx: 0.034, rz: 0.024 }]), { p: [0, 0.005, -0.045] });
    r.add(`fore${k}`, 'armor', loft([{ y: -0.045, rx: 0.052, rz: 0.054, n: 3 }, { y: -0.1, rx: 0.066, rz: 0.066, n: 3 }, { y: -0.2, rx: 0.056, rz: 0.056, n: 3 }, { y: -0.25, rx: 0.044, rz: 0.046, n: 3 }], 14, 0.42));
    r.add(`fore${k}`, 'energy', block(0.01, 0.11, 0.01), { p: [0.064 * s, -0.14, 0] });
    r.add(`hand${k}`, 'dark', loft([{ y: 0.02, rx: 0.034, rz: 0.036, n: 3 }, { y: -0.04, rx: 0.03, rz: 0.048, n: 3 }, { y: -0.085, rx: 0.026, rz: 0.046, n: 3 }, { y: -0.12, rx: 0.018, rz: 0.034, n: 3, oz: 0.01 }]));
    r.add(`hand${k}`, 'armor', block(0.02, 0.055, 0.066), { p: [0.03 * s, -0.03, 0] });
    r.add(`hand${k}`, 'dark', loft([{ y: 0, rx: 0.013 }, { y: -0.055, rx: 0.011 }]), { p: [0, -0.03, 0.045], r: [-0.5, 0, 0] });

    r.add(`leg${k}`, 'dark', loft([{ y: 0.05, rx: 0.085, rz: 0.095 }, { y: -0.14, rx: 0.08, rz: 0.088 }, { y: -0.44, rx: 0.054, rz: 0.058 }]));
    r.add(`leg${k}`, 'slate', loft([{ y: -0.08, rx: 0.082, rz: 0.066, oz: 0.034, ox: 0.012 * s, n: 3.2 }, { y: -0.2, rx: 0.084, rz: 0.066, oz: 0.034, ox: 0.012 * s, n: 3.2 }, { y: -0.34, rx: 0.06, rz: 0.052, oz: 0.026, ox: 0.006 * s, n: 3.2 }], 16, 0.42));
    r.add(`leg${k}`, 'trim', block(0.03, 0.13, 0.08), { p: [0.093 * s, -0.17, 0.0], r: [0, 0, 0.06 * s] });
    r.add(`shin${k}`, 'armor', loft([{ y: 0.075, rx: 0.036, rz: 0.03, oz: 0.05, n: 3 }, { y: 0.02, rx: 0.056, rz: 0.042, oz: 0.05, n: 3 }, { y: -0.05, rx: 0.044, rz: 0.034, oz: 0.042, n: 3 }], 12, 0.5));
    r.add(`shin${k}`, 'dark', loft([{ y: 0.03, rx: 0.05, rz: 0.054 }, { y: -0.12, rx: 0.045, rz: 0.048 }, { y: -0.4, rx: 0.034, rz: 0.036 }]));
    r.add(`shin${k}`, 'armor', loft([{ y: -0.07, rx: 0.06, rz: 0.062, oz: 0.012, n: 3 }, { y: -0.16, rx: 0.07, rz: 0.074, oz: 0.004, n: 3 }, { y: -0.31, rx: 0.056, rz: 0.06, oz: 0.004, n: 3 }, { y: -0.375, rx: 0.062, rz: 0.066, oz: 0.004, n: 3 }], 16, 0.42));
    r.add(`shin${k}`, 'energy', block(0.012, 0.15, 0.01), { p: [0, -0.2, 0.077], r: [0.04, 0, 0] });
    r.add(`shin${k}`, 'trim', fin([[0, 0.05], [0.09, 0.1], [0.045, -0.02], [0, -0.08]], 0.02), { p: [0, -0.15, -0.06], r: [0, PI / 2, 0] });
    r.add(`foot${k}`, 'slate', loft([{ y: -0.085, rx: 0.056, rz: 0.13, oz: 0.05, n: 3.6 }, { y: -0.05, rx: 0.06, rz: 0.132, oz: 0.048, n: 3.4 }, { y: 0.0, rx: 0.05, rz: 0.085, oz: 0.015, n: 3 }, { y: 0.045, rx: 0.048, rz: 0.052, oz: 0, n: 3 }], 16, 0.5));
    r.add(`foot${k}`, 'dark', block(0.115, 0.024, 0.265), { p: [0, -0.095, 0.048] });
    r.add(`foot${k}`, 'trim', block(0.09, 0.03, 0.05), { p: [0, -0.045, 0.155], r: [0.3, 0, 0] });
  }
  // Asymmetric shoulders: a layered guard on the left, a light cap on the right.
  for (let i = 0; i < 3; i++) r.add('armL', i === 1 ? 'trim' : 'armor', loft([{ y: 0.075, rx: 0.045, rz: 0.06, ox: -0.02, n: 2.6 }, { y: 0.045, rx: 0.095, rz: 0.115, n: 2.8 }, { y: -0.03, rx: 0.112, rz: 0.128, ox: 0.02, n: 2.8 }, { y: -0.045, rx: 0.1, rz: 0.118, ox: 0.02, n: 2.8 }], 16, 0.5), { p: [0.012 + i * 0.014, 0.05 - i * 0.052, 0], s: 1 - i * 0.1, r: [0, 0, 0.18 + i * 0.13] });
  r.add('armL', 'energy', block(0.012, 0.012, 0.13), { p: [0.13, 0.035, 0], r: [0, 0, 0.2] });
  r.add('armL', 'armor', fin([[-0.07, 0], [-0.03, 0.13], [0.0, 0.16], [0.05, 0.05], [0.07, 0]], 0.02), { p: [0.03, 0.085, -0.01], r: [0, PI / 2, -0.35] });
  r.add('armR', 'armor', loft([{ y: 0.07, rx: 0.04, rz: 0.05, n: 2.6 }, { y: 0.035, rx: 0.082, rz: 0.092, n: 2.8 }, { y: -0.04, rx: 0.086, rz: 0.096, ox: -0.012, n: 2.8 }], 16, 0.5), { p: [-0.012, 0.03, 0], r: [0, 0, -0.18] });
  r.add('armR', 'trim', block(0.03, 0.03, 0.15), { p: [-0.088, -0.02, 0], r: [0, 0, -0.2] });
  // Forearm blade: housing plus the energy edge, which scales out along its own bone.
  r.add('foreR', 'trim', block(0.05, 0.2, 0.075, { taper: 0.8 }), { p: [-0.066, -0.13, 0.01] });
  r.add('foreR', 'dark', block(0.03, 0.09, 0.05), { p: [-0.07, -0.225, 0.02] });
  r.add('blade', 'blade', fin([[-0.045, 0], [0.05, 0], [0.072, -0.35], [0.05, -0.8], [-0.03, -1.22], [-0.02, -0.8], [-0.03, -0.35]], 0.018), { r: [0, -PI / 2, 0] });
  return r;
}

function skitter() {
  const r = new Rig('skitter');
  r.bone('body', 'root', [0, 0.55, 0]).bone('head', 'body', [0, 0.02, 0.36]);
  r.add('body', 'shell', loft([{ y: -0.2, rx: 0.16, rz: 0.24 }, { y: -0.02, rx: 0.36, rz: 0.46, n: 2.2 }, { y: 0.16, rx: 0.3, rz: 0.42, oz: -0.05, n: 2.2 }, { y: 0.3, rx: 0.1, rz: 0.2, oz: -0.12 }], 16, 0.5));
  for (let i = 0; i < 4; i++) r.add('body', i % 2 ? 'shell' : 'metal', block(0.5 - i * 0.07, 0.05, 0.16, { bevel: 0.3 }), { p: [0, 0.24 - i * 0.03, 0.14 - i * 0.18], r: [-0.4 - i * 0.14, 0, 0] });
  for (let i = 0; i < 3; i++) r.add('body', 'glow', block(0.4 - i * 0.05, 0.02, 0.03), { p: [0, 0.225 - i * 0.03, 0.04 - i * 0.18], r: [-0.4, 0, 0] });
  r.add('head', 'metal', loft([{ y: -0.12, rx: 0.08, rz: 0.1 }, { y: 0, rx: 0.17, rz: 0.17 }, { y: 0.11, rx: 0.11, rz: 0.12, oz: -0.03 }], 12, 0.5));
  r.add('head', 'glow', ball(0.075, 1), { p: [0, 0.01, 0.13] });
  for (const s of [1, -1]) r.add('head', 'shell', fin([[0, 0], [0.24, 0.05], [0.4, -0.08], [0.2, -0.05], [0, -0.09]], 0.04), { p: [0.1 * s, -0.04, 0.06], r: [0, -PI / 2 + 0.4 * s, 0] });
  for (const [i, z] of [0.26, 0, -0.26].entries()) for (const [k, s] of [['L', 1], ['R', -1]]) {
    const n = `${k}${i}`;
    r.bone(`up${n}`, 'body', [0.28 * s, 0.02, z]).bone(`lo${n}`, `up${n}`, [0.42 * s, 0.22, z * 0.5]);
    r.add(`up${n}`, 'metal', tube([[0, 0, 0], [0.2 * s, 0.16, z * 0.2], [0.42 * s, 0.22, z * 0.5]], 0.05, 5, 6)); r.add(`up${n}`, 'shell', block(0.24, 0.06, 0.12), { p: [0.24 * s, 0.2, z * 0.25], r: [0, 0, 0.42 * s] });
    r.add(`lo${n}`, 'metal', loft([{ y: 0.03, rx: 0.05 }, { y: -0.36, rx: 0.035 }, { y: -0.78, rx: 0.006 }], 8), { r: [0, 0, 0.2 * s] }); r.add(`lo${n}`, 'glow', ball(0.04, 1));
  }
  return r;
}

function sentry() {
  const r = new Rig('sentry');
  r.bone('body', 'root', [0, 0.7, 0]).bone('eye', 'body', [0, 0, 0]).bone('ring', 'body', [0, 0, 0]);
  r.add('body', 'shell', loft([{ y: -0.42, rx: 0.02 }, { y: -0.2, rx: 0.2 }, { y: 0.02, rx: 0.33 }, { y: 0.2, rx: 0.24 }, { y: 0.34, rx: 0.05 }], 10, 0.35));
  r.add('body', 'metal', loft([{ y: 0.3, rx: 0.05 }, { y: 0.62, rx: 0.008 }], 6)); r.add('body', 'metal', loft([{ y: -0.4, rx: 0.045 }, { y: -0.85, rx: 0.005 }], 6));
  r.add('eye', 'metal', torus(0.2, 0.04), { p: [0, 0, 0.27] }); r.add('eye', 'glow', ball(0.16, 2), { p: [0, 0, 0.25], s: [1, 1, 0.6] });
  for (let i = 0; i < 3; i++) { r.bone(`petal${i}`, 'ring', [0, 0, 0]); const a = (i / 3) * PI * 2 + PI / 2; r.add(`petal${i}`, 'shell', torus(0.56, 0.05, PI * 0.5, 6, 14), { r: [0, 0, a - PI * 0.25] }); r.add(`petal${i}`, 'metal', fin([[-0.12, 0], [0, 0.42], [0.12, 0]], 0.05), { p: [Math.cos(a) * 0.56, Math.sin(a) * 0.56, 0], r: [0, 0, a - PI / 2] }); r.add(`petal${i}`, 'glow', torus(0.5, 0.012, PI * 0.44, 5, 12), { r: [0, 0, a - PI * 0.22] }); }
  return r;
}

function bulwark() {
  const r = new Rig('bulwark');
  r.bone('hips', 'root', [0, 1.0, 0]).bone('torso', 'hips', [0, 0.25, 0]).bone('head', 'torso', [0, 0.95, 0.38]);
  r.add('hips', 'metal', loft([{ y: -0.25, rx: 0.3, rz: 0.28 }, { y: 0.2, rx: 0.42, rz: 0.36 }], 12));
  r.add('torso', 'shell', loft([{ y: 0, rx: 0.42, rz: 0.38, n: 3.4 }, { y: 0.45, rx: 0.78, rz: 0.56, n: 3.6 }, { y: 0.95, rx: 0.84, rz: 0.58, n: 3.6 }, { y: 1.25, rx: 0.52, rz: 0.4, oz: -0.08, n: 3 }], 18, 0.4));
  r.add('torso', 'metal', loft([{ y: 0.3, rx: 0.42, rz: 0.2, oz: -0.55, n: 4 }, { y: 1.05, rx: 0.42, rz: 0.22, oz: -0.55, n: 4 }], 14, 0.4));
  for (let i = 0; i < 4; i++) r.add('torso', 'glow', block(0.56, 0.075, 0.05), { p: [0, 0.42 + i * 0.16, -0.76] });
  for (const s of [1, -1]) r.add('torso', 'metal', loft([{ y: 0, rx: 0.11 }, { y: 0.55, rx: 0.09 }, { y: 0.6, rx: 0.12 }], 10), { p: [0.3 * s, 1.1, -0.52], r: [-0.25, 0, -0.12 * s] });
  r.add('head', 'metal', loft([{ y: -0.14, rx: 0.16, rz: 0.18, n: 4 }, { y: 0.1, rx: 0.2, rz: 0.22, n: 4 }, { y: 0.2, rx: 0.12, rz: 0.14, n: 4 }], 12, 0.4)); r.add('head', 'glow', block(0.28, 0.045, 0.05), { p: [0, 0.02, 0.21] });
  for (const [k, s] of [['L', 1], ['R', -1]]) {
    r.bone(`arm${k}`, 'torso', [0.86 * s, 0.85, 0.05]).bone(`fore${k}`, `arm${k}`, [0.06 * s, -0.55, 0.05]).bone(`leg${k}`, 'hips', [0.32 * s, -0.1, 0]).bone(`shin${k}`, `leg${k}`, [0.04 * s, -0.44, 0.04]);
    r.add(`arm${k}`, 'shell', loft([{ y: 0.28, rx: 0.18, rz: 0.24 }, { y: 0.1, rx: 0.34, rz: 0.38, n: 3 }, { y: -0.18, rx: 0.3, rz: 0.34, n: 3 }], 14, 0.4)); r.add(`arm${k}`, 'metal', loft([{ y: 0, rx: 0.15 }, { y: -0.55, rx: 0.13 }], 10));
    r.add(`fore${k}`, 'shell', loft([{ y: 0.08, rx: 0.17, n: 3 }, { y: -0.3, rx: 0.26, n: 3.4 }, { y: -0.62, rx: 0.24, n: 3.4 }], 14, 0.4)); r.add(`fore${k}`, 'glow', torus(0.22, 0.02), { p: [0, -0.1, 0], r: [PI / 2, 0, 0] });
    r.add(`leg${k}`, 'metal', loft([{ y: 0.05, rx: 0.2 }, { y: -0.45, rx: 0.16 }], 10)); r.add(`shin${k}`, 'shell', loft([{ y: 0.12, rx: 0.17, n: 3 }, { y: -0.25, rx: 0.24, rz: 0.28, n: 3.4 }, { y: -0.46, rx: 0.28, rz: 0.36, oz: 0.05, n: 3.6 }], 14, 0.4));
  }
  r.bone('shield', 'foreL', [-0.5, -0.35, 0.55]);
  r.add('shield', 'shell', loft([{ y: -0.95, rx: 0.4, rz: 0.07, n: 5 }, { y: -0.5, rx: 0.78, rz: 0.1, n: 5 }, { y: 0.6, rx: 0.84, rz: 0.1, n: 5 }, { y: 0.95, rx: 0.55, rz: 0.07, n: 5 }], 20, 0.4));
  r.add('shield', 'metal', loft([{ y: -0.7, rx: 0.12, rz: 0.06, oz: 0.1, n: 4 }, { y: 0.7, rx: 0.2, rz: 0.06, oz: 0.1, n: 4 }], 10, 0.4)); r.add('shield', 'metal', torus(0.42, 0.04), { p: [0, 0.08, 0.11] }); r.add('shield', 'glow', torus(0.32, 0.018), { p: [0, 0.08, 0.13] });
  return r;
}

function revenant() {
  const r = new Rig('revenant');
  r.bone('hips', 'root', [0, 1.0, 0]).bone('chest', 'hips', [0, 0.35, 0]).bone('head', 'chest', [0, 0.52, 0.04]);
  r.add('hips', 'cloth', loft([{ y: 0.25, rx: 0.16, rz: 0.12 }, { y: 0, rx: 0.22, rz: 0.18 }, { y: -0.45, rx: 0.3, rz: 0.28, tw: 0.1 }, { y: -0.85, rx: 0.2, rz: 0.24, oz: -0.12, tw: 0.2 }, { y: -0.98, rx: 0.03, oz: -0.24 }], 12, 0.35));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2 + 0.3; r.add('hips', i % 2 ? 'shell' : 'cloth', fin([[-0.1, 0], [0.1, 0], [0.07, -0.5], [0, -0.85], [-0.06, -0.45]], 0.02), { p: [Math.sin(a) * 0.2, 0.04, Math.cos(a) * 0.17], r: [-0.18, a, 0] }); }
  r.add('chest', 'shell', loft([{ y: -0.12, rx: 0.15, rz: 0.12, n: 3 }, { y: 0.16, rx: 0.27, rz: 0.17, n: 3 }, { y: 0.38, rx: 0.2, rz: 0.13, n: 3 }], 16, 0.4)); r.add('chest', 'glow', fin([[0, 0.12], [0.03, 0], [0, -0.16], [-0.03, 0]], 0.03), { p: [0, 0.14, 0.17] });
  r.add('head', 'metal', loft([{ y: -0.1, rx: 0.05, rz: 0.07 }, { y: 0.08, rx: 0.105, rz: 0.12 }, { y: 0.25, rx: 0.07, rz: 0.09, oz: -0.03 }, { y: 0.42, rx: 0.01, oz: -0.1 }], 12, 0.4)); r.add('head', 'glow', fin([[0, 0.13], [0.014, 0], [0, -0.1], [-0.014, 0]], 0.02), { p: [0, 0.08, 0.12] });
  for (const s of [1, -1]) r.add('head', 'shell', fin([[0, 0], [0.09, 0.2], [0.05, 0.42], [0.0, 0.18]], 0.02), { p: [0.07 * s, 0.12, -0.02], s: [s, 1, 1] });
  for (const [k, s] of [['L', 1], ['R', -1]]) {
    r.bone(`arm${k}`, 'chest', [0.31 * s, 0.28, 0]).bone(`fore${k}`, `arm${k}`, [0, -0.36, 0]);
    r.add(`arm${k}`, 'shell', fin([[-0.12, -0.04], [0, 0.22], [0.14, -0.04], [0, -0.12]], 0.09), { r: [0, PI / 2, 0.3 * s] }); r.add(`arm${k}`, 'cloth', loft([{ y: 0.04, rx: 0.075 }, { y: -0.36, rx: 0.045 }], 8)); r.add(`fore${k}`, 'metal', loft([{ y: 0.04, rx: 0.05 }, { y: -0.2, rx: 0.06 }, { y: -0.42, rx: 0.03 }], 8, 0.4));
  }
  r.add('foreR', 'glow', fin([[-0.05, 0], [0.09, 0], [0.13, -0.7], [-0.04, -1.45], [0.0, -0.7]], 0.02), { p: [0, -0.35, 0], r: [0, -PI / 2, 0] });
  r.add('foreL', 'metal', fin([[-0.04, 0], [0.04, 0], [0, -0.3]], 0.03), { p: [0, -0.36, 0] });
  return r;
}

function orrum() {
  const r = new Rig('orrum');
  r.bone('base', 'root', [0, 0, 0]).bone('torso', 'base', [0, 2.6, 0]).bone('head', 'torso', [0, 4.1, 0.9]).bone('core', 'torso', [0, 2.0, 1.6]);
  // Roots gripping the ring
  for (let i = 0; i < 11; i++) { const a = (i / 11) * PI * 2 + 0.2, l = 4.6 + (i % 3) * 0.8; r.add('base', i % 2 ? 'bark' : 'shell', tube([[Math.sin(a) * 1.2, 2.6, Math.cos(a) * 1.2], [Math.sin(a + 0.1) * 2.9, 1.7, Math.cos(a + 0.1) * 2.9], [Math.sin(a + 0.25) * 3.9, 0.35, Math.cos(a + 0.25) * 3.9], [Math.sin(a + 0.3) * l, -0.35, Math.cos(a + 0.3) * l]], 0.42 - (i % 3) * 0.08, 12, 7)); }
  r.add('base', 'bark', loft([{ y: 0, rx: 2.6 }, { y: 1.4, rx: 1.9 }, { y: 2.8, rx: 1.7 }], 16, 0.4));
  r.add('torso', 'shell', loft([{ y: -0.2, rx: 1.7, rz: 1.5, n: 2.6 }, { y: 1.2, rx: 2.5, rz: 1.9, n: 3 }, { y: 2.8, rx: 3.1, rz: 2.1, n: 3.2 }, { y: 3.8, rx: 2.6, rz: 1.7, oz: -0.2, n: 3 }, { y: 4.3, rx: 1.3, rz: 1.0, oz: -0.4 }], 22, 0.34));
  for (let i = 0; i < 7; i++) { const a = -1.5 + i * 0.5; r.add('torso', 'moss', block(1.25, 1.0, 0.6, { taper: 0.6, bevel: 0.3 }), { p: [Math.sin(a + PI) * 2.5, 3.1 + (i % 2) * 0.55, Math.cos(a + PI) * 1.75], r: [0.4, a + PI, 0.2] }); }
  r.add('torso', 'metal', torus(1.25, 0.16, PI * 2, 8, 30), { p: [0, 2.0, 1.85], r: [0.06, 0, 0] });
  r.add('core', 'core', ball(0.85, 3), { p: [0, 0, 0.12] });
  for (const [k, s] of [['L', 1], ['R', -1]]) {
    r.bone(`door${k}`, 'torso', [1.2 * s, 2.0, 1.85]);
    r.add(`door${k}`, 'shell', loft([{ y: -1.15, rx: 0.3, rz: 0.2, ox: -0.75 * s, n: 3 }, { y: -0.4, rx: 0.64, rz: 0.3, ox: -0.6 * s, n: 3 }, { y: 0.4, rx: 0.64, rz: 0.3, ox: -0.6 * s, n: 3 }, { y: 1.15, rx: 0.3, rz: 0.2, ox: -0.75 * s, n: 3 }], 12, 0.4), { p: [0, 0, 0.32] }); r.add(`door${k}`, 'glow', block(0.07, 1.4, 0.08), { p: [-0.62 * s, 0, 0.64] });
    r.bone(`arm${k}`, 'torso', [3.1 * s, 3.1, 0.1]).bone(`fore${k}`, `arm${k}`, [0.7 * s, -2.2, 0.4]).bone(`fist${k}`, `fore${k}`, [0, -2.5, 0.3]);
    r.add(`arm${k}`, 'shell', loft([{ y: 1.1, rx: 0.7, rz: 0.8 }, { y: 0.3, rx: 1.35, rz: 1.35, n: 3 }, { y: -0.9, rx: 1.05, rz: 1.1, ox: 0.25 * s, n: 3 }], 16, 0.36)); r.add(`arm${k}`, 'bark', tube([[0, 0, 0], [0.45 * s, -1.2, 0.1], [0.7 * s, -2.2, 0.4]], 0.55, 8, 9)); r.add(`arm${k}`, 'moss', block(1.6, 0.6, 1.5, { taper: 0.5, bevel: 0.3 }), { p: [0.1 * s, 1.05, 0] });
    r.add(`fore${k}`, 'shell', loft([{ y: 0.5, rx: 0.7, n: 3 }, { y: -0.7, rx: 1.05, n: 3.2 }, { y: -1.9, rx: 1.2, n: 3.2 }, { y: -2.3, rx: 0.9, n: 3 }], 16, 0.36)); r.add(`fore${k}`, 'glow', torus(1.08, 0.07), { p: [0, -0.4, 0], r: [PI / 2, 0, 0] }); r.add(`fore${k}`, 'metal', torus(1.22, 0.13), { p: [0, -1.75, 0], r: [PI / 2, 0, 0] });
    r.add(`fist${k}`, 'shell', block(1.7, 1.3, 1.7, { taper: 1.12 })); for (let i = 0; i < 4; i++) r.add(`fist${k}`, 'bark', block(0.36, 0.8, 0.6), { p: [(-0.62 + i * 0.42), -0.75, 0.4] });
  }
  r.add('head', 'shell', loft([{ y: -0.7, rx: 0.45, rz: 0.4, oz: 0.2 }, { y: 0, rx: 0.85, rz: 0.75, n: 3 }, { y: 0.7, rx: 0.7, rz: 0.7, oz: -0.15, n: 3 }, { y: 1.1, rx: 0.3, rz: 0.35, oz: -0.4 }], 16, 0.36)); r.add('head', 'glow', block(0.95, 0.13, 0.15), { p: [0, 0.05, 0.74] }); r.add('head', 'glow', block(0.12, 0.5, 0.12), { p: [0, -0.25, 0.66], r: [0.3, 0, 0] });
  for (const s of [1, -1]) { r.add('head', 'bark', tube([[0.5 * s, 0.6, -0.1], [1.4 * s, 1.2, -0.4], [1.9 * s, 2.2, -0.2], [1.7 * s, 3.1, 0.2]], 0.2, 12, 6)); r.add('head', 'bark', tube([[1.5 * s, 1.35, -0.4], [2.4 * s, 1.8, -0.2], [2.9 * s, 2.6, 0.3]], 0.13, 8, 5)); r.add('head', 'bark', tube([[1.9 * s, 2.1, -0.2], [1.3 * s, 2.6, -0.5], [1.1 * s, 3.3, -0.6]], 0.1, 8, 5)); r.add('head', 'glow', ball(0.16, 1), { p: [1.7 * s, 3.1, 0.2] }); r.add('head', 'glow', ball(0.13, 1), { p: [2.9 * s, 2.6, 0.3] }); }
  return r;
}

function karrion() {
  const r = new Rig('karrion');
  r.bone('body', 'root', [0, 2.2, 0]).bone('drum', 'root', [0, 1.35, 2.0]).bone('wheelL', 'root', [2.0, 1.1, -1.6]).bone('wheelR', 'root', [-2.0, 1.1, -1.6]).bone('head', 'body', [0, 0.35, 2.4]).bone('core', 'body', [0, 1.15, -0.5]);
  const cyl = (rad, w, n = 24) => loft([{ y: -w / 2, rx: rad * 0.93, n: 2 }, { y: -w / 2 + 0.08, rx: rad, n: 2 }, { y: w / 2 - 0.08, rx: rad, n: 2 }, { y: w / 2, rx: rad * 0.93, n: 2 }], n, 0.4);
  r.add('drum', 'metal', cyl(1.25, 2.5), { r: [0, 0, PI / 2] });
  for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2; for (const x of [-0.75, 0, 0.75]) r.add('drum', 'shell', block(0.6, 0.34, 0.4, { taper: 0.6 }), { p: [x, Math.cos(a + x) * 1.3, Math.sin(a + x) * 1.3], r: [a + x, 0, 0] }); }
  for (const [k, s] of [['L', 1], ['R', -1]]) { r.add(`wheel${k}`, 'metal', cyl(1.1, 0.8), { r: [0, 0, PI / 2] }); for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; r.add(`wheel${k}`, 'shell', block(0.86, 0.26, 0.34), { p: [0, Math.cos(a) * 1.13, Math.sin(a) * 1.13], r: [a, 0, 0] }); } r.add(`wheel${k}`, 'glow', torus(0.55, 0.06), { p: [0.42 * s, 0, 0], r: [0, PI / 2, 0] }); r.add('body', 'metal', tube([[1.5 * s, 0, 1.2], [1.8 * s, -0.3, 1.8], [1.45 * s, -0.8, 2.0]], 0.3, 8, 8)); r.add('body', 'metal', tube([[1.2 * s, 0, -1.0], [2.0 * s, -0.2, -1.3], [2.0 * s, -1.0, -1.6]], 0.28, 8, 8)); }
  r.add('body', 'shell', loft([{ y: -1.0, rx: 1.2, rz: 1.9, n: 3.4 }, { y: -0.2, rx: 1.75, rz: 2.5, n: 3.4 }, { y: 0.6, rx: 1.6, rz: 2.3, oz: -0.1, n: 3.2 }, { y: 0.95, rx: 1.15, rz: 1.8, oz: -0.2, n: 3 }], 22, 0.34));
  for (let i = 0; i < 4; i++) for (const s of [1, -1]) r.add('body', 'glow', block(0.05, 0.42, 0.16), { p: [1.76 * s, 0.05, 0.9 - i * 0.5], r: [0, 0, -0.1 * s] });
  for (const [x, z, h] of [[0.75, -1.7, 1.9], [-0.75, -1.7, 1.9], [0, -2.1, 2.4]]) { r.add('body', 'metal', loft([{ y: 0, rx: 0.32 }, { y: h - 0.3, rx: 0.24 }, { y: h - 0.2, rx: 0.33 }, { y: h, rx: 0.33 }], 12, 0.4), { p: [x, 0.6, z], r: [-0.3, 0, 0] }); r.add('body', 'glow', ball(0.2, 1), { p: [x, 0.6 + h * 0.95, z - h * 0.29], s: [1, 0.4, 1] }); }
  r.add('head', 'shell', loft([{ y: -0.8, rx: 0.7, rz: 0.6, n: 3.4 }, { y: 0, rx: 1.15, rz: 0.9, n: 3.4 }, { y: 0.6, rx: 0.8, rz: 0.7, oz: -0.2, n: 3.2 }], 18, 0.34));
  for (let i = 0; i < 5; i++) r.add('head', 'glow', block(0.13, 0.5, 0.12), { p: [-0.5 + i * 0.25, -0.35, 0.82 - Math.abs(i - 2) * 0.05] }); for (const s of [1, -1]) { r.add('head', 'glow', block(0.34, 0.1, 0.1), { p: [0.5 * s, 0.2, 0.85], r: [0, 0, 0.35 * s] }); r.add('head', 'metal', loft([{ y: 0, rx: 0.38 }, { y: 0.9, rx: 0.26, ox: 0.25 * s, oz: 0.5 }, { y: 1.7, rx: 0.05, ox: 0.1 * s, oz: 1.5 }], 10, 0.5), { p: [0.95 * s, 0.1, 0.1], r: [0.5, 0, -0.75 * s] }); }
  r.add('core', 'core', ball(0.75, 3));
  for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2 + PI / 4; r.bone(`plate${i}`, 'body', [Math.sin(a) * 1.1, 0.95, -0.5 + Math.cos(a) * 1.1]); r.add(`plate${i}`, 'shell', loft([{ y: -0.12, rx: 0.8, rz: 0.75, n: 3 }, { y: 0.35, rx: 0.6, rz: 0.55, n: 3 }, { y: 0.5, rx: 0.3, n: 3 }], 12, 0.36), { p: [-Math.sin(a) * 0.45, 0.35, -Math.cos(a) * 0.45], r: [Math.cos(a) * 0.35, a, -Math.sin(a) * 0.35] }); }
  return r;
}

function vael() {
  const r = new Rig('vael');
  r.bone('hips', 'root', [0, 1.35, 0]).bone('chest', 'hips', [0, 0.55, 0]).bone('head', 'chest', [0, 0.72, 0.03]).bone('crown', 'head', [0, 0.28, -0.12]);
  r.add('hips', 'cloth', loft([{ y: 0.4, rx: 0.2, rz: 0.15 }, { y: 0.05, rx: 0.27, rz: 0.22 }, { y: -0.6, rx: 0.46, rz: 0.44, oz: -0.08, tw: 0.1 }, { y: -1.2, rx: 0.62, rz: 0.72, oz: -0.28, tw: 0.2 }], 16, 0.3));
  for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2 + 0.2; r.bone(`robe${i}`, 'hips', [Math.sin(a) * 0.25, 0.05, Math.cos(a) * 0.2]); r.add(`robe${i}`, i % 2 ? 'marble' : 'cloth', fin([[-0.12, 0.05], [0.12, 0.05], [0.22, -0.8], [0.06, -1.42], [-0.05, -1.1], [-0.18, -0.75]], 0.03), { r: [-0.3, a, 0] }); if (i % 2) r.add(`robe${i}`, 'gold', fin([[-0.02, 0], [0.02, 0], [0.02, -0.95], [0, -1.15], [-0.02, -0.95]], 0.05), { r: [-0.3, a, 0] }); }
  r.add('chest', 'marble', loft([{ y: -0.2, rx: 0.19, rz: 0.15, n: 3 }, { y: 0.2, rx: 0.36, rz: 0.22, n: 3 }, { y: 0.5, rx: 0.3, rz: 0.17, n: 3 }, { y: 0.6, rx: 0.1 }], 18, 0.38)); r.add('chest', 'gold', torus(0.13, 0.025), { p: [0, 0.22, 0.23] }); r.add('chest', 'core', ball(0.12, 2), { p: [0, 0.22, 0.21] });
  r.add('head', 'marble', loft([{ y: -0.12, rx: 0.06, rz: 0.08 }, { y: 0.06, rx: 0.125, rz: 0.14 }, { y: 0.24, rx: 0.12, rz: 0.14, oz: -0.02 }, { y: 0.34, rx: 0.05, oz: -0.03 }], 16, 0.5)); r.add('head', 'gold', fin([[0, 0.24], [0.022, 0.1], [0, -0.13], [-0.022, 0.1]], 0.03), { p: [0, 0.08, 0.145] }); for (const s of [1, -1]) r.add('head', 'glow', block(0.06, 0.012, 0.02), { p: [0.05 * s, 0.11, 0.135], r: [0, 0.3 * s, 0.12 * s] });
  r.add('crown', 'gold', torus(0.44, 0.022, PI * 2, 6, 40)); for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; r.add('crown', 'gold', fin([[-0.02, 0], [0, 0.17], [0.02, 0]], 0.02), { p: [Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0], r: [0, 0, a - PI / 2] }); }
  for (let i = 0; i < 3; i++) { const a = PI / 2 + (i - 1) * 0.95; r.bone(`shard${i}`, 'crown', [Math.cos(a) * 0.7, Math.sin(a) * 0.7, 0]); r.add(`shard${i}`, 'glow', fin([[-0.1, 0], [0, 0.5], [0.1, 0], [0, -0.2]], 0.07), { r: [0, 0, a - PI / 2] }); }
  for (const [k, s] of [['L', 1], ['R', -1]]) {
    r.bone(`arm${k}`, 'chest', [0.42 * s, 0.42, 0]).bone(`fore${k}`, `arm${k}`, [0, -0.5, 0]);
    for (let i = 0; i < 3; i++) r.add(`arm${k}`, i === 1 ? 'gold' : 'marble', fin([[-0.17, 0], [-0.05, 0.3], [0.1, 0.42], [0.18, 0], [0, -0.14]], 0.05), { p: [0.05 * s + i * 0.06 * s, 0.02 - i * 0.09, 0], r: [0, PI / 2, -0.55 * s - i * 0.28 * s], s: 1 - i * 0.16 });
    r.add(`arm${k}`, 'cloth', loft([{ y: 0.05, rx: 0.1 }, { y: -0.5, rx: 0.065 }], 10)); r.add(`fore${k}`, 'marble', loft([{ y: 0.06, rx: 0.07, n: 3 }, { y: -0.18, rx: 0.095, n: 3 }, { y: -0.46, rx: 0.05, n: 3 }], 12, 0.4)); r.add(`fore${k}`, 'gold', torus(0.082, 0.015), { p: [0, -0.3, 0], r: [PI / 2, 0, 0] }); r.add(`fore${k}`, 'marble', loft([{ y: -0.45, rx: 0.04, rz: 0.06 }, { y: -0.62, rx: 0.02, rz: 0.04 }], 8));
  }
  r.bone('sword', 'foreR', [0, -0.55, 0.02]); r.add('sword', 'gold', block(0.07, 0.09, 0.4)); r.add('sword', 'glow', fin([[-0.05, 0], [0.09, 0], [0.12, -1.0], [0, -2.1], [-0.02, -1.0]], 0.03), { r: [0, -PI / 2, 0] });
  return r;
}

function lobber() {
  const r = new Rig('lobber');
  r.bone('body', 'root', [0, 0.62, 0]).bone('lid', 'body', [0, 0.42, -0.3]).bone('maw', 'body', [0, 0.36, 0]);
  r.add('body', 'shell', loft([{ y: -0.36, rx: 0.28 }, { y: -0.12, rx: 0.6 }, { y: 0.16, rx: 0.68 }, { y: 0.36, rx: 0.5 }, { y: 0.44, rx: 0.52 }], 16, 0.4));
  r.add('body', 'metal', torus(0.67, 0.05), { p: [0, 0.1, 0], r: [PI / 2, 0, 0] }); r.add('body', 'metal', torus(0.52, 0.06), { p: [0, 0.42, 0], r: [PI / 2, 0, 0] });
  for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2 + 0.31; r.add('body', 'glow', block(0.07, 0.2, 0.05), { p: [Math.sin(a) * 0.6, -0.08, Math.cos(a) * 0.6], r: [0.3, a, 0] }); }
  r.add('maw', 'glow', ball(0.36, 2), { s: [1, 0.5, 1] });
  r.add('lid', 'shell', loft([{ y: 0, rx: 0.54, oz: 0.3 }, { y: 0.14, rx: 0.42, oz: 0.3 }, { y: 0.26, rx: 0.12, oz: 0.3 }], 16, 0.4)); r.add('lid', 'metal', loft([{ y: 0.24, rx: 0.07, oz: 0.3 }, { y: 0.46, rx: 0.02, oz: 0.3 }], 8));
  for (let i = 0; i < 3; i++) { const a = (i / 3) * PI * 2 + PI; r.bone(`leg${i}`, 'body', [Math.sin(a) * 0.42, -0.2, Math.cos(a) * 0.42]); r.add(`leg${i}`, 'metal', tube([[0, 0, 0], [Math.sin(a) * 0.3, 0.12, Math.cos(a) * 0.3], [Math.sin(a) * 0.42, -0.4, Math.cos(a) * 0.42]], 0.075, 8, 6)); r.add(`leg${i}`, 'shell', block(0.24, 0.1, 0.24), { p: [Math.sin(a) * 0.43, -0.38, Math.cos(a) * 0.43] }); }
  return r;
}

function neris() {
  const r = new Rig('neris');
  r.bone('body', 'root', [0, 1.5, 0]).bone('core', 'body', [0, 0.1, 0]).bone('mask', 'body', [0, 0.75, 1.32]).bone('halo', 'body', [0, 1.9, 0]);
  // A great glass bell with a bronze frame; the light hangs inside it.
  r.add('body', 'shell', loft([{ y: 0.35, rx: 1.95 }, { y: 0.6, rx: 1.8 }, { y: 1.15, rx: 1.5 }, { y: 1.65, rx: 0.95 }, { y: 1.95, rx: 0.3 }], 24, 0.5));
  r.add('body', 'metal', torus(1.95, 0.12, PI * 2, 8, 40), { p: [0, 0.34, 0], r: [PI / 2, 0, 0] }); r.add('body', 'metal', torus(1.35, 0.06, PI * 2, 6, 36), { p: [0, 1.35, 0], r: [PI / 2, 0, 0] });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; r.add('body', 'metal', tube([[Math.sin(a) * 1.95, 0.36, Math.cos(a) * 1.95], [Math.sin(a) * 1.62, 1.1, Math.cos(a) * 1.62], [Math.sin(a) * 0.95, 1.72, Math.cos(a) * 0.95], [0, 2.02, 0]], 0.055, 12, 5)); r.add('body', 'glow', ball(0.1, 1), { p: [Math.sin(a) * 1.98, 0.34, Math.cos(a) * 1.98] }); }
  r.add('body', 'metal', loft([{ y: 1.95, rx: 0.34 }, { y: 2.15, rx: 0.2 }, { y: 2.6, rx: 0.06 }], 12, 0.4));
  r.add('core', 'core', ball(0.72, 3)); r.add('core', 'metal', torus(0.95, 0.045)); r.add('core', 'metal', torus(0.95, 0.045), { r: [0, PI / 2, 0] });
  r.add('mask', 'marble', loft([{ y: -0.5, rx: 0.14, rz: 0.1 }, { y: -0.1, rx: 0.36, rz: 0.17 }, { y: 0.3, rx: 0.4, rz: 0.18 }, { y: 0.62, rx: 0.18, rz: 0.1 }], 18, 0.5)); for (const s of [1, -1]) r.add('mask', 'glow', block(0.17, 0.035, 0.05), { p: [0.16 * s, 0.13, 0.17], r: [0, 0.25 * s, -0.2 * s] }); r.add('mask', 'metal', fin([[0, 0.8], [0.05, 0.3], [0, -0.45], [-0.05, 0.3]], 0.04), { p: [0, 0, 0.19] });
  r.add('halo', 'metal', torus(1.5, 0.035, PI * 1.6, 6, 48), { r: [PI / 2, 0, 0] }); for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 1.6; r.add('halo', 'glow', fin([[-0.05, 0], [0, 0.34], [0.05, 0], [0, -0.12]], 0.05), { p: [Math.cos(a) * 1.5, 0, Math.sin(a) * 1.5] }); }
  for (let i = 0; i < 10; i++) { const a = (i / 10) * PI * 2 + 0.15, R = i % 2 ? 1.6 : 1.05, L = i % 2 ? 1.0 : 1.4; r.bone(`ten${i}`, 'body', [Math.sin(a) * R, 0.35, Math.cos(a) * R]).bone(`tip${i}`, `ten${i}`, [0, -L, 0]); r.add(`ten${i}`, i % 2 ? 'cloth' : 'metal', loft([{ y: 0, rx: 0.1 }, { y: -L * 0.5, rx: 0.07 }, { y: -L, rx: 0.055 }], 8)); r.add(`tip${i}`, 'cloth', loft([{ y: 0, rx: 0.055 }, { y: -0.7, rx: 0.015 }], 8)); r.add(`tip${i}`, 'glow', ball(0.07, 1)); }
  return r;
}

function iskarn() {
  const r = new Rig('iskarn');
  r.bone('hips', 'root', [0, 1.75, 0]).bone('torso', 'hips', [0, 0.4, 0]).bone('head', 'torso', [0, 2.15, 0.55]).bone('core', 'torso', [0, 1.05, 0.55]);
  r.add('hips', 'dark', loft([{ y: -0.5, rx: 0.55, rz: 0.5, n: 3 }, { y: 0.35, rx: 0.85, rz: 0.65, n: 3 }], 14, 0.4));
  r.add('torso', 'dark', loft([{ y: 0, rx: 0.75, rz: 0.6, n: 3 }, { y: 0.9, rx: 1.25, rz: 0.85, n: 3 }, { y: 1.8, rx: 1.45, rz: 0.85, n: 3 }, { y: 2.2, rx: 0.8, rz: 0.55, n: 3 }], 18, 0.36));
  for (const [x, y, z, h, a] of [[-0.9, 1.7, -0.6, 1.9, 0.5], [0.9, 1.7, -0.6, 1.7, -0.5], [-0.4, 2.0, -0.7, 2.3, 0.2], [0.4, 2.0, -0.7, 2.1, -0.2], [0, 1.6, -0.85, 1.6, 0]]) r.add('torso', 'ice', loft([{ y: 0, rx: 0.3, n: 2 }, { y: h * 0.7, rx: 0.2, n: 2 }, { y: h, rx: 0.01, n: 2 }], 6, 0.2), { p: [x, y, z], r: [-0.55, 0, a] });
  r.add('core', 'core', ball(0.5, 2));
  for (const s of [1, -1]) { r.bone(s > 0 ? 'plateL' : 'plateR', 'torso', [0.72 * s, 1.05, 0.72]); r.add(s > 0 ? 'plateL' : 'plateR', 'ice', loft([{ y: -0.75, rx: 0.3, rz: 0.16, ox: -0.3 * s, n: 3 }, { y: 0, rx: 0.52, rz: 0.26, ox: -0.3 * s, n: 3 }, { y: 0.75, rx: 0.34, rz: 0.16, ox: -0.3 * s, n: 3 }], 8, 0.25), { p: [0, 0, 0.22] }); }
  r.add('head', 'dark', loft([{ y: -0.4, rx: 0.3, rz: 0.3 }, { y: 0.1, rx: 0.48, rz: 0.46, n: 3 }, { y: 0.45, rx: 0.34, rz: 0.36, n: 3 }], 12, 0.4)); r.add('head', 'marble', loft([{ y: -0.55, rx: 0.14, rz: 0.1, oz: 0.38 }, { y: -0.1, rx: 0.36, rz: 0.16, oz: 0.36 }, { y: 0.42, rx: 0.34, rz: 0.14, oz: 0.3 }], 14, 0.5)); for (const s of [1, -1]) { r.add('head', 'glow', block(0.18, 0.05, 0.06), { p: [0.16 * s, 0.05, 0.52], r: [0, 0.2 * s, 0.2 * s] }); for (let i = 0; i < 3; i++) r.add('head', 'ice', loft([{ y: 0, rx: 0.13, n: 2 }, { y: 1.1 - i * 0.25, rx: 0.01, n: 2 }], 6, 0.2), { p: [(0.16 + i * 0.16) * s, 0.38 - i * 0.1, 0], r: [-0.2, 0, (-0.22 - i * 0.32) * s] }); }
  for (const [k, s] of [['L', 1], ['R', -1]]) {
    r.bone(`arm${k}`, 'torso', [1.5 * s, 1.7, 0]).bone(`fore${k}`, `arm${k}`, [0.25 * s, -1.05, 0.05]).bone(`leg${k}`, 'hips', [0.55 * s, -0.25, 0]).bone(`shin${k}`, `leg${k}`, [0.05 * s, -0.75, 0.05]);
    r.add(`arm${k}`, 'dark', loft([{ y: 0.35, rx: 0.4 }, { y: -0.2, rx: 0.42 }, { y: -1.05, rx: 0.3 }], 12, 0.4)); r.add(`arm${k}`, 'marble', loft([{ y: 0.6, rx: 0.3, rz: 0.35 }, { y: 0.25, rx: 0.66, rz: 0.7, n: 3 }, { y: -0.25, rx: 0.6, rz: 0.62, n: 3 }], 14, 0.4)); for (let i = 0; i < 3; i++) r.add(`arm${k}`, 'ice', loft([{ y: 0, rx: 0.18, n: 2 }, { y: 0.95 - i * 0.15, rx: 0.01, n: 2 }], 6, 0.2), { p: [(0.05 + i * 0.22) * s, 0.45 - i * 0.12, -0.1], r: [-0.2, 0, (-0.15 - i * 0.4) * s] });
    r.add(`fore${k}`, 'dark', loft([{ y: 0.1, rx: 0.3 }, { y: -0.7, rx: 0.42, n: 3 }], 12, 0.4)); r.add(`fore${k}`, 'ice', loft([{ y: -0.35, rx: 0.46, n: 3 }, { y: -0.8, rx: 0.68, n: 3 }, { y: -1.35, rx: 0.6, n: 3 }, { y: -1.5, rx: 0.35, n: 3 }], 8, 0.25)); r.add(`fore${k}`, 'glow', torus(0.45, 0.05), { p: [0, -0.3, 0], r: [PI / 2, 0, 0] });
    r.add(`leg${k}`, 'dark', loft([{ y: 0.15, rx: 0.42 }, { y: -0.75, rx: 0.32 }], 12, 0.4)); r.add(`shin${k}`, 'marble', loft([{ y: 0.15, rx: 0.34, n: 3 }, { y: -0.4, rx: 0.46, rz: 0.52, n: 3 }, { y: -0.75, rx: 0.52, rz: 0.68, oz: 0.12, n: 3.4 }], 14, 0.4));
  }
  return r;
}

function tharn() {
  const r = new Rig('tharn');
  // Five armoured rings, each riding on the one below, with a four-part jaw on top.
  let up = 'root'; const H = 1.02;
  for (let i = 0; i < 5; i++) {
    const n = `seg${i}`, w = 1.75 - i * 0.16; r.bone(n, up, [0, i ? H : 0, 0]); up = n;
    r.add(n, 'shell', loft([{ y: -0.15, rx: w * 0.86 }, { y: 0.2, rx: w }, { y: 0.75, rx: w * 0.94 }, { y: 1.05, rx: w * 0.72 }], 18, 0.36)); r.add(n, 'glow', torus(w * 0.8, 0.07, PI * 2, 6, 32), { p: [0, 1.02, 0], r: [PI / 2, 0, 0] });
    for (let k = 0; k < 8; k++) { const a = (k / 8) * PI * 2 + i * 0.39; r.add(n, 'metal', fin([[-0.2, 0], [0, 0.75], [0.2, 0], [0, -0.2]], 0.12), { p: [Math.sin(a) * w * 0.98, 0.45, Math.cos(a) * w * 0.98], r: [0.75, a, 0] }); }
  }
  r.bone('throat', 'seg4', [0, H, 0]); r.add('throat', 'cloth', loft([{ y: -0.1, rx: 0.95 }, { y: 0.35, rx: 1.05 }, { y: 0.45, rx: 0.8 }], 18, 0.5)); r.bone('core', 'throat', [0, 0.4, 0]); r.add('core', 'core', ball(0.62, 2));
  for (let k = 0; k < 14; k++) { const a = (k / 14) * PI * 2; r.add('throat', 'marble', loft([{ y: 0, rx: 0.075 }, { y: 0.4, rx: 0.005 }], 6, 0.3), { p: [Math.sin(a) * 0.9, 0.4, Math.cos(a) * 0.9], r: [-Math.cos(a) * 0.7, 0, Math.sin(a) * 0.7] }); }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2 + PI / 4; r.bone(`jaw${i}`, 'throat', [Math.sin(a) * 0.95, 0.25, Math.cos(a) * 0.95]); r.add(`jaw${i}`, 'shell', loft([{ y: -0.1, rx: 0.62, rz: 0.24, n: 3 }, { y: 0.6, rx: 0.55, rz: 0.24, oz: 0.1, n: 3 }, { y: 1.3, rx: 0.3, rz: 0.16, oz: -0.15, n: 3 }, { y: 1.8, rx: 0.04, oz: -0.6, n: 3 }], 12, 0.36), { r: [0, a, 0] }); r.add(`jaw${i}`, 'glow', block(0.07, 0.8, 0.06), { p: [Math.sin(a) * 0.3, 0.6, Math.cos(a) * 0.3], r: [0, a, 0] }); }
  return r;
}

const FOE = (glow, shell, metal, power = 3) => ({ shell: M('shell', shell, 0.45, 0.5), metal: M('metal', metal, 0.9, 0.38), glow: M('glow', 0x120a04, 0, 0.4, glow, power) });
const SETS = [
  [kael, { armor: M('armor', 0xcfc8b8, 0.55, 0.36), slate: M('slate', 0x3d5563, 0.8, 0.36), dark: M('dark', 0x1b2127, 0.55, 0.5), trim: M('trim', 0xb07a3c, 1, 0.3), energy: M('energy', 0x0a2a30, 0, 0.3, 0x35e6ff, 3.2), visor: M('visor', 0x02181d, 0.2, 0.08, 0x1ed4f5, 1.5), blade: M('blade', 0x0b3038, 0, 0.2, 0x5cf0ff, 4.5) }],
  [skitter, FOE(0xff7a2a, 0x4d5a45, 0x5a4a3a)], [sentry, FOE(0xff4f6a, 0x6b6f78, 0x8a6a45)], [bulwark, FOE(0xff6a1e, 0x4c5058, 0x7a6248, 3.5)],
  [revenant, { ...FOE(0xb58bff, 0xc9c4d6, 0x8c7a55), cloth: M('cloth', 0x2a2338, 0.05, 0.85) }],
  [orrum, { ...FOE(0xffb13d, 0x7d8276, 0x9a7440, 3.4), bark: M('bark', 0x4a3b2e, 0.05, 0.85), moss: M('moss', 0x4f7a3f, 0, 0.95), core: M('core', 0x201004, 0, 0.3, 0xffc65c, 4) }],
  [karrion, { ...FOE(0xff5a14, 0x3d4148, 0x6a5a4c, 4), core: M('core', 0x200804, 0, 0.3, 0xffd08a, 5) }],
  [lobber, FOE(0xff9a3a, 0x5a4a42, 0x8a6a45, 3.4)],
  [neris, { ...FOE(0x6ff0e0, 0x5fa3ac, 0xd0a860, 3.4), marble: M('marble', 0xe6ebe6, 0.1, 0.32), cloth: M('cloth', 0x2f7f86, 0.05, 0.6), core: M('core', 0x04201e, 0, 0.3, 0xb8fff2, 5) }],
  [iskarn, { glow: M('glow', 0x06121a, 0, 0.4, 0x7fd8ff, 4), dark: M('dark', 0x34424e, 0.25, 0.6), marble: M('marble', 0xdfe9ee, 0.1, 0.35), ice: M('ice', 0x9fd6ee, 0.1, 0.14, 0x1c5a7a, 0.5), core: M('core', 0x04182a, 0, 0.3, 0xd8f4ff, 5) }],
  [tharn, { ...FOE(0xff8a3a, 0x8a5a3c, 0x4a3a34, 3.4), marble: M('marble', 0xefe2c8, 0.05, 0.4), cloth: M('cloth', 0x5a2018, 0.05, 0.6), core: M('core', 0x200a02, 0, 0.3, 0xffd08a, 5) }],
  [vael, { ...FOE(0xcfa8ff, 0xd8d3e4, 0x9a8050, 4), marble: M('marble', 0xe4deee, 0.12, 0.3), gold: M('gold', 0xd0a04e, 1, 0.24), cloth: M('cloth', 0x2b1f45, 0.05, 0.8), core: M('core', 0x180a30, 0, 0.3, 0xe6ccff, 5) }],
];

fs.mkdirSync('public/models', { recursive: true });
for (const [make, mats] of SETS) {
  const rig = make(), group = rig.build(mats), animations = make === kael ? buildClips(rig) : [];
  const out = await new GLTFExporter().parseAsync(group, { binary: true, animations, onlyVisible: false });
  fs.writeFileSync(`public/models/${rig.name}.glb`, Buffer.from(out));
  console.log(`  → public/models/${rig.name}.glb ${(out.byteLength / 1024).toFixed(0)} KB`);
}
