// Where the walk north of the Ludwigsbrücke lies, told as lines from row to row down the river:
// between which places the ground is this folder's own, and where the old high bank of the Isar
// rises from the flat land by the water up to the streets of Bogenhausen and Haidhausen.
import type { Pt } from '../../../city/geo';
import { type Kind, kindOf } from '../../ground/kinds';

/** z, then x of the walk's west and east border. Both run along the middle of streets or behind the
 * last fence, so that nobody sees where one ground ends and the next begins. */
type Row = readonly [z: number, west: number, east: number];
export const HOME: readonly Row[] = [
	[640, 705, 1040],
	[540, 738, 1100],
	[500, 758, 1160],
	[440, 788, 1205],
	[400, 812, 1262],
	[340, 850, 1400],
	[300, 878, 1420],
	[240, 925, 1440],
	[200, 948, 1520],
	[140, 972, 1550],
	[100, 998, 1570],
	[40, 1030, 1585],
	[0, 1062, 1588],
	[-60, 1138, 1605],
	[-100, 1184, 1622],
	[-160, 1238, 1655],
	[-200, 1283, 1672],
	[-260, 1324, 1692],
	[-300, 1345, 1700],
	[-360, 1370, 1704],
	[-460, 1403, 1706],
	[-560, 1437, 1706],
	[-660, 1450, 1706],
	[-760, 1468, 1706],
	[-860, 1480, 1712],
	[-940, 1495, 1745],
	[-1000, 1505, 1800],
	[-1080, 1508, 1872],
	[-1135, 1512, 1898],
	[-1200, 1560, 1905],
	[-1300, 1632, 1900],
	[-1340, 1655, 1830],
	[-1400, 1690, 1850],
	[-1500, 1745, 1912],
	[-1600, 1800, 1980],
	[-1700, 1845, 2031],
	[-1800, 1888, 2094],
	[-1900, 1935, 2156],
	[-2000, 1985, 2245],
	[-2080, 2025, 2320],
	[-2200, 2085, 2375],
	[-2300, 2128, 2406],
	[-2400, 2172, 2455],
	[-2500, 2255, 2512],
	[-2560, 2290, 2556]
];

/** z, then x of the river's east bank, of the foot of the high bank and of its crest. Springs come
 * out at the foot, which is why the ponds of the park all lie on that line. */
type Rise = readonly [z: number, water: number, foot: number, crest: number];
export const SLOPE: readonly Rise[] = [
	[620, 925, 1045, 1064],
	[500, 958, 1085, 1112],
	[430, 1000, 1116, 1146],
	[370, 1036, 1134, 1166],
	[290, 1118, 1174, 1210],
	[230, 1168, 1215, 1252],
	[150, 1217, 1268, 1310],
	[100, 1248, 1300, 1334],
	[40, 1281, 1345, 1385],
	[0, 1296, 1400, 1440],
	[-50, 1311, 1445, 1490],
	[-130, 1350, 1512, 1556],
	[-190, 1388, 1562, 1606],
	[-260, 1425, 1586, 1628],
	[-340, 1457, 1590, 1632],
	[-450, 1493, 1562, 1592],
	[-560, 1524, 1582, 1622],
	[-650, 1545, 1594, 1634],
	[-750, 1562, 1598, 1640],
	[-850, 1578, 1612, 1656],
	[-940, 1593, 1650, 1696],
	[-1000, 1602, 1690, 1738],
	[-1100, 1638, 1768, 1818],
	[-1180, 1669, 1826, 1880],
	[-1260, 1712, 1880, 1935]
];
/** Springs in the high bank: their ponds keep the height the map gives them, and the slope around
 * them lies back. x, z. */
export const PONDS: readonly Pt[] = [
	[1551, -194],
	[1577, -226]
];
/** Ground somebody has levelled: around `at`, half as long and as wide as `half`, its long side
 * turned from east by `turn`, at one height; it runs out into the land over `soft` metres. */
export type Level = { at: Pt; half: Pt; turn: number; high: number; soft: number };
/** The Friedensengel, 1899: the middle of its column, the turn of its front (clockwise from above, as
 * the moulds of the landmarks count), and the height of the two terraces before it. */
export const ANGEL = {
	at: [1599.7, -438.5] as Pt,
	turn: 1.883,
	upper: -8.5,
	lower: -14
} as const;
/** A point of the monument's own frame: `x` along its front to the south, `out` towards the river. */
export const fromAngel = (x: number, out: number): Pt => {
	const [c, s] = [Math.cos(ANGEL.turn), Math.sin(ANGEL.turn)];
	return [ANGEL.at[0] + c * x - s * out, ANGEL.at[1] + s * x + c * out];
};
export const LEVELS: readonly Level[] = [
	{ at: fromAngel(0, 44), half: [98, 27], turn: ANGEL.turn, high: ANGEL.lower, soft: 5 },
	{ at: fromAngel(0, -1), half: [22, 13.4], turn: ANGEL.turn, high: ANGEL.upper, soft: 2.4 }
];
/** Trodden places without grass: the beer garden in front of the Muffathalle, under its chestnuts. */
export const GARDEN: readonly Pt[] = [
	[1008.5, 517],
	[1034, 527.5],
	[1020.5, 548],
	[1003.5, 524.5]
];
/** Metres to the edge of a ring that turns clockwise on the map, negative inside. */
export function toRing(ring: readonly Pt[], x: number, z: number): number {
	let out = -Infinity;
	ring.forEach(([ax, az], i) => {
		const [bx, bz] = ring[(i + 1) % ring.length]!;
		const [dx, dz] = [bx - ax, bz - az];
		out = Math.max(out, ((x - ax) * dz - (z - az) * dx) / Math.hypot(dx, dz));
	});
	return out;
}
/** Metres to the ground the Friedensengel and its stairs or the basin of its fountain stand on. */
export function toAngel(x: number, z: number): number {
	const [dx, dz] = [x - ANGEL.at[0], z - ANGEL.at[1]];
	const [c, s] = [Math.cos(ANGEL.turn), Math.sin(ANGEL.turn)];
	const [u, out] = [c * dx + s * dz, c * dz - s * dx];
	return Math.min(
		Math.max(Math.abs(u) - 20, Math.abs(out - 5) - 17),
		Math.hypot(u, out - 45.6) - 10.4
	);
}
/** Metres to the nearest trodden place, negative on it. */
export const toTrodden = (x: number, z: number): number =>
	Math.min(toRing(GARDEN, x, z), toAngel(x, z));
