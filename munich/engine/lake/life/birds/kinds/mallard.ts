// The mallard, the lake's own duck: a drake with a green head that is black or violet as it turns,
// and a hen whose every feather is dark with a pale loop in it. 50 to 60 cm long, 81 to 95 across
// the wings (field guides); the cuts were fitted by eye to photographs.
import { lay, PATTERN, type Patch } from '../coats';
import type { Coat } from '../coats';
import type { Kind, Shape } from '../kinds';

const shape: Shape = {
	trunk: [
		[-0.168, 0.03, 0.006, 0.006, 0.007],
		[-0.145, 0.024, 0.026, 0.017, 0.023],
		[-0.105, 0.012, 0.048, 0.035, 0.046],
		[-0.05, 0.002, 0.064, 0.053, 0.062],
		[0.01, -0.002, 0.069, 0.061, 0.067],
		[0.06, 0.0, 0.066, 0.06, 0.066],
		[0.1, 0.007, 0.055, 0.051, 0.058],
		[0.128, 0.018, 0.041, 0.04, 0.044],
		[0.148, 0.028, 0.031, 0.031, 0.033]
	],
	neck: {
		...{ long: 0.118, lean: 0.35, slack: 1.04 },
		radii: [0.031, 0.0268, 0.0245, 0.0232, 0.0226, 0.0222]
	},
	fold: { from: 0.03, to: 0.56, edge: [0.42, 0.56], high: 0.005 },
	head: [
		[-0.03, 0.004, 0.003, 0.003, 0.004],
		[-0.024, 0.0055, 0.0142, 0.0148, 0.0175],
		[-0.01, 0.0085, 0.0188, 0.0205, 0.0235],
		[0.006, 0.0095, 0.0198, 0.0212, 0.0238],
		[0.022, 0.0065, 0.0178, 0.0178, 0.0202],
		[0.034, 0.001, 0.0138, 0.0128, 0.0142],
		[0.04, -0.0015, 0.0115, 0.0102, 0.0104]
	],
	bill: {
		upper: [
			[0.033, 0.0, 0.0108, 0.0118, 0.0045],
			[0.044, -0.0022, 0.0102, 0.0088, 0.0036],
			[0.058, -0.0062, 0.0104, 0.0048, 0.0028],
			[0.073, -0.0082, 0.0114, 0.0034, 0.0026],
			[0.083, -0.0088, 0.0098, 0.0032, 0.0026],
			[0.0885, -0.0098, 0.0045, 0.002, 0.0022]
		],
		lower: [
			[0.031, -0.0056, 0.0094, 0.002, 0.0056],
			[0.048, -0.0078, 0.0086, 0.0014, 0.0034],
			[0.066, -0.0104, 0.0094, 0.001, 0.0018],
			[0.082, -0.0112, 0.0074, 0.0008, 0.0012]
		]
	},
	eye: { at: [0.0177, 0.0142, -0.0085], size: 0.0051 },
	tail: { at: [-0.155, 0.03], long: 0.085, wide: 0.08, count: 11 },
	wing: {
		shoulder: [0.036, 0.032, -0.08],
		elbow: [0.13, 0.032, -0.098],
		wrist: [0.25, 0.032, -0.118],
		plan: [
			[0, 0.02, -0.085],
			[0.1, 0.036, -0.084],
			[0.216, 0.05, -0.066],
			[0.29, 0.03, -0.046],
			[0.35, 0.0, -0.045],
			[0.385, -0.03, -0.05]
		],
		quills: { count: 10, long: 0.155, wide: 0.022 }
	},
	drape: { tertials: 4, long: 0.125, wide: 0.027, tips: 3, tipLong: 0.115 },
	leg: {
		...{ hip: [0.034, -0.03, 0.02], thigh: 0.058, shank: 0.045 },
		...{ thick: 0.0044, toe: 0.05, foot: 'web', trousers: 0.7 }
	}
};

