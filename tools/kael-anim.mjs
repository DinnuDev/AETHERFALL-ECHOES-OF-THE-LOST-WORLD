import * as THREE from 'three';

const DOWN = new THREE.Vector3(0, -1, 0);
const toQ = (v) => {
  if (v.d) return new THREE.Quaternion().setFromUnitVectors(DOWN, new THREE.Vector3(...v.d).normalize());
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(...v));
};
const S = Math.sin, C = Math.cos, up = (v) => Math.max(0, v), PI2 = Math.PI * 2;

/** Stance the keyed clips return to. Arms use direction vectors (d), everything else Euler angles. */
const BASE = {
  hipsY: 0, hips: [0, 0, 0], spine: [0.05, 0, 0], chest: [0.04, 0, 0], neck: [0, 0, 0], head: [-0.06, 0, 0],
  armL: { d: [0.3, -1, 0.02] }, foreL: [-0.45, 0, 0], handL: [0, 0, 0], armR: { d: [-0.3, -1, 0.02] }, foreR: [-0.45, 0, 0], handR: [0, 0, 0],
  legL: [-0.12, 0.12, 0.06], shinL: [0.22, 0, 0], footL: [-0.1, 0, 0], legR: [0.08, -0.16, -0.08], shinR: [0.2, 0, 0], footR: [-0.24, 0, 0],
};

const gait = (o) => (t) => {
  const p = t * PI2, s = S(p), c = C(p);
  return {
    hipsY: -o.sink - o.bob * C(2 * p), hips: [o.lean * 0.35, -0.12 * o.a * s, 0.05 * c], spine: [o.lean * 0.4, 0.1 * o.a * s, 0], chest: [o.lean * 0.3, 0.2 * o.a * s, 0], head: [-o.lean * 0.7, -0.15 * o.a * s, 0],
    legL: [-o.off - o.a * s, 0, 0.02], legR: [-o.off + o.a * s, 0, -0.02],
    shinL: [o.k0 + o.k * Math.pow(up(C(p + 0.25)), 1.2), 0, 0], shinR: [o.k0 + o.k * Math.pow(up(-C(p + 0.25)), 1.2), 0, 0],
    footL: [-0.1 - 0.35 * o.a * s + 0.35 * up(-s), 0, 0], footR: [-0.1 + 0.35 * o.a * s + 0.35 * up(s), 0, 0],
    armL: { d: [0.22 + 0.06 * c, -1, -o.arm * s] }, armR: { d: [-0.22 + 0.06 * c, -1, o.arm * s] },
    foreL: [-o.el - 0.25 * -s, 0, 0], foreR: [-o.el - 0.25 * s, 0, 0], handL: [0, 0, 0], handR: [0, 0, 0], neck: [0, 0, 0],
  };
};

const keys = (list) => (t, dur) => {
  const x = t * dur; let i = 0;
  while (i < list.length - 2 && x > list[i + 1].t) i++;
  const a = list[i], b = list[i + 1]; let k = Math.min(1, Math.max(0, (x - a.t) / (b.t - a.t)));
  k = b.ease === 'in' ? k * k : b.ease === 'out' ? 1 - (1 - k) * (1 - k) : k * k * (3 - 2 * k);
  return { mix: [a, b, k] };
};
const K = (t, pose = {}, ease) => ({ t, pose: { ...BASE, ...pose }, ease });

const air = { legL: [-0.75, 0, 0.05], shinL: [1.0, 0, 0], legR: [0.15, 0, -0.05], shinR: [0.55, 0, 0], footL: [0.35, 0, 0], footR: [0.5, 0, 0] };
const lungeLegs = { hipsY: -0.16, legL: [-0.85, 0, 0.08], shinL: [0.85, 0, 0], footL: [0, 0, 0], legR: [0.6, -0.2, -0.08], shinR: [0.35, 0, 0], footR: [-0.35, 0, 0] };

