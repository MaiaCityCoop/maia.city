// The university on Geschwister-Scholl-Platz, 1835-1840 by Friedrich von Gärtner: three wings
// around a square on Ludwigstrasse, light walls with round arches, and nine arches into the hall.
// Behind them the house of 1909 with the dome over its court of light. Metres to the north along
// the street from the middle of the square's street side (x), and out over the street (z).
import type { Clay, V2 } from '../kit/clay';
import {
	box,
	cap,
	cornice,
	gable,
	lathe,
	ledge,
	moulding,
	polygon,
	prism,
	rectangle
} from '../kit/shapes';
import { PANES, skin } from '../kit/skins';
import type { HeightAt } from '../../../city/height';
import type { Famous } from '.';
import { type Bow, type Fill, pierced, rank } from './kit-ludwig';
import { court, end, side } from './universitaet-front';
import { saltOffice } from './universitaet-south';

const WALL = skin('plaster', 0xded3b9);
const TRIM = skin('plain', 0xe2dac6);
const ROOF = skin('tiles', 0x9b6552);
const SHEET = skin('copper', 0x7b8d94);
const GLASS = { ...PANES, tint: [0.45, 0.28, 0.11] as const };

const STREET: [V2, V2] = [
	[395, -1414.3],
	[438, -1548.2]
];
const MID = 70.3;
export const TOP = 20.5;
/** The square: its south and north side, the back of it, and how deep the wings are. */
const [SOUTH, NORTH, BACK, DEEP] = [-70.4, 53.8, -41.7, 16.5];

/** What was built behind Gärtner's house: outlines from the map, walked so that they look out. */
const HALL: V2[] = [
	[2, -58.1],
	[3.2, -69.1],
	[3.4, -74.9],
	[15.9, -73.9],
	[20, -120.5],
	[21.7, -138.5],
	[-2.2, -140.8],
	[-25.8, -143],
	[-26.7, -128.9],
	[-31.7, -77.8],
	[-18.3, -76.7],
	[-19.9, -58.1]
];
const YARD: V2[] = [
	[-69.4, -58.1],
	[-69.4, -85],
	[-88.4, -85],
	[-88.4, -19.4]
];

const line = (w: number): V2[] => [
	[0, 0],
	[w, 0]
];

/** A wall behind the front: plain rows of windows. */
function plain(c: Clay, w: number, seen = true): void {
	const n = c.detail || seen ? Math.max(Math.round(w / 4.8), 0) : 0;
	const holes: (Bow & { fill?: Fill })[] = c.detail
		? [2.2, 8.9, 15].flatMap((y, k) => rank(n, 0, w, { y, w: 1.9, h: [3.6, 3.8, 3.2][k]! }))
		: rank(n, 0, w, { y: 2.2, w: 1.9, h: 16 });
	pierced(c, [0, -1.5, w, TOP], w < 3 ? [] : holes, WALL, {
		...{ glass: GLASS, whole: true, floors: 3, deep: 0.35, flat: true }
	});
	moulding(c, line(w), TOP - 1, (c.detail ? cornice : ledge)(0.7, 1), TRIM, false);
	if (c.detail) moulding(c, line(w), 7.3, ledge(0.2, 0.4), TRIM, false);
}