const flight: readonly Patch[] = [
	lay([0, 1, 0.94, 1, 0.94, 1], [0.07, 0.026, 0.02], 0x5a5048, {
		behind: true,
		seam: 0x8c8276,
		rim: 0.06,
		slant: 97,
		lift: 0.7
	}),
	// The mirror: blue between two white bars.
	lay([0.16, 0.56, 0.9, 0.98, 0.9, 0.98], [0.045, 0.02, 0.014], 0x27469a, {
		behind: true,
		into: 0x37409a,
		seam: 0xf4f3ee,
		rim: 0.13,
		slant: 97,
		lift: 0.8
	}),
	lay([0.14, 0.58, 0.56, 0.6, 0.56, 0.6], [0.03, 0.02, 0.012], 0x7a7067, {
		behind: true,
		seam: 0xf2f0ea,
		rim: 0.2,
		slant: 97,
		lift: 0.8
	}),
	lay([0, 1, 0, 0.5, 0, 0.5], [0.026, 0.02, 0.011], 0x837a70, {
		behind: true,
		into: 0x766d64,
		seam: 0xa79c8e,
		rim: 0.1,
		slant: 97,
		lift: 0.5
	})
];
const below: readonly Patch[] = [
	lay([0, 1, 0.94, 1, 0.94, 1], [0.07, 0.026, 0.02], 0xa39c93, {
		behind: true,
		seam: 0xc4beb5,
		rim: 0.06,
		slant: 97,
		lift: 0.4
	}),
	lay([0, 1, 0, 0.6, 0, 0.6], [0.026, 0.02, 0.012], 0xf0eee9, {
		behind: true,
		vary: 0.04,
		slant: 97,
		lift: 0.3
	})
];
const wings = {
	wing: { rect: { layer: 4, x: 0, y: 0, w: 1, h: 0.5 }, base: 0x6a6057, patches: flight },
	under: { rect: { layer: 4, x: 0, y: 0.5, w: 1, h: 0.5 }, base: 0xc9c4bb, patches: below }
};
const places = (layer: number) => ({
	body: { layer, x: 0, y: 0, w: 1, h: 0.75 },
	head: { layer, x: 0, y: 0.75, w: 0.4, h: 0.25 },
	quill: { layer, x: 0.41, y: 0.75, w: 0.55, h: 0.25 }
});

const GREEN = 0x16301f;
const drakeCoat: Coat = {
	base: 0xb9b6b0,
	body: places(2).body,
	patches: [
		// Black under and over the tail.
		lay([0, 0.13, 0, 1, 0, 1], [0.03, 0.022, 0.01], 0x15161a, {
			seam: 0x25303a,
			rim: 0.1,
			vary: 0.1,
			lift: 0.4
		}),
		lay([0.1, 0.55, 0.8, 1, 0.8, 1], [0.03, 0.024, 0.01], 0xd6d4ce, {
			pattern: PATTERN.waves,
			vary: 0.02,
			lift: 0.1
		}),
		// The grey flank with its fine waves.
		lay([0.11, 0.6, 0.44, 0.86, 0.5, 0.86], [0.048, 0.034, 0.016], 0xd2d0cb, {
			into: 0xc6c3be,
			pattern: PATTERN.waves,
			vary: 0.02,
			lift: 0.1,
			slant: -6
		}),
		lay([0.57, 0.82, 0, 1, 0, 1], [0.016, 0.0125, 0.005], 0x5a392a, {
			into: 0x4a2d24,
			seam: 0x68452f,
			rim: 0.18,
			vary: 0.08,
			lift: 0.16,
			loose: 0.6
		}),
		lay([0.0, 0.2, 0, 0.3, 0, 0.4], [0.075, 0.024, 0.022], 0x8b8279, {
			seam: 0xa59c91,
			rim: 0.1,
			pattern: PATTERN.waves,
			lift: 0.6,
			slant: 4
		}),
		lay([0.14, 0.42, 0.05, 0.42, 0.05, 0.5], [0.044, 0.024, 0.016], 0x9a9087, {
			seam: 0xaaa196,
			rim: 0.1,
			vary: 0.05,
			lift: 0.35,
			slant: 6
		}),
		lay([0.2, 0.56, 0, 0.26, 0, 0.36], [0.05, 0.032, 0.017], 0xb0aaa1, {
			into: 0x9f968d,
			pattern: PATTERN.waves,
			seam: 0xb8b2a9,
			rim: 0.05,
			vary: 0.05,
			lift: 0.28,
			slant: 10
		}),
		lay([0.5, 0.64, 0, 0.4, 0, 0.34], [0.028, 0.024, 0.01], 0x857a70, {
			into: 0x6d5a4e,
			vary: 0.06,
			lift: 0.4
		}),
		// The green neck and the white collar under it.
		lay([0.84, 1.02, 0, 1, 0, 1], [0.01, 0.0052, 0.0038], GREEN, {
			vary: 0.08,
			lift: 0.06,
			loose: 0.6
		}),
		lay([0.829, 0.843, 0.1, 1, 0.1, 1], [0.007, 0.006, 0.0045], 0xf3f1ec, { vary: 0.03, lift: 0.4 })
	],
	head: {
		rect: places(2).head,
		base: GREEN,
		patches: [
			lay([0, 1.05, 0, 1, 0, 1], [0.0085, 0.0034, 0.0025], GREEN, {
				into: 0x122a1c,
				vary: 0.08,
				lift: 0.05,
				loose: 0.8
			})
		]
	},
	...wings,
	quill: {
		rect: places(2).quill,
		drape: { colour: 0x8a8178, seam: 0xb4ab9f, rim: 0.1, core: 0x6c5f55, deep: 0.45 },
		tips: { colour: 0x554b44, seam: 0x857a6f, rim: 0.05 },
		tail: { colour: 0xb9b4ac, seam: 0xf2f0ea, rim: 0.28 }
	},
	bill: { colour: 0xb7a844, tip: 0x2b2a22, dark: 0x9c9340, lower: 0x9f8f3c },
	eye: { iris: 0x24160d, ring: 0x14241a },
	leg: 0xd7682a,
	sheen: 1
};