export const CLIPS = {
  idle: { dur: 3.2, loop: true, pose: (t) => { const b = S(t * PI2), l = S(t * PI2 + 0.8); return { ...BASE, hipsY: -0.02 + 0.008 * b, chest: [0.04 + 0.025 * b, 0.02 * l, 0], head: [-0.06 - 0.02 * b, 0.06 * S(t * PI2 * 1), 0], armL: { d: [0.3 + 0.02 * b, -1, 0.04] }, armR: { d: [-0.3 - 0.02 * b, -1, 0.04] } }; } },
  walk: { dur: 1.0, loop: true, pose: gait({ a: 0.46, k: 0.7, k0: 0.12, bob: 0.018, sink: 0.03, lean: 0.08, arm: 0.42, el: 0.35, off: 0.1 }) },
  run: { dur: 0.6, loop: true, pose: gait({ a: 0.86, k: 1.35, k0: 0.25, bob: 0.045, sink: 0.07, lean: 0.3, arm: 0.95, el: 1.25, off: 0.2 }) },
  sprint: { dur: 0.5, loop: true, pose: (t) => { const g = gait({ a: 1.05, k: 1.55, k0: 0.25, bob: 0.05, sink: 0.1, lean: 0.62, arm: 0.5, el: 0.35, off: 0.3 })(t); const s = S(t * PI2); return { ...g, armL: { d: [0.45, -0.55, -0.95 + 0.12 * s] }, armR: { d: [-0.45, -0.55, -0.95 - 0.12 * s] } }; } },
  jump: { dur: 0.45, pose: keys([K(0, { hipsY: -0.14, legL: [-0.6, 0, 0], shinL: [1.1, 0, 0], legR: [-0.4, 0, 0], shinR: [1.0, 0, 0], armL: { d: [0.5, -0.8, -0.6] }, armR: { d: [-0.5, -0.8, -0.6] } }), K(0.12, { ...air, spine: [-0.08, 0, 0], legR: [0.35, 0, 0], shinR: [0.15, 0, 0], armL: { d: [0.75, 0.35, 0.45] }, armR: { d: [-0.8, -0.2, -0.3] } }, 'out'), K(0.45, { ...air, armL: { d: [0.85, 0.05, 0.3] }, armR: { d: [-0.85, -0.25, -0.1] } })]) },
  doubleJump: { dur: 0.5, pose: (t) => { const e = t < 0.8 ? t / 0.8 : 1, k = S(e * Math.PI), tw = e * e * (3 - 2 * e); return { ...BASE, hips: [tw * PI2, 0, 0], hipsY: 0.12 * k, spine: [0.5 * k, 0, 0], chest: [0.4 * k, 0, 0], legL: [-0.6 - 1.2 * k, 0, 0], shinL: [0.8 + 1.1 * k, 0, 0], legR: [-0.1 - 1.5 * k, 0, 0], shinR: [0.6 + 1.2 * k, 0, 0], armL: { d: [0.7, -0.5 + 0.2 * k, 0.4 + 0.5 * k] }, armR: { d: [-0.7, -0.5 + 0.2 * k, 0.4 + 0.5 * k] }, foreL: [-0.4 - 0.9 * k, 0, 0], foreR: [-0.4 - 0.9 * k, 0, 0] }; } },
  fall: { dur: 0.8, loop: true, pose: (t) => { const w = S(t * PI2) * 0.07; return { ...BASE, ...air, spine: [0.12, 0, 0], legL: [-0.5 + w, 0, 0.1], shinL: [0.7, 0, 0], legR: [0.05 - w, 0, -0.1], shinR: [0.6, 0, 0], armL: { d: [0.95, 0.12 + w, -0.12] }, armR: { d: [-0.95, 0.12 - w, -0.12] }, foreL: [-0.25, 0, 0], foreR: [-0.25, 0, 0] }; } },
  land: { dur: 0.34, pose: keys([K(0, { ...air }), K(0.08, { hipsY: -0.34, spine: [0.4, 0, 0], chest: [0.2, 0, 0], head: [-0.35, 0, 0], legL: [-1.15, 0.15, 0.1], shinL: [1.7, 0, 0], footL: [-0.5, 0, 0], legR: [-0.75, -0.15, -0.1], shinR: [1.6, 0, 0], footR: [-0.6, 0, 0], armL: { d: [0.8, -0.6, 0.2] }, armR: { d: [-0.8, -0.6, -0.4] } }, 'out'), K(0.34)]) },
  dodge: { dur: 0.42, pose: (t) => { const e = 1 - Math.pow(1 - t, 1.6), k = S(Math.min(1, t * 1.02) * Math.PI); return { ...BASE, hips: [e * PI2, 0, 0], hipsY: -0.42 * k, spine: [0.7 * k, 0, 0], chest: [0.5 * k, 0, 0], head: [0.4 * k, 0, 0], legL: [-1.9 * k - 0.1, 0, 0.1], shinL: [2.0 * k + 0.2, 0, 0], legR: [-1.7 * k, 0, -0.1], shinR: [2.1 * k + 0.2, 0, 0], armL: { d: [0.3, -0.6, 0.2 + 0.7 * k] }, armR: { d: [-0.3, -0.6, 0.2 + 0.7 * k] }, foreL: [-0.4 - 1.3 * k, 0, 0], foreR: [-0.4 - 1.3 * k, 0, 0] }; } },
  dash: { dur: 0.3, pose: keys([K(0, { hipsY: -0.1, spine: [0.4, 0, 0] }), K(0.06, { hipsY: -0.14, hips: [0.5, 0, 0], spine: [0.3, 0, 0], chest: [0.15, 0, 0], head: [-0.75, 0, 0], legL: [-1.0, 0, 0], shinL: [1.3, 0, 0], legR: [0.55, 0, 0], shinR: [0.2, 0, 0], footR: [0.6, 0, 0], armL: { d: [0.4, -0.35, -1] }, armR: { d: [-0.4, -0.35, -1] }, foreL: [-0.1, 0, 0], foreR: [-0.1, 0, 0] }, 'out'), K(0.3, { hipsY: -0.1, hips: [0.35, 0, 0], spine: [0.2, 0, 0], head: [-0.5, 0, 0], legL: [-0.7, 0, 0], shinL: [0.9, 0, 0], legR: [0.5, 0, 0], shinR: [0.4, 0, 0], armL: { d: [0.4, -0.6, -0.8] }, armR: { d: [-0.4, -0.6, -0.8] } })]) },
  attack1: { dur: 0.42, pose: keys([K(0, { chest: [0, -0.5, 0], armR: { d: [-0.8, 0.45, -0.35] }, foreR: [-0.7, 0, 0] }), K(0.06, { ...lungeLegs, hips: [0.05, -0.35, 0], chest: [0, -0.75, 0], head: [0, 0.8, 0], armR: { d: [-0.75, 0.6, -0.5] }, foreR: [-0.6, 0, 0], armL: { d: [0.5, -0.5, 0.7] } }), K(0.12, { ...lungeLegs, chest: [0.12, -0.05, 0], armR: { d: [-0.35, 0.05, 1] }, foreR: [-0.05, 0, 0], armL: { d: [0.7, -0.6, 0] } }, 'in'), K(0.19, { ...lungeLegs, hips: [0.1, 0.35, 0], chest: [0.2, 0.7, 0], head: [-0.1, -0.8, 0], armR: { d: [0.75, -0.45, 0.6] }, foreR: [-0.15, 0, 0], armL: { d: [0.8, -0.5, -0.6] } }, 'out'), K(0.42, { chest: [0.06, 0.25, 0], armR: { d: [0.1, -0.9, 0.35] }, foreR: [-0.7, 0, 0] })]) },
  attack2: { dur: 0.42, pose: keys([K(0, { chest: [0.1, 0.6, 0], armR: { d: [0.75, -0.2, 0.6] }, foreR: [-0.5, 0, 0] }), K(0.06, { ...lungeLegs, hips: [0.05, 0.35, 0], chest: [0.05, 0.85, 0], head: [0, -0.9, 0], armR: { d: [0.85, 0.05, 0.5] }, foreR: [-0.9, 0, 0], armL: { d: [0.6, -0.7, -0.5] } }), K(0.12, { ...lungeLegs, chest: [0.1, 0, 0], armR: { d: [-0.1, 0.05, 1] }, foreR: [-0.05, 0, 0] }, 'in'), K(0.19, { ...lungeLegs, hips: [0.05, -0.4, 0], chest: [0, -0.8, 0], head: [0, 0.9, 0], armR: { d: [-1, 0.2, 0.05] }, foreR: [-0.1, 0, 0], armL: { d: [0.5, -0.4, 0.8] } }, 'out'), K(0.42, { chest: [0, -0.25, 0], armR: { d: [-0.7, -0.7, 0] }, foreR: [-0.4, 0, 0] })]) },
  attack3: { dur: 0.6, pose: keys([K(0, { chest: [-0.1, -0.3, 0], armR: { d: [-0.5, 0.6, -0.3] } }), K(0.11, { hipsY: 0.1, legL: [-0.9, 0, 0], shinL: [1.2, 0, 0], legR: [0.3, 0, 0], shinR: [0.8, 0, 0], spine: [-0.2, 0, 0], chest: [-0.3, -0.25, 0], head: [0.2, 0.2, 0], armR: { d: [-0.15, 1, -0.45] }, foreR: [-0.5, 0, 0], armL: { d: [0.15, 0.9, -0.1] }, foreL: [-0.9, 0, 0] }), K(0.19, { ...lungeLegs, hipsY: -0.24, spine: [0.4, 0, 0], chest: [0.3, 0.1, 0], armR: { d: [0.02, 0.1, 1] }, foreR: [-0.05, 0, 0], armL: { d: [0.4, 0, 0.9] } }, 'in'), K(0.26, { ...lungeLegs, hipsY: -0.32, legL: [-1.15, 0, 0.1], shinL: [1.2, 0, 0], spine: [0.5, 0, 0], chest: [0.4, 0.2, 0], head: [-0.6, 0, 0], armR: { d: [0.1, -0.72, 0.65] }, foreR: [-0.05, 0, 0], armL: { d: [0.8, -0.3, -0.5] } }, 'out'), K(0.38, { ...lungeLegs, hipsY: -0.3, legL: [-1.1, 0, 0.1], shinL: [1.15, 0, 0], spine: [0.45, 0, 0], chest: [0.35, 0.2, 0], head: [-0.6, 0, 0], armR: { d: [0.12, -0.75, 0.6] }, foreR: [-0.1, 0, 0], armL: { d: [0.8, -0.4, -0.4] } }), K(0.6)]) },
  shoot: { dur: 0.3, pose: keys([K(0, { chest: [0, 0.4, 0], armR: { d: [-0.3, 0, 1] }, foreR: [-0.5, 0, 0] }), K(0.05, { chest: [-0.05, 0.55, 0], head: [0, -0.5, 0], armR: { d: [-0.55, 0.12, 1] }, foreR: [-0.02, 0, 0], armL: { d: [0.5, -0.7, -0.4] } }, 'out'), K(0.1, { chest: [-0.1, 0.45, 0], head: [0, -0.4, 0], armR: { d: [-0.55, 0.35, 0.9] }, foreR: [-0.5, 0, 0], armL: { d: [0.5, -0.7, -0.4] } }), K(0.3, { chest: [0, 0.3, 0], head: [0, -0.3, 0], armR: { d: [-0.5, -0.05, 1] }, foreR: [-0.3, 0, 0] })]) },
  aim: { dur: 1, loop: true, pose: (t) => ({ ...BASE, chest: [0.02, 0.5 + 0.01 * S(t * PI2), 0], head: [0, -0.48, 0], armR: { d: [-0.55, 0.05, 1] }, foreR: [-0.12, 0, 0], armL: { d: [0.35, -0.7, 0.35] }, foreL: [-0.9, 0, 0] }) },
  hurt: { dur: 0.36, pose: keys([K(0), K(0.07, { hipsY: -0.1, spine: [-0.35, 0.2, 0], chest: [-0.3, 0.2, 0], head: [0.35, -0.2, 0], armL: { d: [0.9, -0.2, 0.5] }, armR: { d: [-0.9, -0.1, 0.4] }, legL: [-0.5, 0, 0.1], shinL: [0.5, 0, 0] }, 'out'), K(0.36)]) },
  interact: { dur: 0.55, pose: keys([K(0), K(0.16, { chest: [0.1, -0.3, 0], head: [0.05, 0.2, 0], armL: { d: [0.1, 0.05, 1] }, foreL: [-0.15, 0, 0] }, 'out'), K(0.34, { chest: [0.12, -0.32, 0], head: [0.05, 0.2, 0], armL: { d: [0.1, 0, 1] }, foreL: [-0.1, 0, 0] }), K(0.55)]) },
  victory: { dur: 2.6, pose: keys([K(0), K(0.5, { hipsY: -0.16, spine: [0.25, 0, 0], chest: [0.2, -0.3, 0], head: [0.25, 0, 0], legL: [-0.6, 0, 0.1], shinL: [0.9, 0, 0], armR: { d: [-0.5, -0.8, -0.5] }, armL: { d: [0.2, -0.8, 0.5] } }), K(1.1, { hipsY: 0.02, spine: [-0.1, 0, 0], chest: [-0.15, 0.1, 0], head: [-0.4, 0, 0], armR: { d: [-0.22, 1, 0.18] }, foreR: [-0.05, 0, 0], armL: { d: [0.4, -0.9, -0.1] }, legL: [-0.1, 0.1, 0.1], shinL: [0.08, 0, 0], legR: [0.05, -0.15, -0.1], shinR: [0.05, 0, 0] }, 'out'), K(2.6, { spine: [-0.08, 0, 0], chest: [-0.12, 0.1, 0], head: [-0.34, 0, 0], armR: { d: [-0.2, 1, 0.12] }, foreR: [-0.05, 0, 0], armL: { d: [0.38, -0.92, -0.05] }, legL: [-0.1, 0.1, 0.1], shinL: [0.08, 0, 0], legR: [0.05, -0.15, -0.1], shinR: [0.05, 0, 0] })]) },
  death: { dur: 1.4, pose: keys([K(0, { spine: [-0.3, 0, 0], head: [0.3, 0, 0] }), K(0.45, { hipsY: -0.46, spine: [0.3, 0, 0], chest: [0.3, 0, 0], head: [0.4, 0, 0], legL: [-1.2, 0, 0.1], shinL: [2.1, 0, 0], legR: [-0.2, 0, -0.1], shinR: [1.9, 0, 0], footR: [0.6, 0, 0], armR: { d: [-0.4, -1, 0.2] } }, 'in'), K(1.4, { hipsY: -0.5, spine: [0.55, 0, 0], chest: [0.5, 0, 0], head: [0.6, 0, 0], legL: [-1.2, 0, 0.1], shinL: [2.15, 0, 0], legR: [-0.15, 0, -0.1], shinR: [2.0, 0, 0], footR: [0.6, 0, 0], armR: { d: [-0.25, -1, 0.35] }, armL: { d: [0.25, -1, 0.35] } })]) },
};

