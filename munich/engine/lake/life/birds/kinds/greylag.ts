// The greylag goose of the English Garden: grey-brown, every back feather seamed in pale, a neck in
// folds, a heavy pink-orange bill. Length and span are from field guides (76 to 89 cm, 147 to 180
// cm); the cuts were fitted by eye to photographs.
import { PATTERN, lay } from '../coats';
import type { Kind } from '../kinds';

const NECK = 0x6d5c48;
const SEAM = 0xd8c7ab;

export const greylag: Kind = {
	name: 'greylag',
	shape: {
		trunk: [
			[-0.262, 0.036, 0.01, 0.009, 0.01],
			[-0.23, 0.029, 0.038, 0.025, 0.031],
			[-0.17, 0.014, 0.071, 0.052, 0.067],
			[-0.085, 0.002, 0.096, 0.08, 0.096],
			[0.01, 0, 0.104, 0.093, 0.106],
			[0.09, 0.005, 0.098, 0.09, 0.101],
			[0.15, 0.016, 0.081, 0.077, 0.087],
			[0.195, 0.03, 0.06, 0.06, 0.065],
			[0.23, 0.041, 0.046, 0.046, 0.049]
		],
		neck: {
			long: 0.25,
			lean: 0.24,
			slack: 1.05,
			radii: [0.046, 0.0375, 0.033, 0.0295, 0.0275, 0.0265, 0.026]
		},
		fold: { from: 0.02, to: 0.5, edge: [0.36, 0.49], high: 0.008 },
		head: [
			[-0.034, 0.004, 0.004, 0.004, 0.005],
			[-0.027, 0.006, 0.0175, 0.0165, 0.021],
			[-0.011, 0.0095, 0.0232, 0.0232, 0.029],
			[0.008, 0.011, 0.0245, 0.0252, 0.0302],
			[0.026, 0.009, 0.0222, 0.0232, 0.0268],
			[0.041, 0.0045, 0.0182, 0.0198, 0.021],
			[0.05, 0.0015, 0.0152, 0.0172, 0.0162]
		],
		bill: {
			upper: [
				[0.041, 0.0018, 0.0152, 0.0186, 0.0075],
				[0.053, 0.0002, 0.0146, 0.0162, 0.0065],
				[0.068, -0.003, 0.0128, 0.0118, 0.005],
				[0.084, -0.0066, 0.011, 0.0082, 0.004],
				[0.096, -0.0092, 0.0092, 0.0062, 0.0036],
				[0.103, -0.0112, 0.0045, 0.003, 0.003]
			],
			lower: [
				[0.038, -0.0075, 0.0132, 0.003, 0.0098],
				[0.056, -0.0088, 0.0122, 0.0024, 0.0082],
				[0.076, -0.0116, 0.0102, 0.002, 0.0058],
				[0.093, -0.0142, 0.0072, 0.0014, 0.0032]
			]
		},
		eye: { at: [0.0212, 0.0178, -0.0145], size: 0.00531 },
		tail: { at: [-0.245, 0.034], long: 0.13, wide: 0.115, count: 13 },
		wing: {
			shoulder: [0.052, 0.05, -0.125],
			elbow: [0.225, 0.05, -0.155],
			wrist: [0.44, 0.05, -0.185],
			plan: [
				[0, 0.03, -0.155],
				[0.17, 0.055, -0.15],
				[0.385, 0.075, -0.12],
				[0.52, 0.045, -0.085],
				[0.62, 0.0, -0.075],
				[0.68, -0.05, -0.085]
			],
			quills: { count: 10, long: 0.265, wide: 0.036 }
		},
		drape: { tertials: 5, long: 0.235, wide: 0.042, tips: 4, tipLong: 0.2 },
		leg: {
			hip: [0.05, -0.045, 0.012],
			thigh: 0.098,
			shank: 0.08,
			thick: 0.0074,
			toe: 0.08,
			foot: 'web',
			trousers: 0.72
		}
	},
	coat: {
		base: 0x85786a,
		body: { layer: 0, x: 0, y: 0, w: 1, h: 0.8 },
		patches: [
			// White under the tail and round the rump, up to the folded wing.
			lay([0, 0.24, 0.35, 1, 0.55, 1], [0.045, 0.034, 0.016], 0xf1eee7, { vary: 0.04, lift: 0.35 }),
			// Pale belly with a few dark blotches.
			lay([0.2, 0.5, 0.74, 1, 0.8, 1], [0.04, 0.032, 0.016], 0xd9d2c4, {
				...{ into: 0xb09e88, core: 0x5b5047, deep: 0.12, vary: 0.1, lift: 0.35 }
			}),
			// The flanks: barred by their pale tips, and a white line where the wing lies on them.
			lay([0.18, 0.52, 0.42, 0.8, 0.44, 0.86], [0.06, 0.05, 0.021], 0x8f7b65, {
				...{ into: 0x9c8871, seam: 0xd9cdb8, rim: 0.17, core: 0x75634f, deep: 0.45 },
				...{ lift: 0.7, vary: 0.05, slant: -10, square: true, loose: 0.15 }
			}),
			lay([0.14, 0.46, 0.455, 0.485, 0.5, 0.525], [0.05, 0.02, 0.02], 0xeee8dc, {
				lift: 0.4,
				slant: -4
			}),
			lay([0.02, 0.17, 0, 0.36, 0, 0.36], [0.05, 0.036, 0.018], 0x8b8378, {
				...{ seam: 0xb9b1a4, rim: 0.12, lift: 0.4 }
			}),
			// Breast and shoulders, soft and small.
			lay([0.42, 0.7, 0.4, 1, 0.0, 1], [0.03, 0.024, 0.0085], 0x968471, {
				...{ into: 0x8e7b66, seam: 0xac9b86, rim: 0.3, vary: 0.05, lift: 0.14, loose: 0.6 }
			}),
			lay([0.64, 1, 0, 1, 0, 1], [0.06, 0.0082, 0.015], 0x84715b, {
				...{ into: NECK, pattern: PATTERN.furrow, vary: 0.04, lift: 0.24, slant: 8, loose: 0.8 }
			}),
			// The folded wing, from its long feathers up to the small ones at the shoulder: bricks of
			// dark brown, every one with a straight pale edge.
			lay([0.0, 0.17, 0.0, 0.31, 0.0, 0.35], [0.16, 0.036, 0.05], 0x4c3f36, {
				...{ seam: 0xc9baa2, rim: 0.09, lift: 0.8, slant: 4, square: true, loose: 0.15 }
			}),
			lay([0.12, 0.27, 0.18, 0.36, 0.2, 0.4], [0.11, 0.046, 0.036], 0x5f4e40, {
				...{ seam: SEAM, rim: 0.1, lift: 0.85, slant: 5, square: true, loose: 0.12, vary: 0.06 }
			}),
			lay([0.25, 0.42, 0.2, 0.41, 0.2, 0.44], [0.085, 0.05, 0.031], 0x6b5948, {
				...{ seam: SEAM, rim: 0.1, core: 0x57473a, deep: 0.4, lift: 0.8 },
				...{ slant: 6, square: true, loose: 0.12, vary: 0.06 }
			}),
			lay([0.4, 0.5, 0.2, 0.46, 0.18, 0.46], [0.04, 0.034, 0.0145], 0x857260, {
				...{ into: 0x917d69, seam: 0xc7b79f, rim: 0.16, lift: 0.5, square: true, loose: 0.2 }
			}),
			// Shoulder feathers and mantle, over all the others.
			lay([0.14, 0.45, 0, 0.2, 0, 0.25], [0.095, 0.052, 0.034], 0x64523f, {
				...{ seam: 0xcbb999, rim: 0.09, core: 0x4d3f32, deep: 0.45, lift: 0.9 },
				...{ slant: 12, vary: 0.07, square: true, loose: 0.15 }
			}),
			lay([0.42, 0.62, 0, 0.29, 0, 0.34], [0.042, 0.036, 0.0145], 0x77634e, {
				...{ into: 0x8c7760, seam: 0xb09b80, rim: 0.18, lift: 0.4, slant: 10 }
			})
		],
		head: {
			rect: { layer: 0, x: 0, y: 0.8, w: 0.3, h: 0.2 },
			base: 0x8d7963,
			patches: [
				lay([0, 1, 0, 1, 0, 1], [0.011, 0.0036, 0.0028], 0x89755e, {
					into: 0x9b866d,
					vary: 0.07,
					lift: 0.2,
					loose: 0.8
				}),
				// A little white where the bill begins.
				lay([0.9, 1.05, 0.1, 0.9, 0, 0.8], [0.008, 0.004, 0.003], 0xa89b8a, {
					into: 0xcfc6b7,
					lift: 0.3
				})
			]
		},
		wing: {
			rect: { layer: 1, x: 0, y: 0, w: 1, h: 0.5 },
			base: 0x5b534b,
			patches: [
				lay([0, 1, 0.94, 1.0, 0.94, 1.0], [0.12, 0.04, 0.03], 0x3b3632, {
					behind: true,
					seam: 0xb9b0a2,
					rim: 0.07,
					slant: 97,
					lift: 0.8
				}),
				lay([0, 1, 0.5, 0.66, 0.5, 0.66], [0.062, 0.03, 0.03], 0x7c756d, {
					behind: true,
					into: 0x8f8b86,
					seam: 0xe2dccf,
					rim: 0.1,
					slant: 97,
					lift: 0.8
				}),
				lay([0, 1, 0.26, 0.46, 0.26, 0.46], [0.04, 0.028, 0.018], 0x8c867e, {
					behind: true,
					into: 0xaaa9a6,
					seam: 0xcfc8bb,
					rim: 0.1,
					slant: 97,
					lift: 0.6
				}),
				// The pale blue-grey front by which one knows a greylag in the air.
				lay([0, 1, 0, 0.24, 0, 0.24], [0.022, 0.02, 0.01], 0xa9aaa8, {
					behind: true,
					into: 0xbdc0c0,
					vary: 0.05,
					slant: 97,
					lift: 0.4
				})
			]
		},
		under: {
			rect: { layer: 1, x: 0, y: 0.5, w: 1, h: 0.36 },
			base: 0x4a4641,
			patches: [
				lay([0, 1, 0.94, 1, 0.94, 1], [0.12, 0.04, 0.03], 0x4d4843, {
					behind: true,
					seam: 0x8b857c,
					rim: 0.05,
					slant: 97,
					lift: 0.5
				}),
				lay([0, 1, 0.05, 0.5, 0.05, 0.5], [0.045, 0.03, 0.018], 0xa7a8a6, {
					behind: true,
					into: 0x8f9090,
					seam: 0xc9c9c5,
					rim: 0.12,
					slant: 97,
					lift: 0.4
				})
			]
		},
		quill: {
			rect: { layer: 0, x: 0.32, y: 0.8, w: 0.6, h: 0.2 },
			drape: { colour: 0x4f4238, seam: 0xcdbda2, rim: 0.09, core: 0x3b3029, deep: 0.5 },
			tips: { colour: 0x2f2b29, seam: 0x6e675f, rim: 0.04 },
			tail: { colour: 0x6b645b, seam: 0xf4f1ea, rim: 0.2 }
		},
		bill: { colour: 0xe08a52, tip: 0xeadfd4, dark: 0xdf9c74, lower: 0xd88354 },
		eye: { iris: 0x3a2413, ring: 0xd58a5e },
		leg: 0xc98f86
	},
	gait: {
		...{ stand: 0.212, sit: 0.095, float: 0.052, pitch: 0.12 },
		...{ stride: 0.42, walk: 0.55, swim: 0.35, apart: 0.05, beat: 4.2, fly: 16 },
		...{ ease: [0.16, 0.8], alert: [0.06, 0.96], swimming: [0.2, 0.64], bob: 0.012, waddle: 0.09 }
	}
};