/** Metres behind the crest at which the land has reached the height the map tells for the streets. */
export const BEHIND = 70;

/** Reads a table of rows that run from south to north; its ends go on for ever. */
export function between<T extends readonly number[]>(rows: readonly T[], z: number): number[] {
	const last = rows.length - 1;
	if (z >= rows[0]![0]!) return [...rows[0]!];
	if (z <= rows[last]![0]!) return [...rows[last]!];
	let i = 1;
	while (rows[i]![0]! > z) i++;
	const [a, b] = [rows[i - 1]!, rows[i]!];
	const t = (a[0]! - z) / (a[0]! - b[0]!);
	return a.map((v, k) => v + (b[k]! - v) * t);
}

const FIRST = HOME[0]![0];
const LAST = HOME.at(-1)![0];
/** Whether the ground here is the walk's own; `less` metres nearer to its middle. */
export function atWalk(x: number, z: number, less = 0): boolean {
	if (z > FIRST - less || z < LAST) return false;
	const [, west, east] = between(HOME, z);
	return x > west! + less && x < east! - less;
}

/** Metres down the river of one stretch, five tiles of the sheet: a small city lays the walk's ground
 * stretch by stretch, those near the eye alone (sites.ts). Every other one lays all of it at once. */
export const STRETCH = 320;
export const STRETCHES = Math.ceil((FIRST - LAST) / STRETCH);
/** Where one begins in the north and ends in the south. */
export const stretchOf = (k: number): readonly [north: number, south: number] => [
	LAST + k * STRETCH,
	Math.min(LAST + (k + 1) * STRETCH, FIRST)
];
/** All of them, one bit for each. */
export const WHOLE = 2 ** STRETCHES - 1;

/** The kinds of the city's ground that make room for the walk's own. */
export const GIVEN = ['grass', 'wood', 'gravel', 'trail', 'sand'] as const satisfies Kind[];

/** Islands the map leaves blank: their ground would be drawn as paving, but gravel and lawn lie
 * there under high trees. Rings of x, z. */
export const BLANK: readonly { name: string; ring: readonly Pt[] }[] = [
	{
		name: 'Praterinsel',
		ring: [
			[948, 330],
			[960, 250],
			[1010, 150],
			[1075, 62],
			[1130, -5],
			[1200, -70],
			[1262, -125],
			[1290, -130],
			[1262, -20],
			[1230, 40],
			[1195, 105],
			[1130, 190],
			[1060, 290],
			[1000, 335]
		]
	}
];

const f = (v: number) => v.toFixed(1);
const list = (rows: readonly (readonly number[])[], kind: string) =>
	`${kind}[${rows.length}](${rows.map((r) => `${kind}(${r.map(f).join(', ')})`).join(', ')})`;
const ISLE = BLANK[0]!.ring;
/** A bit for every stretch whose own ground is drawn; elsewhere the city's lies there as mapped. */
export const walkSeam = { uWalkThere: { value: 0 } };
/** For the city's ground: whether the walk brings its own instead of a kind of ground here. */
export const WALK_GLSL = /* glsl */ `
uniform int uWalkThere;
const vec3 walkHome[${HOME.length}] = ${list(HOME, 'vec3')};
const vec2 walkIsle[${ISLE.length}] = ${list(ISLE, 'vec2')};
bool onIsle(vec2 at) {
	bool hit = false;
	for (int i = 0, j = ${ISLE.length - 1}; i < ${ISLE.length}; j = i++) {
		vec2 a = walkIsle[i], b = walkIsle[j];
		if ((a.y > at.y) != (b.y > at.y) && at.x < (b.x - a.x) * (at.y - a.y) / (b.y - a.y) + a.x) hit = !hit;
	}
	return hit;
}
bool atWalk(vec2 at) {
	if (at.x < 700.0 || at.y > ${f(FIRST)} || at.y < ${f(LAST)}) return false;
	for (int i = 1; i < ${HOME.length}; i++) {
		vec3 b = walkHome[i];
		if (b.x > at.y) continue;
		vec3 a = walkHome[i - 1];
		vec3 here = mix(a, b, (a.x - at.y) / (a.x - b.x));
		return at.x > here.y && at.x < here.z;
	}
	return false;
}
bool walkBrings(int kind, vec2 at) {
	int stretch = clamp(int((at.y - ${f(LAST)}) / ${f(STRETCH)}), 0, ${STRETCHES - 1});
	if ((uWalkThere >> stretch & 1) == 0) return false;
	if (${GIVEN.map((k) => `kind == ${kindOf(k)}`).join(' || ')}) return atWalk(at);
	return kind == ${kindOf('pavement')} && onIsle(at);
}
`;