export function buildClips(rig) {
  const FPS = 30;
  return Object.entries(CLIPS).map(([name, c]) => {
    const n = Math.max(2, Math.round(c.dur * FPS) + 1), times = [], q = {}, hp = [], hy = rig.bones.hips.position;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1); times.push(u * c.dur);
      let P = c.pose(u, c.dur), mix = P.mix; if (mix) P = mix[0].pose;
      let y = P.hipsY || 0; if (mix) y += ((mix[1].pose.hipsY || 0) - y) * mix[2];
      hp.push(hy.x, hy.y + y, hy.z);
      for (const b of Object.keys(BASE)) {
        if (b === 'hipsY') continue;
        const r = toQ(P[b] || BASE[b]); if (mix) r.slerp(toQ(mix[1].pose[b]), mix[2]);
        const list = (q[b] ||= []), k = list.length;
        if (k && list[k - 4] * r.x + list[k - 3] * r.y + list[k - 2] * r.z + list[k - 1] * r.w < 0) r.set(-r.x, -r.y, -r.z, -r.w);
        list.push(r.x, r.y, r.z, r.w);
      }
    }
    return new THREE.AnimationClip(name, c.dur, [new THREE.VectorKeyframeTrack('hips.position', times, hp), ...Object.entries(q).map(([b, v]) => new THREE.QuaternionKeyframeTrack(`${b}.quaternion`, times, v))]);
  });
}
