// The mute swan, the coot and the grey heron. Lengths are from field guides (140 to 160, 36 to 38
// and 84 to 102 cm); the cuts were fitted by eye to photographs.
import { lay, packed } from '../coats';
import type { Kind } from '../kinds';

const WHITE = 0xf3f1ec;
const swanPlaces = packed(6);
export const swan: Kind = {
	name: 'swan',
	shape: {
		trunk: [
			[-0.36, 0.075, 0.012, 0.012, 0.014],
			[-0.32, 0.066, 0.055, 0.04, 0.05],
			[-0.24, 0.045, 0.112, 0.092, 0.105],
			[-0.12, 0.02, 0.158, 0.14, 0.148],
			[0.0, 0.008, 0.172, 0.158, 0.158],
			[0.11, 0.008, 0.162, 0.15, 0.152],
			[0.2, 0.018, 0.128, 0.118, 0.126],
			[0.26, 0.036, 0.086, 0.082, 0.09],
			[0.3, 0.052, 0.058, 0.058, 0.062]
		],
		neck: {
			...{ long: 0.62, lean: 0.45, slack: 1.2 },
			radii: [0.058, 0.044, 0.036, 0.0315, 0.029, 0.0275, 0.027]
		},
		fold: { from: 0.02, to: 0.46, edge: [0.46, 0.6], high: 0.02 },
		head: [
			[-0.045, 0.004, 0.005, 0.005, 0.006],
			[-0.036, 0.007, 0.0205, 0.021, 0.0235],
			[-0.014, 0.012, 0.0285, 0.0285, 0.032],
			[0.012, 0.013, 0.0295, 0.0285, 0.0325],
			[0.036, 0.0085, 0.0255, 0.0245, 0.028],
			[0.056, 0.002, 0.02, 0.0205, 0.0215],
			[0.066, -0.001, 0.0172, 0.0178, 0.017]
		],
		bill: {
			upper: [
				[0.05, 0.002, 0.0172, 0.0205, 0.008],
				[0.068, -0.001, 0.0162, 0.0165, 0.007],
				[0.092, -0.007, 0.0152, 0.0102, 0.005],
				[0.118, -0.0115, 0.0148, 0.0068, 0.0042],
				[0.138, -0.0135, 0.0126, 0.0058, 0.004],
				[0.147, -0.0158, 0.006, 0.0036, 0.0036]
			],
			lower: [
				[0.048, -0.009, 0.0155, 0.003, 0.0108],
				[0.074, -0.0115, 0.014, 0.0022, 0.008],
				[0.108, -0.017, 0.0126, 0.0016, 0.0046],
				[0.136, -0.0188, 0.0092, 0.0012, 0.0024]
			],
			knob: 0.0125
		},
		eye: { at: [0.0252, 0.0168, -0.0265], size: 0.0068 },
		tail: { at: [-0.34, 0.075], long: 0.2, wide: 0.17, count: 13 },
		wing: {
			shoulder: [0.085, 0.09, -0.16],
			elbow: [0.36, 0.09, -0.2],
			wrist: [0.68, 0.09, -0.24],
			plan: [
				[0, 0.05, -0.2],
				[0.27, 0.085, -0.205],
				[0.59, 0.12, -0.165],
				[0.8, 0.07, -0.11],
				[0.95, 0.0, -0.1],
				[1.04, -0.07, -0.115]
			],
			quills: { count: 10, long: 0.38, wide: 0.05 }
		},
		drape: { tertials: 6, long: 0.34, wide: 0.07, tips: 3, tipLong: 0.24 },
		leg: {
			...{ hip: [0.09, -0.07, 0.03], thigh: 0.14, shank: 0.11 },
			...{ thick: 0.0115, toe: 0.13, foot: 'web', trousers: 0.7 }
		}
	},
	coat: {
		base: WHITE,
		body: swanPlaces.body,
		patches: [
			lay([0, 0.5, 0.5, 1, 0.5, 1], [0.075, 0.055, 0.026], 0xefece5, { vary: 0.03, lift: 0.125 }),
			lay([0.42, 0.62, 0, 1, 0, 1], [0.04, 0.034, 0.014], 0xf2f0ea, { vary: 0.025, lift: 0.087 }),
			// The neck and the head are stained a little yellow by the water's iron.
			lay([0.56, 1.01, 0, 1, 0, 1], [0.022, 0.0085, 0.0072], 0xf1eee6, {
				into: 0xe9dfc8,
				vary: 0.035,
				lift: 0.1,
				loose: 0.6
			}),
			lay([0.0, 0.16, 0, 0.46, 0, 0.5], [0.2, 0.062, 0.06], 0xf4f3ef, {
				seam: 0xfaf9f7,
				rim: 0.08,
				core: 0xe4e2dc,
				deep: 0.12,
				vary: 0.025,
				lift: 0.25,
				slant: 4
			}),
			lay([0.12, 0.28, 0.1, 0.52, 0.1, 0.57], [0.12, 0.05, 0.042], 0xf4f3ef, {
				core: 0xe6e4de,
				deep: 0.105,
				vary: 0.025,
				lift: 0.25,
				slant: 5
			}),
			lay([0.24, 0.46, 0, 0.56, 0, 0.6], [0.075, 0.05, 0.027], 0xf4f2ed, {
				core: 0xe9e6df,
				deep: 0.09,
				vary: 0.025,
				lift: 0.2,
				slant: 8
			})
		],
		head: {
			rect: swanPlaces.head,
			base: 0xf0e9d8,
			patches: [
				lay([0, 1, 0, 1, 0, 1], [0.014, 0.0045, 0.004], 0xeee5d0, {
					into: 0xf1ebde,
					vary: 0.04,
					lift: 0.1,
					loose: 0.7
				}),
				// Black skin between eye and bill.
				lay([0.88, 1.1, 0.3, 0.42, 0.12, 0.6], [0.01, 0.007, 0.003], 0x17161a, {
					vary: 0.05,
					lift: 0.05
				})
			]
		},
		wing: {
			rect: swanPlaces.wing,
			base: WHITE,
			patches: [
				lay([0, 1, 0.94, 1, 0.94, 1], [0.2, 0.06, 0.05], 0xf1efe9, {
					behind: true,
					core: 0xe2dfd8,
					deep: 0.12,
					vary: 0.02,
					slant: 97,
					lift: 0.225
				}),
				lay([0, 1, 0, 0.6, 0, 0.6], [0.07, 0.05, 0.03], 0xf4f2ed, {
					behind: true,
					vary: 0.02,
					slant: 97,
					lift: 0.15
				})
			]
		},
		under: {
			rect: swanPlaces.under,
			base: 0xe9e6df,
			patches: [
				lay([0, 1, 0.94, 1, 0.94, 1], [0.2, 0.06, 0.05], 0xe6e3dc, {
					behind: true,
					vary: 0.02,
					slant: 97,
					lift: 0.125
				}),
				lay([0, 1, 0, 0.5, 0, 0.5], [0.07, 0.05, 0.03], 0xefece6, {
					behind: true,
					vary: 0.02,
					slant: 97,
					lift: 0.1
				})
			]
		},
		quill: {
			rect: swanPlaces.quill,
			drape: { colour: 0xf5f4f0, core: 0xe5e2dc, deep: 0.12 },
			tips: { colour: 0xeeece6, core: 0xdedbd4, deep: 0.12 },
			tail: { colour: 0xf2f0eb, core: 0xe2dfd8, deep: 0.09 }
		},
		bill: { colour: 0xd9652c, tip: 0x2a2320, dark: 0x141316, lower: 0xb5552c },
		eye: { iris: 0x1b120c, ring: 0x17161a },
		leg: 0x2f2e30
	},
	gait: {
		...{ stand: 0.315, sit: 0.15, float: 0.088, pitch: 0.1 },
		...{ stride: 0.6, walk: 0.5, swim: 0.4, apart: 0.085, beat: 3.2, fly: 16 },
		...{ ease: [0.1, 0.72], alert: [0.02, 0.92], swimming: [0.06, 0.7], bob: 0, waddle: 0.11 }
	}
};