function wings(c: Clay): void {
	const [s, n] = [SOUTH - DEEP, NORTH + DEEP];
	c.along([s, 0], [SOUTH, 0], 0, (w) => end(c, w));
	c.along([SOUTH, 0], [SOUTH, BACK], 0, (w) => side(c, w));
	c.along([SOUTH, BACK], [NORTH, BACK], 0, (w) => court(c, w));
	c.along([NORTH, BACK], [NORTH, 0], 0, (w) => side(c, w));
	c.along([NORTH, 0], [n, 0], 0, (w) => end(c, w));
	c.along([n, 0], [n, BACK - DEEP], 0, (w) => plain(c, w));
	c.along([n, BACK - DEEP], [2, BACK - DEEP], 0, (w) => plain(c, w));
	c.along([-19.9, BACK - DEEP], [-69.4, BACK - DEEP], 0, (w) => plain(c, w));
	const [y, rise] = [TOP + 0.4, 4.6];
	gable(c, [s, BACK - DEEP, n, BACK], y, rise, ROOF, { hips: [8.2, 8.2], over: 0.7 });
	const run = (x: number, w: number, back: number, hip = 0) =>
		c.at(0, 0, 0, Math.PI / 2, () =>
			gable(c, [back, -x - w, 0, -x], y, rise, ROOF, { hips: [hip, 8.2], over: 0.7 })
		);
	run(NORTH, DEEP, BACK - 8);
	run(s - 1, DEEP + 2, YARD[2]![1], 8.2);
	// A small copper lantern rides on the long south roof.
	box(c, [SOUTH - DEEP / 2, y + rise - 0.8, -72], [3, 2.6, 3], SHEET, 'down');
	prism(c, rectangle(3.6, 3.6, SOUTH - DEEP / 2, -72), y + rise + 1.8, y + rise + 3.6, SHEET, {
		taper: 0
	});
}

function behind(c: Clay): void {
	HALL.forEach((a, i) => {
		if (i < HALL.length - 1) c.along(a, HALL[i + 1]!, 0, (w) => plain(c, w));
	});
	YARD.forEach((a, i) => {
		if (i < YARD.length - 1) c.along(a, YARD[i + 1]!, 0, (w) => plain(c, w, false));
	});
	cap(c, [HALL[3]!, HALL[4]!, HALL[5]!, HALL[6]!, HALL[7]!, HALL[8]!, HALL[9]!], TOP, SHEET);
	cap(c, [HALL[0]!, HALL[1]!, HALL[2]!, HALL[10]!, HALL[11]!], TOP, SHEET);
	c.at(-7.7, 0, -83.9, 0, () => lichthof(c));
}

/** The glass dome of the hall behind the arches, over a low round drum. */
function lichthof(c: Clay): void {
	const drum = polygon(c.detail ? 20 : 6, 6.3);
	const y = 27.4;
	prism(c, drum, TOP - 0.5, y, WALL);
	if (c.detail) moulding(c, drum, y - 0.5, cornice(0.4, 0.6), TRIM);
	const dome: V2[] = [
		[6.35, y],
		[6, y + 1.3],
		[5, y + 2.7],
		[3.3, y + 3.8],
		[1.5, y + 4.3],
		[0, y + 4.4]
	];
	lathe(c, c.detail ? dome : dome.filter((_, i) => i !== 1 && i !== 4), SHEET, {
		sides: c.detail ? 20 : 6
	});
}

/** Moulds in the frame of the square: both houses stand on its ground and in its light. */
function onStreet(c: Clay, ground: HeightAt, make: () => void): void {
	const y = ground(372, -1487);
	c.flood = { ground: y, reach: 30, level: 0.6 };
	c.along(...STREET, y, () => c.at(MID, 0, 0, 0, make));
}

export const universitaet: Famous = {
	model: {
		name: 'Universität',
		at: [366, -1488],
		reach: 96,
		near: 90,
		make: (c, ground) =>
			onStreet(c, ground, () => {
				wings(c);
				behind(c);
			})
	},
	// A house of its own down the street, though the map draws it as one with the university.
	beside: {
		name: 'Universität, salt office',
		at: [374, -1376],
		reach: 31,
		near: 90,
		make: (c, ground) => onStreet(c, ground, () => saltOffice(c, -141, SOUTH - DEEP))
	},
	patch: {
		name: 'Universität',
		ring: [
			[318, -1512],
			[395, -1540],
			[405, -1540],
			[405, -1525],
			[345, -1490],
			[345, -1445],
			[380, -1390],
			[378, -1380],
			[365, -1380],
			[330, -1438],
			[330, -1450],
			[318, -1495]
		],
		// The dome over the court of light is a body of its own on the map, only 81 m² large. It stays
		// out of this: the bake drops the whole main building as soon as a part of it is taken. The
		// model's own dome is a little larger and hides it.
		least: 100
	}
};
