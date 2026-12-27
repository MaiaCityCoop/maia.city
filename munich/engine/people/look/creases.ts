// Where cloth creases, as a tailor would draw it: lines of pull from armpit and crotch, a fan in the
// crook of an elbow and behind a knee, rolls above cuff and shoe, swags over the waist. A crease
// runs from one place to another on the unrolled garment: turns from the front (0.25 is outside,
// 0.5 behind, 0.75 inside) and metres above the ground on a standing body of 1.76 m.
import { between, chance } from '../random';

export type Crease = {
	from: readonly [round: number, y: number];
	to: readonly [round: number, y: number];
	/** Half the width of its ridge and how high it stands, metres. */
	wide: number;
	high: number;
	/** Metres its middle hangs below the straight line. */
	sag?: number;
};
type Place = readonly [round: number, y: number];
type Lay = (seed: number) => Crease[];

/** Several creases from about one place to a row of others, as from a button that pulls. */
function fan(at: Place, near: number, ends: readonly Place[], wide: number, high: number): Lay {
	return (seed) =>
		ends.map(([u, y], i) => {
			const c = (n: number) => chance(seed + i * 7, n) - 0.5;
			const t = ends.length > 1 ? i / (ends.length - 1) - 0.5 : 0;
			return {
				from: [at[0] + c(1) * 0.05, at[1] - t * near + c(2) * 0.008],
				to: [u + c(3) * 0.09, y + c(4) * 0.035],
				wide: wide * (1.2 + c(5) * 0.8),
				high: high * (1.1 + c(6) * 0.8),
				sag: 0.012 + 0.016 * (c(7) + 0.5)
			};
		});
}

/** Rolls that lie around a tube over each other, none of them all the way. */
function rolls(low: number, high: number, count: number, wide: number, deep: number): Lay {
	return (seed) =>
		Array.from({ length: count }, (_, i) => {
			const c = (n: number) => chance(seed + i * 11, n + 20);
			const y = between(low, high, (i + 0.3 + 0.4 * c(1)) / count);
			const [start, long] = [(i * 0.41 + c(2) * 0.3) % 1, between(0.3, 0.62, c(3))];
			const tilt = (c(4) - 0.5) * 0.03;
			return {
				from: [start, y - tilt],
				to: [start + long, y + tilt],
				wide: wide * between(0.85, 1.6, c(5)),
				high: deep * between(0.6, 1.25, c(6)),
				sag: (c(7) - 0.35) * 0.014
			};
		});
}

/** Long lines that change sides on their way down, as on a trouser leg below the knee. */
function zigzag(high: number, low: number, count: number, wide: number, deep: number): Lay {
	return (seed) =>
		Array.from({ length: count }, (_, i) => {
			const c = (n: number) => chance(seed + i * 13, n + 40);
			const y = between(high, low, i / count);
			const way = i % 2 ? 1 : -1;
			const middle = c(1);
			return {
				from: [middle - way * between(0.08, 0.2, c(2)), y],
				to: [
					middle + way * between(0.08, 0.2, c(3)),
					y - ((high - low) / count) * between(0.8, 1.7, c(4))
				],
				wide: wide * between(0.8, 1.7, c(5)),
				high: deep * between(0.5, 1.2, c(6)),
				sag: 0.008 * c(7)
			};
		});
}

/** Flutes that hang straight, wide and soft. */
function hangs(at: readonly number[], high: number, low: number, wide: number, deep: number): Lay {
	return (seed) =>
		at.map((u, i) => {
			const c = (n: number) => chance(seed + i * 17, n + 60) - 0.5;
			return {
				from: [u + c(1) * 0.03, high + c(2) * 0.05],
				to: [u + c(3) * 0.07, low + c(4) * 0.06],
				wide: wide * (1.35 + c(5) * 0.8),
				high: deep * (1 + c(6))
			};
		});
}

