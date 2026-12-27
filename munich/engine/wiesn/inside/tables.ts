// Rows of tables in every part of a hall that is no aisle: on the ground, in the boxes under the
// balconies, on these, and on the gallery over the kitchens.
import {
	AISLE,
	type Area,
	type Band,
	BENCH,
	type Box,
	FLOOR,
	GALLERY,
	GAP,
	type Hall,
	SET,
	type Stair,
	TABLE,
	type Table,
	type Zone
} from './measure';

export type Frame = Pick<Hall, 'half' | 'nave' | 'edge' | 'ribs' | 'room' | 'look'>;
/** Half the width of the aisle in the middle. */
export const MIDDLE = 1.15;
const EACH = TABLE.long + 0.04;

/** Chance from numbers, the same on every machine. */
export function luck(a: number, b: number, c = 0): number {
	let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647);
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	h = Math.imul(h ^ (h >>> 16), 2246822519);
	return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** x from the middle outwards to either side, as an area has it. */
export const across = (side: number, a: number, b: number) => ({
	x0: Math.min(side * a, side * b),
	x1: Math.max(side * a, side * b)
});

/** Where the rows are cut by an aisle across: before and behind the band, and half way. */
export function crossings({ room, ribs }: Frame, band: Band): number[] {
	const [front, back] = [room.z1 - AISLE.front, room.z0 + AISLE.back];
	const far = band.z - band.pit < back + 6;
	const z = far ? (front + back) / 2 : band.z;
	// In the middle between two ribs, so that no column stands in the way.
	const bay = -ribs[1]!;
	const between = (at: number) => (Math.floor(at / bay) + 0.5) * bay;
	const across = far ? [z] : [(front + z) / 2, z, (back + z) / 2];
	return [front, ...across.map(between), back].sort((p, q) => q - p);
}

/** Rows between two lines, evenly spread, at least `pitch` apart: the middles of their tables. */
function rowsIn(from: number, to: number, pitch: number): number[] {
	const n = Math.floor((to - from - 2 * SET - 0.04) / pitch) + 1;
	if (to - from < 2 * SET) return [];
	const each = n > 1 ? (to - from - 2 * SET - 0.04) / (n - 1) : 0;
	const first = n > 1 ? from + SET + 0.02 : (from + to) / 2;
	return Array.from({ length: n }, (_, i) => first + i * each);
}
/** Middles of the tables of one row, end to end, in the middle of their stretch. */
function endToEnd(from: number, to: number): number[] {
	const n = Math.floor((to - from + 0.03) / EACH);
	return Array.from({ length: n }, (_, i) => (from + to) / 2 + (i - (n - 1) / 2) * EACH);
}
/** The same in twos and threes, with gaps to walk through between them. */
function inPairs(from: number, to: number): number[] {
	const long = to - from;
	const fits = (n: number, groups: number) => n * EACH + (groups - 1) * GAP <= long + 0.01;
	let n = 1;
	while (fits(n + 1, Math.ceil((n + 1) / 3))) n++;
	let groups = Math.ceil(n / 3);
	while (groups < Math.ceil(n / 2) && fits(n, groups + 1)) groups++;
	const gap = groups > 1 ? (long - n * EACH) / (groups - 1) : 0;
	const start = groups > 1 ? from : from + (long - n * EACH) / 2;
	return Array.from({ length: n }, (_, i) => {
		const group = Math.floor((i * groups) / n);
		return start + (i + 0.5) * EACH + group * gap;
	});
}

type Rows = {
	at: Area;
	pitch: number;
	y: number;
	zone: Zone;
	along?: boolean;
	pairs?: boolean;
	/** At which ends of a row there is an aisle. */
	open?: readonly (-1 | 1)[];
	/** Where no table may stand: its middle and half its ground. */
	taken?: (x: number, z: number, hx: number, hz: number) => boolean;
};

function fill(out: Table[], { at, pitch, y, zone, ...o }: Rows): void {
	const { along = false, pairs = along, open = [-1, 1], taken } = o;
	const [u0, u1, v0, v1] = along ? [at.z0, at.z1, at.x0, at.x1] : [at.x0, at.x1, at.z0, at.z1];
	const line = pairs ? inPairs(u0, u1) : endToEnd(u0, u1);
	const half = TABLE.long / 2;
	const gone = (u: number, v: number) =>
		!!taken && (along ? taken(v, u, SET, half) : taken(u, v, half, SET));
	for (const v of rowsIn(v0, v1, pitch))
		for (const u of line) {
			if (gone(u, v)) continue;
			// Where a table is missing beside this one there is room to come from.
			const ends = ([-1, 1] as const).filter((d) => {
				const next = line.find((q) => Math.abs(q - u - d * EACH) < 0.05);
				if (next !== undefined) return gone(next, v);
				const last = d < 0 ? u === line[0] : u === line[line.length - 1];
				return !last || open.includes(d);
			});
			const [x, z] = along ? [v, u] : [u, v];
			const per = luck(out.length, Math.round(z * 10), 7) < 0.6 ? 5 : 4;
			out.push({ x, y, z, along, zone, per, ends, n: out.length });
		}
}

