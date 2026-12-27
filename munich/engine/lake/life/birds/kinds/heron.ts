// The grey heron that stands on the islands. Length and height are from field guides (84 to 102
// cm, about a metre tall with its neck up); the cuts were fitted by eye to photographs.
import { lay, PATTERN, packed } from '../coats';
import type { Kind } from '../kinds';

const places = packed(7);
const BACK = 0x7f8890;
const NIGHT = 0x1c1f26;
const PALE = 0xe6e4df;

const behind = { behind: true, slant: 97 } as const;

export const heron: Kind = {
	name: 'heron',
	shape: {
		trunk: [
			[-0.2, 0.0, 0.006, 0.006, 0.007],
			[-0.175, 0.002, 0.03, 0.024, 0.026],
			[-0.12, 0.002, 0.055, 0.05, 0.05],
			[-0.05, 0.002, 0.07, 0.07, 0.068],
			[0.02, 0.0, 0.074, 0.074, 0.074],
			[0.08, 0.0, 0.066, 0.064, 0.07],
			[0.13, 0.006, 0.048, 0.046, 0.054],
			[0.16, 0.014, 0.032, 0.032, 0.038]
		],
		neck: {
			...{ long: 0.42, lean: 0.6, slack: 1.45 },
			radii: [0.034, 0.025, 0.021, 0.0185, 0.017, 0.0165, 0.017]
		},
		fold: { from: 0.02, to: 0.4, edge: [0.6, 0.62], high: 0.01 },
		head: [
			[-0.036, 0.004, 0.004, 0.004, 0.004],
			[-0.028, 0.006, 0.0135, 0.0125, 0.0145],
			[-0.01, 0.0085, 0.0185, 0.0165, 0.02],
			[0.012, 0.0085, 0.0188, 0.0155, 0.0195],
			[0.034, 0.005, 0.015, 0.0125, 0.0165],
			[0.05, 0.002, 0.0112, 0.0102, 0.0125]
		],
		bill: {
			upper: [
				[0.042, 0.0022, 0.0098, 0.0098, 0.004],
				[0.07, 0.0002, 0.0078, 0.0076, 0.003],
				[0.11, -0.0024, 0.0054, 0.0054, 0.0024],
				[0.15, -0.0046, 0.003, 0.003, 0.0016],
				[0.17, -0.0058, 0.0009, 0.0009, 0.0009]
			],
			lower: [
				[0.042, -0.0052, 0.0092, 0.002, 0.007],
				[0.08, -0.0056, 0.0066, 0.0016, 0.0052],
				[0.13, -0.0064, 0.0036, 0.001, 0.0028],
				[0.167, -0.0066, 0.0008, 0.0006, 0.0008]
			]
		},
		eye: { at: [0.0152, 0.0108, -0.0265], size: 0.0052 },
		tail: { at: [-0.185, 0.0], long: 0.13, wide: 0.075, count: 9 },
		wing: {
			shoulder: [0.045, 0.045, -0.07],
			elbow: [0.24, 0.045, -0.1],
			wrist: [0.47, 0.045, -0.13],
			plan: [
				[0, 0.035, -0.19],
				[0.2, 0.06, -0.195],
				[0.42, 0.085, -0.16],
				[0.58, 0.05, -0.12],
				[0.7, 0.0, -0.11],
				[0.77, -0.05, -0.12]
			],
			quills: { count: 10, long: 0.29, wide: 0.05 }
		},
		drape: { tertials: 6, long: 0.24, wide: 0.036, tips: 2, tipLong: 0.15 },
		leg: {
			...{ hip: [0.03, -0.035, 0.01], thigh: 0.23, shank: 0.19 },
			...{ thick: 0.0062, toe: 0.09, foot: 'perch', trousers: 0.42 }
		}
	},
	coat: {
		base: 0xb9bcbd,
		body: places.body,
		patches: [
			lay([0, 0.5, 0.55, 1, 0.55, 1], [0.06, 0.03, 0.02], 0xdedddb, { vary: 0.04, lift: 0.3 }),
			lay([0.0, 0.16, 0, 0.45, 0, 0.55], [0.15, 0.036, 0.045], BACK, {
				...{ seam: 0x99a1a8, rim: 0.07, core: 0x6f7880, deep: 0.3, lift: 0.7, slant: 3 }
			}),
			lay([0.1, 0.38, 0, 0.56, 0, 0.6], [0.08, 0.036, 0.026], 0x8b949b, {
				...{ seam: 0xa3aab0, rim: 0.08, vary: 0.05, lift: 0.5, slant: 8 }
			}),
			// The black shoulder.
			lay([0.37, 0.41, 0.42, 0.56, 0.42, 0.56], [0.034, 0.012, 0.012], NIGHT, { lift: 0.4 }),
			// Long pale plumes hang from the back over the wing.
			lay([0.14, 0.36, 0.0, 0.3, 0.0, 0.34], [0.13, 0.009, 0.03], 0xb9c0c4, {
				...{ vary: 0.08, loose: 0.6, lift: 0.5, slant: 12 }
			}),
			// The neck: greyish white, with a broken black line down its front.
			lay([0.4, 1.02, 0, 1, 0, 1], [0.028, 0.0095, 0.0085], 0xc9c7c4, {
				...{ into: PALE, vary: 0.04, lift: 0.25, loose: 0.5 }
			}),
			lay([0.42, 0.9, 0.86, 0.95, 0.86, 0.95], [0.028, 0.0062, 0.013], NIGHT, {
				...{ vary: 0.2, lift: 0.3, loose: 0.6 }
			}),
			// Plumes of the lower breast.
			lay([0.4, 0.5, 0.75, 1, 0.75, 1], [0.12, 0.008, 0.02], 0xefeeea, {
				...{ vary: 0.05, lift: 0.5, loose: 0.6 }
			})
		],
		head: {
			rect: places.head,
			base: 0xefeeea,
			patches: [
				lay([0, 1.02, 0, 1, 0, 1], [0.013, 0.004, 0.004], 0xf0efeb, { vary: 0.04, loose: 0.6 }),
				// From over the eye to the nape, where it becomes the crest.
				lay([0, 0.62, 0.1, 0.36, 0.14, 0.3], [0.016, 0.0045, 0.0045], NIGHT, { vary: 0.15 })
			]
		},
		wing: {
			rect: places.wing,
			base: 0x8b949b,
			patches: [
				lay([0, 1, 0.94, 1, 0.94, 1], [0.16, 0.045, 0.036], 0x2a2e36, { ...behind, lift: 0.8 }),
				lay([0, 1, 0, 0.62, 0, 0.62], [0.06, 0.036, 0.024], 0x939ba2, { ...behind, lift: 0.5 })
			]
		},
		under: {
			rect: places.under,
			base: 0x9aa0a5,
			patches: [
				lay([0, 1, 0.94, 1, 0.94, 1], [0.16, 0.045, 0.036], 0x5b6067, { ...behind, lift: 0.5 }),
				lay([0, 1, 0, 0.6, 0, 0.6], [0.06, 0.036, 0.024], 0xa9afb4, { ...behind, lift: 0.4 })
			]
		},
		quill: {
			rect: places.quill,
			drape: { colour: 0x8a939a, seam: 0xaab1b6, rim: 0.07, core: 0x747d85, deep: 0.3 },
			tips: { colour: 0x23262d },
			tail: { colour: 0x88919a, pattern: PATTERN.plain }
		},
		bill: { colour: 0xc2a04c, tip: 0x9c8a4a, dark: 0xb3a06a, lower: 0xc79c48 },
		eye: { iris: 0xd9b531, ring: 0xc3b06a },
		leg: 0x77705a
	},
	gait: {
		...{ stand: 0.435, sit: 0.09, float: 0.05, pitch: 0.42 },
		...{ stride: 0.55, walk: 0.3, swim: 0.2, apart: 0.032, beat: 2.3, fly: 11 },
		...{ ease: [0.1, 0.4], alert: [0.2, 0.9], swimming: [0.1, 0.6], bob: 0.02, waddle: 0.01 }
	}
};