const ELBOW = 1.142;
const KNEE = 0.487;
/** Both ways round from a place, further apart the further they get. */
const around = (at: Place, wide: number, spread: number, n: number): Place[] =>
	Array.from({ length: n }, (_, i): Place => {
		const t = n > 1 ? (i / (n - 1)) * 2 - 1 : 0;
		return [at[0] + wide * (1 - 0.25 * t * t), at[1] + spread * t];
	});

const ARMPIT: Lay[] = [
	fan(
		[0.8, 1.355],
		0.04,
		[
			[1.12, 1.25],
			[1.05, 1.17]
		],
		0.012,
		0.0055
	),
	fan(
		[0.7, 1.355],
		0.04,
		[
			[0.4, 1.24],
			[0.46, 1.16]
		],
		0.012,
		0.0055
	)
];
const CROTCH: Lay[] = [
	fan(
		[0.82, 0.81],
		0.05,
		[
			[1.17, 0.875],
			[1.15, 0.8],
			[1.08, 0.7]
		],
		0.012,
		0.005
	),
	fan(
		[0.68, 0.79],
		0.06,
		[
			[0.36, 0.77],
			[0.36, 0.69],
			[0.44, 0.6]
		],
		0.014,
		0.006
	)
];
/** Long soft lines across chest and back, from where the cloth lies on to where it hangs free. */
const drape =
	(ways: readonly (readonly [Place, Place])[], wide: number, high: number): Lay =>
	(seed) =>
		ways.map(([a, b], i) => {
			const c = (n: number) => chance(seed + i * 23, n + 100) - 0.5;
			return {
				from: [a[0] + c(1) * 0.06, a[1] + c(2) * 0.05],
				to: [b[0] + c(3) * 0.09, b[1] + c(4) * 0.07],
				wide: wide * (1.1 + c(5) * 0.8),
				high: high * (1.1 + c(6) * 1.1),
				sag: 0.02 + 0.03 * c(7)
			};
		});
/** The front of a shirt, its sides and its back; what hangs over the belt. */
const SHIRT: Lay[] = [
	fan(
		[0.18, 1.345],
		0.05,
		[
			[0.05, 1.27],
			[0.075, 1.16],
			[0.13, 1.02]
		],
		0.014,
		0.0058
	),
	fan(
		[0.82, 1.345],
		0.05,
		[
			[0.96, 1.25],
			[0.92, 1.14]
		],
		0.015,
		0.0058
	),
	fan(
		[0.32, 1.34],
		0.05,
		[
			[0.42, 1.2],
			[0.38, 1.04]
		],
		0.017,
		0.007
	),
	fan([0.68, 1.34], 0.05, [[0.58, 1.21]], 0.017, 0.007),
	drape(
		[
			[
				[0.92, 1.24],
				[1.1, 0.98]
			],
			[
				[0.88, 1.12],
				[1.02, 0.9]
			],
			[
				[0.1, 1.2],
				[0.95, 0.96]
			],
			[
				[0.58, 1.26],
				[0.4, 0.99]
			],
			[
				[0.62, 1.12],
				[0.5, 0.9]
			],
			[
				[0.42, 1.18],
				[0.56, 0.95]
			]
		],
		0.021,
		0.0062
	),
	hangs([0.07, 0.27, 0.44, 0.6, 0.86], 1.0, 0.8, 0.024, 0.0032)
];
const over = (y: number, high: number, wide: number, deep: number): Lay[] => [
	fan(
		[0.25, y + 0.02],
		high,
		[
			[0.08, y + 0.04],
			[0.12, y - 0.05]
		],
		wide,
		deep
	),
	fan(
		[0.75, y - 0.02],
		high,
		[
			[0.93, y + 0.03],
			[0.9, y - 0.03],
			[0.96, y - 0.08]
		],
		wide,
		deep
	),
	fan(
		[0.27, y - 0.015],
		high,
		[
			[0.44, y + 0.01],
			[0.46, y - 0.06]
		],
		wide,
		deep * 1.2
	),
	fan([0.73, y + 0.03], high, [[0.53, y - 0.02]], wide, deep * 1.2)
];
/** Across the front of somebody who sits or bends. */
const LAP: Lay[] = [
	(seed) =>
		Array.from({ length: 5 }, (_, i): Crease => {
			const c = (n: number) => chance(seed + i * 19, n + 80) - 0.5;
			const y = 0.96 + i * 0.045 + c(1) * 0.02;
			const [wide, shift] = [0.17 + 0.1 * c(2), 0.08 * c(3)];
			return {
				from: [shift - wide, y + 0.02 + 0.03 * c(4)],
				to: [shift + wide, y + 0.02 - 0.03 * c(4)],
				...{ wide: 0.014 * (1 + c(5)), high: 0.0095 * (1 + 0.8 * c(6)), sag: 0.03 }
			};
		})
];

