// The brand's star as places to stand: the 27 dots of assets/mark.svg around its centre, each as
// x, y and radius (gates/brand-motion.test.ts holds the two together).
export type Spot = readonly [x: number, y: number, r: number];

const ARM = [
	[118, 30],
	[166, 27],
	[211, 23],
	[250, 19]
] as const;
const quarters = [
	[1, 0],
	[0, 1],
	[-1, 0],
	[0, -1]
] as const;

export const STAR: readonly Spot[] = [
	[0, 0, 30],
	...[0, 1, 2, 3, 4, 5].map((i): Spot => {
		const a = Math.PI / 6 + (i * Math.PI) / 3;
		return [56 * Math.cos(a), 56 * Math.sin(a), 25];
	}),
	...quarters.flatMap(([x, y]) => ARM.map(([d, r]): Spot => [x * d, y * d, r])),
	...([-1, 1] as const).flatMap((x) =>
		([-1, 1] as const).map((y): Spot => [x * 106.1, y * 106.1, 21])
	)
];
/** The radius of the disc the star sits on. */
export const DISC = 316;
