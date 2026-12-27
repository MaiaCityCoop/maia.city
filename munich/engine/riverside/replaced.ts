// Which plain bodies the houses by the water stand in for. A body is known by where its middle is
// and how big it is, never by its number, because a new bake may number them differently. Small
// sheds and wings that no model builds are not in this list and stay as they are.
import type { Outline } from '../../city/outlines';
import { middleOf, sizeOf } from '../landmarks/replaced';

type Body = readonly [x: number, z: number, squareMetres: number];

export const BODIES: Record<string, readonly Body[]> = {
	'Deutsches Museum': [
		[552, 864, 5022],
		[670, 762, 7445],
		[588, 780, 866],
		[570, 808, 210],
		[581, 839, 700],
		[549, 865, 1609],
		[618, 879, 65],
		[549, 799, 104],
		[569, 907, 549],
		[566, 880, 860],
		[608, 857, 212],
		[518, 825, 461],
		[470, 869, 593],
		[434, 904, 2020],
		[497, 904, 3348],
		[575, 845, 101],
		[485, 851, 139],
		[587, 835, 232],
		[587, 835, 116],
		[539, 845, 791],
		[479, 843, 140],
		[408, 898, 358],
		// Two sheds on the quay that are gone: in May 2025 steps and a lawn lie in their place.
		[360, 935, 271],
		[388, 939, 299]
	],
	'Müllersches Volksbad': [
		[962, 590, 6],
		[962, 551, 43],
		[972, 560, 979],
		[971, 562, 2],
		[944, 542, 55],
		[960, 585, 73],
		[960, 585, 28],
		[950, 554, 52],
		[952, 602, 7],
		[953, 546, 25],
		[976, 551, 2],
		[966, 572, 2],
		[958, 537, 22],
		[953, 547, 257],
		[960, 585, 108],
		[924, 597, 91],
		[953, 547, 234],
		[956, 539, 52],
		[969, 595, 165],
		[924, 597, 19],
		[948, 557, 22],
		[955, 596, 151],
		[972, 588, 72]
	],
	Maximilianeum: [
		[1402, 170, 223],
		[1429, 60, 577],
		[1390, 77, 80],
		[1402, 43, 66],
		[1389, 93, 131],
		[1432, 162, 810],
		[1363, 177, 64],
		[1391, 112, 267],
		[1413, 147, 40],
		[1404, 113, 2310],
		[1398, 58, 165],
		[1371, 148, 38],
		[1423, 137, 113],
		[1428, 95, 33],
		[1372, 142, 74],
		[1377, 128, 132],
		[1393, 72, 39],
		[1368, 162, 164],
		[1451, 98, 818],
		[1431, 108, 116]
	],
	'Haus der Kunst': [[779, -747, 9441]],
	Monopteros: [
		[1153, -1390, 1],
		[1146, -1384, 1],
		[1152, -1384, 1],
		[1149, -1388, 121],
		[1153, -1387, 1],
		[1144, -1386, 1],
		[1149, -1383, 1],
		[1149, -1388, 105],
		[1148, -1393, 1],
		[1145, -1391, 1],
		[1144, -1389, 1],
		[1149, -1388, 102],
		[1151, -1392, 1]
	],
	'Chinesischer Turm': [
		[1236, -1686, 104],
		[1236, -1686, 47],
		[1235, -1686, 273],
		[1236, -1686, 15],
		[1235, -1686, 178]
	]
};

const known = new WeakMap<readonly Outline[], Set<number>>();

/** The bodies one house takes the place of. */
export function bodiesOf(name: string, list: readonly Outline[]): Outline[] {
	const meant = BODIES[name] ?? [];
	return list.filter(({ ring }) => {
		const [x, z] = middleOf(ring);
		const near = meant.filter((b) => Math.hypot(b[0] - x, b[1] - z) < 2.5);
		if (!near.length) return false;
		const size = sizeOf(ring);
		return near.some((b) => Math.abs(b[2] - size) < 2 + b[2] * 0.12);
	});
}

/** Numbers of all plain bodies that must not be drawn once the riverside stands. */
export function replacedHere(list: readonly Outline[]): Set<number> {
	let gone = known.get(list);
	if (!gone) {
		gone = new Set(Object.keys(BODIES).flatMap((name) => bodiesOf(name, list).map((o) => o.i)));
		known.set(list, gone);
	}
	return gone;
}
