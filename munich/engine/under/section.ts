// The cross-section of a tunnel: rails, slab, third rail or overhead bar, cables and walls as
// strips that tunnel.ts draws along the track. Right of the track and over its rails, in metres.
import type { System } from './places';

export type P2 = [number, number];
/** One strip of the section: from corner to corner, right of the track and over its rails. */
export type Strip = {
	points: P2[];
	/** Colour, roughness, metal, grain as in form.ts. */
	colour: [number, number, number];
	rough: number;
	metal?: number;
	grain?: number;
};

/** Half the track gauge (1435 mm) to the middle of the rail's head. */
export const GAUGE = 0.7535;
export const rail = (side: number): Strip[] => {
	const m = side * GAUGE;
	return [
		{
			points: [
				[m - 0.034, -0.012],
				[m - 0.026, 0],
				[m + 0.026, 0],
				[m + 0.034, -0.012]
			],
			...{ colour: [0.56, 0.55, 0.53], rough: 0.24, metal: 1 }
		},
		{
			points: [
				[m - 0.07, -0.16],
				[m - 0.066, -0.145],
				[m - 0.01, -0.12],
				[m - 0.01, -0.045],
				[m - 0.034, -0.035],
				[m - 0.034, -0.012]
			],
			...{ colour: [0.1, 0.055, 0.035], rough: 0.85 }
		},
		{
			points: [
				[m + 0.034, -0.012],
				[m + 0.034, -0.035],
				[m + 0.01, -0.045],
				[m + 0.01, -0.12],
				[m + 0.066, -0.145],
				[m + 0.07, -0.16]
			],
			...{ colour: [0.1, 0.055, 0.035], rough: 0.85 }
		}
	];
};

export const CONCRETE = {
	colour: [0.27, 0.262, 0.245] as [number, number, number],
	rough: 0.92,
	grain: 1
};
const PIPE = { rough: 0.6, grain: 0 };

const round = (x: number, y: number, r: number, sides = 6): P2[] =>
	Array.from({ length: sides + 1 }, (_, i) => {
		const a = -(i / sides) * Math.PI * 2;
		return [x + Math.cos(a) * r, y + Math.sin(a) * r];
	});

/** The U-Bahn's 750 V rail: touched from below, under a pale cover, always away from platforms. */
export const third = (side: number): Strip[] => [
	{
		points: [
			[side * 1.33, 0.1],
			[side * 1.33, 0.215],
			[side * 1.36, 0.235],
			[side * 1.47, 0.235],
			[side * 1.5, 0.2],
			[side * 1.5, 0.06]
		],
		...{ colour: [0.52, 0.46, 0.3], rough: 0.55 }
	},
	{
		points: [
			[side * 1.38, 0.105],
			[side * 1.45, 0.105]
		],
		...{ colour: [0.42, 0.41, 0.4], rough: 0.3, metal: 1 }
	}
];

/** The S-Bahn's 15 kV hang from the roof as a stiff bar. */
export const overhead = (high: number): Strip[] => [
	{
		points: [
			[-0.045, high + 0.11],
			[-0.05, high + 0.03],
			[-0.012, high],
			[0.012, high],
			[0.05, high + 0.03],
			[0.045, high + 0.11]
		],
		...{ colour: [0.5, 0.5, 0.49], rough: 0.42, metal: 0.9 }
	}
];

/** Bars of cables on brackets along both walls. */
const cables = (x: number, side: number): Strip[] =>
	[1.15, 1.24, 1.33, 1.62, 1.72, 2.02].map((y, i) => ({
		points: round(side * (x - 0.09 - (i % 2) * 0.02), y, i === 3 ? 0.055 : 0.032, 5),
		colour: i === 3 ? [0.16, 0.05, 0.03] : [0.02, 0.02, 0.022],
		...PIPE
	}));

const TUBE = 2.72;
/** Middle of the tube over the rails. */
const LIFT = 1.72;
export const SLAB = -0.34;

export function tube(): Strip[] {
	const low = Math.asin((SLAB - LIFT) / TUBE);
	const parts = 18;
	const points = Array.from({ length: parts + 1 }, (_, i): P2 => {
		const a = low + ((Math.PI - 2 * low) * i) / parts;
		return [Math.cos(a) * TUBE, LIFT + Math.sin(a) * TUBE];
	});
	return [
		{ points: points.reverse(), ...CONCRETE },
		...cables(2.6, 1),
		...cables(2.6, -1),
		// The narrow walk along the wall, for whoever has to get out here.
		{
			points: [
				[-2.5, 0.42],
				[-1.72, 0.42],
				[-1.72, SLAB]
			],
			...CONCRETE
		}
	];
}

/** Half of a box for two; `side` is where the twin runs and the posts stand. */
export function box(system: System, side: number, half: number): Strip[] {
	const high = system === 'u' ? 4.1 : 5.1;
	const wall = -side * 2.35;
	const mid = side * half;
	const ceiling: P2[] =
		side > 0
			? [
					[wall, high],
					[mid, high]
				]
			: [
					[mid, high],
					[wall, high]
				];
	const flank: P2[] =
		side > 0
			? [
					[wall, SLAB],
					[wall, high]
				]
			: [
					[wall, high],
					[wall, SLAB]
				];
	return [{ points: ceiling, ...CONCRETE }, { points: flank, ...CONCRETE }, ...cables(2.35, -side)];
}