/** The ground floor between the balconies: blocks of rows between the aisles. */
function onGround(f: Frame, band: Band, out: Table[], fences: Area[]): void {
	const { look, nave, edge } = f;
	const cuts = crossings(f, band);
	const taken = (x: number, z: number, hx: number, hz: number) => {
		const dx = Math.max(Math.abs(x) - hx, 0);
		const dz = Math.max(Math.abs(z - band.z) - hz, 0);
		const steps = z < band.z && z + hz > band.steps.foot - 1.6 && Math.abs(x) - hx < 1.9;
		return Math.hypot(dx, dz) < band.pit || steps;
	};
	const outer = edge - AISLE.side;
	const inner = nave - 0.25 - AISLE.column;
	// Beside the columns the rows keep to the outer side, so that one passes on both sides of them.
	const n = Math.floor((outer - nave - 0.3) / EACH);
	const start = look.along ? nave + 0.35 : Math.max(outer - n * EACH, nave + 0.88);
	const end = look.along ? outer - 0.1 : start + n * EACH;
	for (let i = 1; i < cuts.length; i++) {
		const z0 = cuts[i]! + (i < cuts.length - 1 ? AISLE.cross / 2 : 0);
		const z1 = cuts[i - 1]! - (i > 1 ? AISLE.cross / 2 : 0);
		const rows = { pitch: look.pitch, y: FLOOR, along: look.along, taken };
		for (const side of [-1, 1]) {
			fill(out, { ...rows, at: { ...across(side, MIDDLE, inner), z0, z1 }, zone: 'nave' });
			fill(out, { ...rows, at: { ...across(side, start, end), z0, z1 }, zone: 'aisle' });
		}
	}
	if (!look.along) return;
	// Behind the last bench a low wall of boards; the waitresses walk on its other side.
	const last = Math.max(...out.filter((t) => t.zone === 'aisle').map((t) => t.x));
	for (const t of out)
		if (t.zone === 'aisle' && Math.abs(Math.abs(t.x) - last) < 0.05) {
			const by = across(Math.sign(t.x), last + SET + 0.03, last + SET + 0.09);
			fences.push({ ...by, z0: t.z - BENCH.long / 2 - 0.02, z1: t.z + BENCH.long / 2 + 0.02 });
		}
}

/** On the balconies one row of tables at the rail, one at the wall, and the way between them; on
 * the gallery three rows in pairs, and the way behind them. */
function upstairs(f: Frame, stairs: readonly Stair[], out: Table[]): void {
	const { look, edge, half, room } = f;
	const [front, back] = [stairs[0]!, stairs[3]!];
	const [z0, z1] = [room.z0 + 0.9, front.head - 1.6];
	const rows = { pitch: look.pitch, y: GALLERY.y, zone: 'balcony' } as const;
	for (const side of [-1, 1] as const) {
		const rail = { ...across(side, edge + 0.2, edge + 2.45), z0, z1 };
		const wall = { ...across(side, edge + 2.45 + GALLERY.gang, half - 0.1), z0, z1 };
		fill(out, { ...rows, at: rail, open: [side] });
		fill(out, { ...rows, at: wall, open: [side > 0 ? -1 : 1] });
	}
	const wide = back.x0 - GAP;
	const at = { x0: -wide, x1: wide, z0: room.z0 - 5.25, z1: room.z0 - 0.15 };
	fill(out, { ...rows, zone: 'gallery', at, pairs: true, pitch: 1.72 });
}

export function tablesOf(f: Frame, band: Band, boxes: readonly Box[], stairs: readonly Stair[]) {
	const tables: Table[] = [];
	const fences: Area[] = [];
	const { look, edge, half } = f;
	onGround(f, band, tables, fences);
	for (const { side, z0, z1 } of boxes) {
		const at = { ...across(side, edge + 1, half - 0.1), z0: z0 + 0.15, z1: z1 - 0.15 };
		const open = [side > 0 ? -1 : 1] as const;
		fill(tables, { at, pitch: look.pitch, y: FLOOR, zone: 'box', open });
	}
	upstairs(f, stairs, tables);
	return { tables, fences };
}