const LOOP = 0xc9ac80;
const hen = (more: Partial<Patch> & Pick<Patch, 'u' | 'v'>): Patch => ({
	...{ long: 0.036, wide: 0.027, free: 0.0135, colour: 0x4a3828, seam: LOOP, rim: 0.15 },
	...{ pattern: PATTERN.scallop, vary: 0.14, lift: 0.6, loose: 0.4 },
	...more
});
const henCoat: Coat = {
	base: 0x8d7455,
	body: places(3).body,
	patches: [
		hen(lay([0, 0.16, 0, 1, 0, 1], [0.03, 0.022, 0.01], 0x6a543c, { seam: 0xd8c5a2 })),
		hen(
			lay([0.1, 0.6, 0.72, 1, 0.72, 1], [0.026, 0.018, 0.009], 0x8a7053, {
				seam: 0xcdb48c,
				rim: 0.24,
				pattern: PATTERN.streak,
				core: 0x5b4632
			})
		),
		hen({
			u: [0.1, 0.6],
			v: [
				[0.42, 0.8],
				[0.46, 0.8]
			],
			long: 0.046,
			wide: 0.034,
			free: 0.0165,
			slant: -6
		}),
		hen(
			lay([0.55, 0.82, 0, 1, 0, 1], [0.017, 0.0125, 0.0062], 0x5e4730, {
				seam: 0xb99a6e,
				rim: 0.22,
				pattern: PATTERN.plain,
				lift: 0.3,
				loose: 0.6
			})
		),
		hen(
			lay([0, 0.2, 0, 0.3, 0, 0.42], [0.075, 0.024, 0.022], 0x54402e, {
				pattern: PATTERN.plain,
				rim: 0.12,
				slant: 4
			})
		),
		hen({
			u: [0.16, 0.42],
			v: [
				[0.05, 0.42],
				[0.05, 0.5]
			],
			long: 0.044,
			wide: 0.026,
			free: 0.016,
			slant: 6
		}),
		hen({
			u: [0.2, 0.62],
			v: [
				[0, 0.28],
				[0, 0.4]
			],
			long: 0.048,
			wide: 0.031,
			free: 0.0165,
			lift: 0.75,
			slant: 10
		}),
		lay([0.8, 1.02, 0, 1, 0, 1], [0.011, 0.0034, 0.0034], 0xa98c65, {
			into: 0xb3966c,
			core: 0x4b3a29,
			pattern: PATTERN.streak,
			vary: 0.16,
			lift: 0.35,
			loose: 0.7
		})
	],
	head: {
		rect: places(3).head,
		base: 0xad9068,
		patches: [
			lay([0, 1.05, 0, 1, 0, 1], [0.0085, 0.003, 0.0026], 0xb39771, {
				into: 0xb99d74,
				core: 0x4b3a29,
				pattern: PATTERN.streak,
				vary: 0.14,
				lift: 0.2,
				loose: 0.8
			}),
			// Dark crown, and the dark line through the eye.
			lay([0, 1.02, 0, 0.17, 0, 0.17], [0.0085, 0.0032, 0.0026], 0x3f3022, {
				vary: 0.2,
				lift: 0.2,
				loose: 0.8
			}),
			lay([0, 1.02, 0.345, 0.405, 0.4, 0.455], [0.0085, 0.0032, 0.0026], 0x3a2b1e, {
				vary: 0.2,
				lift: 0.4,
				loose: 0.6
			})
		]
	},
	...wings,
	quill: {
		rect: places(3).quill,
		drape: { colour: 0x5b4633, seam: 0xc7ab80, rim: 0.12, core: 0x46362a, deep: 0.4 },
		tips: { colour: 0x4b4038, seam: 0x857a6f, rim: 0.05 },
		tail: { colour: 0x7c674c, seam: 0xdccaa7, rim: 0.24, pattern: PATTERN.bars, core: 0x5a4734 }
	},
	bill: { colour: 0xb87a3e, tip: 0x5a4630, dark: 0x8a6a42, lower: 0xb27a42 },
	eye: { iris: 0x24160d, ring: 0x5a4630 },
	leg: 0xcf6f36
};

const gait: Kind['gait'] = {
	...{ stand: 0.128, sit: 0.062, float: 0.03, pitch: 0.12 },
	...{ stride: 0.24, walk: 0.42, swim: 0.3, apart: 0.032, beat: 7.5, fly: 18 },
	...{ ease: [0.22, 0.72], alert: [0.12, 0.95], swimming: [0.24, 0.72], bob: 0.012, waddle: 0.14 }
};
export const drake: Kind = { name: 'drake', shape, coat: drakeCoat, gait };
export const henMallard: Kind = { name: 'hen', shape, coat: henCoat, gait };