/** What lies where, for each of the shapes a garment takes. */
export const LAYS = {
	shirt: [...SHIRT, ...over(1.08, 0.06, 0.014, 0.005)],
	shirtBent: [...SHIRT.slice(0, 5), ...over(1.06, 0.07, 0.014, 0.006), ...LAP],
	sleeve: [
		...ARMPIT,
		hangs([0.22, 0.4], 1.37, 1.2, 0.016, 0.004),
		fan([0.0, ELBOW], 0.09, around([0, ELBOW], 0.27, 0.075, 2), 0.013, 0.0036),
		fan([0.03, ELBOW - 0.02], 0.09, around([0, ELBOW], -0.27, 0.085, 2), 0.013, 0.0036),
		zigzag(1.08, 0.97, 4, 0.01, 0.0042),
		rolls(0.9, 0.99, 4, 0.009, 0.005)
	],
	sleeveBent: [
		...ARMPIT,
		fan([0.02, ELBOW], 0.045, around([0, ELBOW], 0.36, 0.115, 5), 0.0095, 0.0088),
		fan([-0.02, ELBOW], 0.045, around([0, ELBOW], -0.36, 0.115, 5), 0.0095, 0.0088),
		fan(
			[0.5, ELBOW + 0.03],
			0.03,
			[
				[0.68, 1.3],
				[0.4, 1.3]
			],
			0.013,
			0.0045
		),
		zigzag(1.06, 0.95, 3, 0.011, 0.0045),
		rolls(0.9, 0.96, 3, 0.009, 0.005)
	],
	leg: [
		...CROTCH,
		hangs([0.03, 0.3, 0.6], 0.76, 0.57, 0.02, 0.004),
		fan([0.5, KNEE], 0.06, around([0.5, KNEE], 0.24, 0.05, 3), 0.01, 0.0055),
		fan([0.5, KNEE], 0.06, around([0.5, KNEE], -0.24, 0.05, 3), 0.01, 0.0055),
		zigzag(0.44, 0.19, 6, 0.013, 0.0052),
		rolls(0.07, 0.2, 5, 0.011, 0.0068)
	],
	legBent: [
		fan(
			[0.82, 0.83],
			0.05,
			[
				[1.2, 0.9],
				[1.17, 0.83],
				[1.1, 0.74]
			],
			0.014,
			0.009
		),
		CROTCH[1]!,
		fan([0.5, KNEE], 0.055, around([0.5, KNEE], 0.36, 0.12, 5), 0.0115, 0.0105),
		fan([0.5, KNEE], 0.055, around([0.5, KNEE], -0.36, 0.12, 5), 0.0115, 0.0105),
		fan(
			[0.02, KNEE + 0.05],
			0.03,
			[
				[0.17, 0.72],
				[-0.15, 0.7]
			],
			0.017,
			0.005
		),
		fan(
			[0.0, KNEE - 0.05],
			0.03,
			[
				[0.2, 0.3],
				[-0.2, 0.28]
			],
			0.015,
			0.005
		),
		zigzag(0.32, 0.18, 3, 0.013, 0.005),
		rolls(0.07, 0.18, 4, 0.011, 0.0065)
	]
} as const satisfies Record<string, readonly Lay[]>;
