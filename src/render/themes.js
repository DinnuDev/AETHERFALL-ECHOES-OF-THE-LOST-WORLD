/** Light, colour and air for each place. Colours are sRGB hex; light values are physical-ish. */
export const THEMES = {
  garden: {
    sun: [-0.62, 0.5, -0.6], sunColor: 0xffe2b0, sunPower: 4.0, ambient: 0.85, hemi: 0.7,
    zenith: 0x1d5c92, mid: 0x6fb4c4, horizon: 0xf9dcae, below: 0x7fb3b8, haze: 0xffc98a,
    fog: 0x9ccbd0, fogSun: 0xffd9a0, fogDensity: 0.0052, fogBase: -8, fogHeight: 0.055,
    cloudLit: 0xfff1dc, cloudDark: 0x86a9c0, cloudCover: 0.5, stars: 0.1, planet: [0.42, 0.34, -0.84, 0.2, 0xcfe6e0, 0x5f98a6],
    mats: { ground: 0x6f9a50, groundEdge: 0x7d7762, rock: 0x857c70, stone: 0xb9b19d, tile: 0xc3bba4, ruin: 0xaaa390, trunk: 0x6b5a50, leaf: 0x3fae94, leafTip: 0xb9f59b, glow: 0x4fd8ff, bridge: 0x9fe9f5 },
    grass: [0x47803f, 0xa5d464], motes: [0xfff0b8, 0.9, 260], bloom: [0.26, 0.6, 1.0], grade: { sat: 1.1, lift: [0.0, 0.012, 0.02], gain: [1.04, 1.0, 0.96], contrast: 1.06 }, exposure: 0.92,
  },
  machine: {
    sun: [0.35, 0.86, -0.36], sunColor: 0xc4d8ee, sunPower: 3.6, ambient: 1.9, hemi: 2.4,
    zenith: 0x0a1220, mid: 0x37495c, horizon: 0x6b5d50, below: 0x9a4a22, haze: 0xff8a40,
    fog: 0x303b48, fogSun: 0x67809c, fogDensity: 0.0088, fogBase: -14, fogHeight: 0.06,
    cloudLit: 0x7a5442, cloudDark: 0x18202b, cloudCover: 0.5, stars: 0, planet: null,
    mats: { ground: 0x4d5258, groundEdge: 0x4d4a47, rock: 0x3c3a3a, stone: 0x5a5e66, tile: 0x5c6068, ruin: 0x565a60, trunk: 0x4a4440, leaf: 0x3f4a50, leafTip: 0x8aa0aa, glow: 0xff8a35, bridge: 0xffb46a, metal: 0x98a0a8, brass: 0xb88748 },
    grass: null, motes: [0xff9a4a, 1.2, 320], bloom: [0.22, 0.55, 1.0], grade: { sat: 0.94, lift: [0.008, 0.012, 0.018], gain: [1.05, 0.99, 0.96], contrast: 1.05 }, exposure: 1.12,
  },
  throne: {
    sun: [-0.5, 0.36, -0.79], sunColor: 0xffc795, sunPower: 3.0, ambient: 0.95, hemi: 0.9,
    zenith: 0x15102e, mid: 0x4b3a72, horizon: 0xe79a80, below: 0x3d3560, haze: 0xffb07a,
    fog: 0x6c5a88, fogSun: 0xf0a588, fogDensity: 0.0054, fogBase: -4, fogHeight: 0.045,
    cloudLit: 0xe6a99c, cloudDark: 0x2b2348, cloudCover: 0.68, stars: 0.75, planet: [-0.1, 0.52, -0.85, 0.27, 0xe9d3f0, 0x6a4f8f],
    mats: { ground: 0x8f88a5, groundEdge: 0x6e6784, rock: 0x5e5676, stone: 0xb8b0c8, tile: 0xb8b0c8, ruin: 0xa49cb8, trunk: 0x5c5070, leaf: 0x7a68b0, leafTip: 0xcdb4ff, glow: 0xc49bff, bridge: 0xd9c2ff, marble: 0xd6cfe0, gold: 0xcaa052 },
    grass: null, motes: [0xd9c2ff, 1.0, 340], bloom: [0.2, 0.6, 1.0], grade: { sat: 1.08, lift: [0.012, 0.0, 0.024], gain: [1.03, 0.98, 1.02], contrast: 1.08 }, exposure: 0.84,
  },
};