const cootPlaces = packed(5);
const SLATE = 0x26282b;
export const coot: Kind = {
	name: 'coot',
	shape: {
		trunk: [
			[-0.112, 0.018, 0.005, 0.005, 0.006],
			[-0.098, 0.014, 0.022, 0.016, 0.02],
			[-0.068, 0.006, 0.042, 0.035, 0.04],
			[-0.03, 0.0, 0.055, 0.05, 0.053],
			[0.01, -0.001, 0.058, 0.055, 0.056],
			[0.045, 0.002, 0.052, 0.05, 0.052],
			[0.074, 0.01, 0.04, 0.039, 0.042],
			[0.095, 0.019, 0.029, 0.029, 0.031],
			[0.106, 0.025, 0.0245, 0.0245, 0.026]
		],
		neck: {
			...{ long: 0.082, lean: 0.4, slack: 1.04 },
			radii: [0.0245, 0.022, 0.0202, 0.0188, 0.0178]
		},
		fold: { from: 0.03, to: 0.56, edge: [0.42, 0.56], high: 0.003 },
		head: [
			[-0.022, 0.002, 0.003, 0.003, 0.003],
			[-0.017, 0.0035, 0.0112, 0.0112, 0.0125],
			[-0.006, 0.006, 0.0148, 0.0152, 0.0165],
			[0.006, 0.0065, 0.015, 0.0152, 0.0162],
			[0.017, 0.0045, 0.0122, 0.0128, 0.0128],
			[0.024, 0.002, 0.0088, 0.0102, 0.0088]
		],
		bill: {
			upper: [
				[0.019, 0.006, 0.0066, 0.0138, 0.005],
				[0.026, 0.0028, 0.006, 0.0112, 0.004],
				[0.034, -0.0012, 0.005, 0.0072, 0.003],
				[0.043, -0.0052, 0.0034, 0.0038, 0.002],
				[0.049, -0.0084, 0.0012, 0.0014, 0.0012]
			],
			lower: [
				[0.019, -0.0035, 0.0058, 0.002, 0.0046],
				[0.03, -0.0052, 0.0046, 0.0014, 0.0034],
				[0.0445, -0.0088, 0.0018, 0.0008, 0.0012]
			],
			knob: 0.0056
		},
		eye: { at: [0.0132, 0.0098, -0.0095], size: 0.0042 },
		tail: { at: [-0.103, 0.018], long: 0.04, wide: 0.045, count: 8 },
		wing: {
			shoulder: [0.03, 0.026, -0.055],
			elbow: [0.1, 0.026, -0.068],
			wrist: [0.185, 0.026, -0.08],
			plan: [
				[0, 0.014, -0.07],
				[0.07, 0.026, -0.07],
				[0.155, 0.036, -0.058],
				[0.215, 0.022, -0.04],
				[0.26, 0.0, -0.036],
				[0.285, -0.02, -0.04]
			],
			quills: { count: 9, long: 0.11, wide: 0.02 }
		},
		drape: { tertials: 3, long: 0.075, wide: 0.022, tips: 2, tipLong: 0.06 },
		leg: {
			...{ hip: [0.026, -0.022, 0.018], thigh: 0.07, shank: 0.056 },
			...{ thick: 0.0044, toe: 0.07, foot: 'lobes', trousers: 0.6 }
		}
	},
	coat: {
		base: SLATE,
		body: cootPlaces.body,
		patches: [
			lay([0, 0.7, 0, 1, 0, 1], [0.03, 0.024, 0.009], 0x2b2d30, {
				into: 0x232528,
				seam: 0x393c40,
				rim: 0.12,
				vary: 0.08,
				lift: 0.5
			}),
			lay([0, 0.18, 0, 0.4, 0, 0.44], [0.055, 0.02, 0.018], 0x2a2b2d, {
				seam: 0x4a4d50,
				rim: 0.08,
				lift: 0.7,
				slant: 4
			}),
			lay([0.12, 0.5, 0, 0.44, 0, 0.52], [0.032, 0.024, 0.011], 0x2f3135, {
				seam: 0x41454a,
				rim: 0.1,
				lift: 0.7,
				slant: 8
			}),
			lay([0.66, 1.02, 0, 1, 0, 1], [0.011, 0.0055, 0.0038], 0x1a1b1d, {
				into: 0x121314,
				vary: 0.12,
				lift: 0.35,
				loose: 0.6
			})
		],
		head: {
			rect: cootPlaces.head,
			base: 0x101112,
			patches: [
				lay([0, 1.05, 0, 1, 0, 1], [0.008, 0.0032, 0.0025], 0x121314, {
					vary: 0.18,
					lift: 0.4,
					loose: 0.7
				})
			]
		},
		wing: {
			rect: cootPlaces.wing,
			base: SLATE,
			patches: [
				lay([0, 1, 0.94, 1, 0.94, 1], [0.06, 0.02, 0.015], 0x2a2b2d, {
					behind: true,
					seam: 0x8d8f90,
					rim: 0.05,
					slant: 97,
					lift: 0.7
				}),
				lay([0, 1, 0, 0.6, 0, 0.6], [0.024, 0.02, 0.011], 0x33353a, {
					behind: true,
					slant: 97,
					lift: 0.5
				})
			]
		},
		under: {
			rect: cootPlaces.under,
			base: 0x55585b,
			patches: [
				lay([0, 1, 0, 1, 0, 1], [0.04, 0.02, 0.014], 0x5a5d61, {
					behind: true,
					slant: 97,
					lift: 0.4
				})
			]
		},
		quill: {
			rect: cootPlaces.quill,
			drape: { colour: 0x2f3134, seam: 0x44474b, rim: 0.08 },
			tips: { colour: 0x222325 },
			tail: { colour: 0x1f2022 }
		},
		bill: { colour: 0xf1ece4, tip: 0xe6dfd6, dark: 0xf4f0ea, lower: 0xece5dc },
		eye: { iris: 0x8c1f12, ring: 0x141516 },
		leg: 0x8a8f5a
	},
	gait: {
		...{ stand: 0.118, sit: 0.05, float: 0.027, pitch: 0.1 },
		...{ stride: 0.26, walk: 0.5, swim: 0.32, apart: 0.026, beat: 6, fly: 13 },
		...{ ease: [0.3, 0.72], alert: [0.15, 0.95], swimming: [0.36, 0.7], bob: 0.022, waddle: 0.06 }
	}
};
