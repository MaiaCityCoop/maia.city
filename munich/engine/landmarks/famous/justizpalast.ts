// The Justizpalast on Karlsplatz, 1891-1897 by Friedrich von Thiersch: four wings around two
// courts, a bow towards the square, and in the middle a dome of iron and glass, 66 m to its ball.
// The frame of the house: x runs along it to the south-east, towards the square, z to the
// south-west, towards Prielmayerstrasse; its middle lies at MIDDLE. The parts are put together
// after written descriptions and an air photograph: heights between the ground and the dome's
// crown are reckoned from its published 66 m and the 16.4 m of the lantern.
import type { Clay, V2 } from '../kit/clay';
import { gable, rectangle } from '../kit/shapes';
import { skin } from '../kit/skins';
import type { Model } from '../models/model';
import { square } from '../patch';
import type { Famous } from './index';
import { crown } from './justiz-dome';
import { court, LEVEL } from './justiz-fronts';
import { showFront } from './justiz-show';
import { deck } from './kit-justiz';
import { beside, corner, flank, north, south, west, wing } from './justiz-sides';

const MIDDLE: V2 = [-805, -343];
const TURN = 0.44138;
export const COPPER = skin('copper', 0x92ab9e);
const GUTTER = skin('plain', 0x7d8a80);

/** The two ways into the courts, as wide and as high as the passages on the map. */
const GATES = [
	{ street: { x: 21.9, w: 2.84, h: 3.6 }, yard: { x: 1.9, w: 2.84, h: 3.6 } },
	{ street: { x: 19.9, w: 3.49, h: 2.3 }, yard: { x: 18.4, w: 3.49, h: 2.3 } }
] as const;

/** The outside in order, each stretch with its look; it ends where the next one begins. */
const OUTSIDE: readonly (readonly [from: V2, look: (c: Clay, w: number) => void])[] = [
	[[-70, 40.8], corner],
	[[-53.8, 40.8], flank(0)],
	[[-53.8, 29.6], wing(9)],
	[[-15.8, 29.6], wing(1)],
	[[-15.8, 33.4], south],
	[[16.3, 33.4], wing(1)],
	[[16.3, 28.8], wing(9)],
	[[54.4, 28.8], flank(1)],
	[[54.4, 39.9], corner],
	[[70, 39.9], beside(0)],
	[[69.6, 11], showFront],
	[[69.6, -15], beside(1)],
	[[69, -41.8], corner],
	[[52.6, -41.8], flank(0)],
	[[52.6, -30], wing(9, GATES[0].street)],
	[[13.9, -30], wing(1)],
	[[13.9, -36], north],
	[[-16.8, -36], wing(1)],
	[[-16.8, -29.4], wing(9, GATES[1].street)],
	[[-56.7, -29.4], flank(1)],
	[[-56.7, -39.8], corner],
	[[-70, -39.8], west]
];
/** The two courts, walked so that their walls look into them. */
const COURTS = [
	{ x: [28.9, 54], z: [-15.6, 12.6], gate: GATES[0].yard },
	{ x: [-55, -28.9], z: [-15, 14.6], gate: GATES[1].yard }
] as const;

function walls(c: Clay): void {
	OUTSIDE.forEach(([a, look], i) => {
		c.along(a, OUTSIDE[(i + 1) % OUTSIDE.length]![0], 0, (w) => look(c, w));
	});
	for (const { x, z, gate } of COURTS) {
		const ring: V2[] = [
			[x[0], z[1]],
			[x[0], z[0]],
			[x[1], z[0]],
			[x[1], z[1]]
		];
		ring.forEach((a, i) => {
			const way = i === 1 ? gate : undefined;
			c.along(a, ring[(i + 1) % 4]!, 0, (w) => court(c, w, Math.round(w / 4.4), way));
		});
	}
}

/** Low hipped roofs of green copper over all four wings, their valleys where they meet. */
function roofs(c: Clay): void {
	const y = LEVEL.eaves + 0.1;
	const how = { hips: [7, 7] as [number, number], over: 0.1 };
	const rise = 5.4;
	if (c.detail) {
		// The gutters and the flat ground behind the balustrades.
		const yards = COURTS.map(({ x, z }) =>
			rectangle(x[1] - x[0], z[1] - z[0], (x[0] + x[1]) / 2, (z[0] + z[1]) / 2)
		);
		deck(c, [OUTSIDE.map(([a]) => a), ...yards], LEVEL.eaves + 0.04, GUTTER);
	}
	gable(c, [-69, -29.9, 53, -14.8], y, rise, COPPER, how);
	gable(c, [-69, 12.4, 53, 29.4], y, rise, COPPER, how);
	c.at(0, 0, 0, Math.PI / 2, () => {
		gable(c, [-39.4, 54.8, 40.4, 69.8], y, rise, COPPER, how);
		gable(c, [-41.4, -69.4, -14.4, -53.6], y, rise, COPPER, how);
		gable(c, [10.6, -69.4, 39.6, -53.6], y, rise, COPPER, how);
	});
}

export const justizpalast: Famous = {
	model: {
		name: 'Justizpalast',
		at: MIDDLE,
		reach: 82,
		near: 110,
		make(c, ground) {
			const y = ground(-740, -345);
			c.flood = { ground: y, reach: 40, level: 0.8 };
			c.at(MIDDLE[0], y, MIDDLE[1], TURN, () => {
				walls(c);
				roofs(c);
				crown(c, COPPER);
			});
		}
	} satisfies Model,
	patch: { name: 'Justizpalast', ring: square(-805, -343.4, 6), least: 5000 },
	tips: [{ metres: 67, x: -805, z: -343.5, within: 6 }]
};
