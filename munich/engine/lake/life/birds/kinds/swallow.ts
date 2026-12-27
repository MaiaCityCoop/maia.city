// The barn swallow that hunts midges low over the lake on a summer evening. Length and span are
// from field guides (17 to 19 cm with the tail's streamers, 32 to 35 cm); the cuts were fitted by
// eye. Nobody sees one closer than a few metres, so it has only the feathers that show there.
import { lay, packed } from '../coats';
import type { Kind } from '../kinds';

const places = packed(9, 0, 0.5);
const STEEL = 0x1d2740;
const CREAM = 0xe9dccb;
const behind = { behind: true, slant: 97 } as const;

export const swallow: Kind = {
	name: 'swallow',
	shape: {
		trunk: [
			[-0.034, 0.001, 0.002, 0.002, 0.002],
			[-0.028, 0.001, 0.0075, 0.0065, 0.007],
			[-0.012, 0.0, 0.013, 0.0115, 0.0125],
			[0.004, 0.0, 0.0155, 0.0138, 0.0155],
			[0.018, 0.001, 0.0148, 0.0135, 0.0148],
			[0.028, 0.003, 0.0125, 0.012, 0.0125]
		],
		neck: { long: 0.014, lean: 0.25, slack: 1.02, radii: [0.0125, 0.0115, 0.011, 0.0105] },
		fold: { from: 0.04, to: 0.64, edge: [0.5, 0.52], high: 0.001 },
		head: [
			[-0.011, 0.0005, 0.0015, 0.0015, 0.0015],
			[-0.008, 0.001, 0.0072, 0.0064, 0.007],
			[-0.001, 0.0018, 0.0096, 0.0078, 0.0086],
			[0.006, 0.0014, 0.0086, 0.0066, 0.0074],
			[0.0115, 0.0004, 0.0058, 0.0042, 0.0046]
		],
		bill: {
			upper: [
				[0.0092, 0.0006, 0.005, 0.0024, 0.0008],
				[0.0135, 0.0, 0.0026, 0.0014, 0.0006],
				[0.017, -0.0006, 0.0004, 0.0004, 0.0004]
			],
			lower: [
				[0.0092, -0.0008, 0.0046, 0.0004, 0.0018],
				[0.0135, -0.0008, 0.0022, 0.0004, 0.0009],
				[0.0165, -0.001, 0.0003, 0.0002, 0.0003]
			]
		},
		eye: { at: [0.0072, 0.003, -0.0062], size: 0.0022 },
		tail: { at: [-0.03, 0.001], long: 0.085, wide: 0.026, count: 8 },
		wing: {
			shoulder: [0.01, 0.007, -0.014],
			elbow: [0.032, 0.007, -0.008],
			wrist: [0.062, 0.007, -0.024],
			plan: [
				[0, 0.004, -0.032],
				[0.022, 0.012, -0.034],
				[0.052, 0.02, -0.026],
				[0.09, 0.008, -0.016],
				[0.125, -0.016, -0.026],
				[0.152, -0.044, -0.05]
			],
			quills: { count: 8, long: 0.075, wide: 0.011 }
		},
		drape: { tertials: 2, long: 0.03, wide: 0.009, tips: 3, tipLong: 0.07 },
		leg: {
			...{ hip: [0.006, -0.008, 0.0], thigh: 0.012, shank: 0.01 },
			...{ thick: 0.001, toe: 0.009, foot: 'perch', trousers: 0.7 }
		}
	},
	coat: {
		base: STEEL,
		body: places.body,
		patches: [
			lay([0, 0.75, 0.5, 1, 0.5, 1], [0.012, 0.008, 0.0045], CREAM, { vary: 0.05, lift: 0.2 }),
			lay([0, 1.02, 0, 0.5, 0, 0.5], [0.011, 0.007, 0.0045], STEEL, { vary: 0.1, lift: 0.3 }),
			// The dark band under the rust-red throat.
			lay([0.68, 0.78, 0.4, 1, 0.4, 1], [0.008, 0.006, 0.0035], STEEL, { vary: 0.1 }),
			lay([0.8, 1.02, 0.55, 1, 0.5, 1], [0.007, 0.005, 0.003], 0x8c3b20, { vary: 0.1 })
		],
		head: {
			rect: places.head,
			base: STEEL,
			patches: [
				lay([0, 1.05, 0, 0.6, 0, 0.55], [0.006, 0.0025, 0.002], STEEL, { vary: 0.1 }),
				lay([0.4, 1.05, 0.55, 1, 0.4, 1], [0.006, 0.0025, 0.002], 0x93401f, { vary: 0.1 })
			]
		},
		wing: {
			rect: places.wing,
			base: 0x20242f,
			patches: [
				lay([0, 1, 0.94, 1, 0.94, 1], [0.03, 0.011, 0.008], 0x23262e, { ...behind }),
				lay([0, 1, 0, 0.6, 0, 0.6], [0.011, 0.008, 0.005], STEEL, { ...behind, lift: 0.4 })
			]
		},
		under: {
			rect: places.under,
			base: 0x6f6b69,
			patches: [
				lay([0, 1, 0, 0.6, 0, 0.6], [0.014, 0.009, 0.006], 0xd9cbb9, { ...behind, lift: 0.2 })
			]
		},
		quill: {
			rect: places.quill,
			drape: { colour: 0x22252d },
			tips: { colour: 0x1e2027 },
			tail: { colour: 0x1c2233, seam: 0x3a4052, rim: 0.05 }
		},
		bill: { colour: 0x17161a, tip: 0x17161a, dark: 0x17161a, lower: 0x17161a },
		eye: { iris: 0x140e0b, ring: 0x1b1f2c },
		leg: 0x2a2424
	},
	gait: {
		...{ stand: 0.022, sit: 0.016, float: 0.01, pitch: 0.2 },
		...{ stride: 0.06, walk: 0.1, swim: 0.1, apart: 0.006, beat: 7, fly: 9 },
		...{ ease: [0.6, 0.4], alert: [0.5, 0.6], swimming: [0.6, 0.4], bob: 0, waddle: 0.02 }
	}
};
