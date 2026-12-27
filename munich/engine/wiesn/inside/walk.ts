// How one walks in a hall: what the feet stand on, what stops a body, how high the ceiling is, and
// the ways from the central street through the door to a place. `tentRooms` tells the same for the
// whole field in the city's metres, the way move/space.ts asks every inside.
import type { HeightAt } from '../../../city/height';
import type { Indoors } from '../../move/space';
import { inTent, SETBACK, type Tent, TENTS, toField } from '../site';
import { ceilingAt, hallToCity, hullAt, ofField } from './hull';
import { hallOf } from './lay';
import {
	BODY,
	FLOOR,
	GALLERY,
	type Hall,
	type Place,
	PORCH,
	type Pt,
	type Solid,
	type Stair,
	STEP,
	TALL
} from './measure';

const CELL = 4;
type Index = { cells: Map<number, Solid[]> };
const indexes = new WeakMap<Hall, Index>();
const key = (i: number, j: number) => (i + 64) * 256 + j + 64;
/** The solids by squares of four metres, so that a question looks at a handful. */
function indexOf(h: Hall): Index {
	const known = indexes.get(h);
	if (known) return known;
	const cells: Index['cells'] = new Map();
	for (const s of h.solids)
		for (let i = Math.floor((s.x0 - 1) / CELL); i <= Math.floor((s.x1 + 1) / CELL); i++)
			for (let j = Math.floor((s.z0 - 1) / CELL); j <= Math.floor((s.z1 + 1) / CELL); j++) {
				const at = key(i, j);
				const list = cells.get(at);
				if (list) list.push(s);
				else cells.set(at, [s]);
			}
	const made = { cells };
	indexes.set(h, made);
	return made;
}

/** 0 at the foot of a flight, 1 at its head, outside of both below 0 or over 1. */
const along = ({ foot, head }: Stair, z: number): number => (z - foot) / (head - foot);
const onStair = (s: Stair, x: number, z: number): number | null => {
	const t = along(s, z);
	return x >= s.x0 && x <= s.x1 && t >= 0 && t <= 1 ? s.y0 + (s.y1 - s.y0) * t : null;
};

/** The highest floor of a hall not above `y`, or null outside of it. In the hall's metres. */
export function floorAt(h: Hall, x: number, y: number, z: number): number | null {
	if (z > 0 || z < -h.tent.deep || Math.abs(x) > h.half) return null;
	let best: number | null = FLOOR <= y ? FLOOR : null;
	const take = (v: number | null) => {
		if (v !== null && v <= y && (best === null || v > best)) best = v;
	};
	for (const s of h.stairs) take(onStair(s, x, z));
	for (const b of h.balconies)
		if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) take(GALLERY.y);
	const { band } = h;
	if (Math.hypot(x - band.x, z - band.z) < band.r) take(band.y);
	take(onStair(band.steps, x, z));
	return best;
}

/** The round of the bandstand: closed by its wall and its rail, open where the steps come up. */
function byBand({ band }: Hall, x: number, y: number, z: number): boolean {
	const far = Math.hypot(x - band.x, z - band.z);
	const { steps } = band;
	const beside = Math.abs(x - band.x);
	if (z < band.z && z > steps.foot - BODY && beside < steps.x1 + BODY) {
		const middle = beside < steps.x1 - BODY;
		// One stands before the first step, or on them, or up on the floor.
		if (z <= steps.head) return middle || z < steps.foot;
		if (far > band.r - BODY - 0.1) return middle;
	}
	if (far > band.r + BODY) return true;
	return y > band.y - STEP && far < band.r - BODY - 0.1;
}

/** Whether a body may stand here with its feet at `y`. In the hall's metres. */
export function free(h: Hall, x: number, y: number, z: number, r = BODY): boolean {
	const list = indexOf(h).cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
	if (list)
		for (const s of list) {
			if (s.y0 >= y + TALL || s.y1 <= y + STEP) continue;
			const dx = Math.max(s.x0 - x, x - s.x1, 0);
			const dz = Math.max(s.z0 - z, z - s.z1, 0);
			if (dx * dx + dz * dz < r * r) return false;
		}
	return byBand(h, x, y, z);
}

/** The ceiling over somebody whose feet are at `y`: boards of the balcony, or the cloth. */
export function overHead(h: Hall, x: number, y: number, z: number): number {
	if (z > -PORCH) {
		const door = h.doors.find((d) => Math.abs(d.x - x) < d.wide / 2);
		return door?.high ?? 0;
	}
	if (y < GALLERY.y - 1)
		for (const b of h.balconies)
			if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return GALLERY.y - GALLERY.thick;
	return ceilingAt(h.tent, h.look, x);
}

/** From the middle of the central street through the great door to the aisle behind it. */
export const wayIn = (h: Hall): Pt[] => [
	[0, SETBACK],
	[0, 1],
	[0, -PORCH - 0.3],
	[0, h.room.z1 - 1.6]
];

/** How far from its middle one walks round the bandstand, outside of those who dance there. */
const roundOf = ({ band }: Hall): number => band.r + 1.4;
/** Half the way between the two files of the middle aisle. */
const LANE = 0.82;
/** The same behind the bandstand, where its steps come down in the middle. */
const STEPS = 1.05;
/** x of the lane in the middle at some z: straight, but round the bandstand and its steps. */
export function middleAt(h: Hall, z: number): number {
	const { band } = h;
	const [r, dz] = [roundOf(h), Math.abs(z - band.z)];
	const lane = z < band.z && z > band.steps.foot - 0.6 ? STEPS : LANE;
	return dz < r ? Math.max(Math.sqrt(r * r - dz * dz), lane) : lane;
}
/** Half round the bandstand, from before it to behind its steps. */
export function round(h: Hall, side: number): Pt[] {
	const { band } = h;
	const r = roundOf(h);
	const [first, last] = [Math.acos(LANE / r), Math.acos(STEPS / r)];
	const ring = Array.from({ length: 7 }, (_, i): Pt => {
		const a = first - (i / 6) * (first + last);
		return [band.x + side * Math.cos(a) * r, band.z + Math.sin(a) * r];
	});
	const { foot } = band.steps;
	const past: Pt[] = [
		[side * STEPS, Math.min(foot - 0.6, ring[6]![1] - 0.1)],
		[side * LANE, Math.min(foot - 1.3, ring[6]![1] - 0.6)]
	];
	return [...ring, ...past];
}

/** Up the stairs: at the front to a balcony, at the back to the gallery over the kitchens. */
function upTo(h: Hall, p: Place, [x, z]: Pt): Pt[] {
	const side = Math.sign(x) || 1;
	const gallery = h.tables[p.table]!.zone === 'gallery';
	const s = h.stairs.find((f) => Math.sign(f.x0) === side && f.foot < h.room.z0 === gallery)!;
	const mid = (s.x0 + s.x1) / 2;
	const flight: Pt[] = [
		[mid, s.foot],
		[mid, s.head - 0.8]
	];
	if (gallery) {
		const [lane, back] = [side * (h.edge - 1.15), h.room.z0 + 1.6];
		const down: Pt[] = [
			[lane, h.room.z1 - 1.6],
			[lane, back],
			[mid, back]
		];
		return [...down, ...flight, [x, s.head - 0.8], [x, z]];
	}
	const gang = side * (h.edge + 2.45 + GALLERY.gang / 2);
	return [[mid, h.room.z1 - 0.9], ...flight, [gang, s.head - 0.8], [gang, z], [x, z]];
}

/** The way from the street to where one sits down at a place that is kept free. */
export function wayTo(h: Hall, p: Place): Pt[] {
	const way = [...wayIn(h)];
	const to: Pt = p.from ?? [p.x, p.z];
	const [x, z] = to;
	const side = Math.sign(x) || 1;
	const table = h.tables[p.table];
	if (table?.zone === 'balcony' || table?.zone === 'gallery') return [...way, ...upTo(h, p, to)];
	const outer = h.edge - 1.15;
	const far = Math.abs(x);
	// Rows across the hall end on one line, so one walks along it; a row cut short by the bandstand
	// is reached from the free ground round that. Rows along it are reached through their gaps.
	const beside = table?.zone === 'nave' && !table.along && side * (p.x - x) > 0 && far > 2.6;
	let lane = far < 2.6 || beside ? LANE : far;
	if (table?.along) lane = table.zone === 'aisle' ? outer : far < h.nave / 2 ? LANE : h.nave - 0.75;
	if (table?.zone === 'box') lane = outer;
	way.push([side * lane, h.room.z1 - 1.6]);
	if (lane === LANE) {
		const ring = round(h, side);
		way.push([side * lane, Math.max(z, ring[0]![1])], ...ring.filter((at) => at[1] > z));
		way.push([side * (beside ? far : middleAt(h, z)), z]);
	}
	if (table?.zone === 'box') {
		const box = h.boxes.find((b) => b.side === side && z > b.z0 && z < b.z1)!;
		const mid = (box.z0 + box.z1) / 2;
		way.push([side * lane, mid], [side * (h.edge + 0.75), mid], [side * (h.edge + 0.75), z]);
	} else if (lane !== LANE) way.push([side * lane, z]);
	return [...way, to];
}

/** The tent whose canvas, or a body's width around it, covers a place of the field. */
export const tentAt = (a: number, b: number, more: number = BODY): Tent | undefined =>
	TENTS.find((t) => inTent(t, a, b, more));

/** All halls as one inside, for move/space.ts. `there` is whether the fair stands. */
export function tentRooms(height: HeightAt, there: () => boolean): Indoors {
	const land = new Map<Tent, number>();
	const at = (x: number, z: number) => {
		if (x < -2330 || x > -1560 || z < 60 || z > 1260 || !there()) return null;
		const [a, b] = toField(x, z);
		const t = tentAt(a, b);
		if (!t) return null;
		if (!land.has(t)) land.set(t, height(...hallToCity(t, 0, 0)));
		const [u, v] = ofField(t, a, b);
		return { t, u, v, y0: land.get(t)!, on: v <= 0 && v >= -t.deep && Math.abs(u) <= t.wide / 2 };
	};
	return {
		floor(x, y, z) {
			const p = at(x, z);
			if (!p?.on || y - p.y0 > hullAt(p.t, p.u) + STEP) return null;
			const floor = floorAt(hallOf(p.t), p.u, y - p.y0, p.v);
			return floor === null ? null : floor + p.y0;
		},
		free(x, y, z) {
			const p = at(x, z);
			// Over the canvas is the open sky.
			if (!p || y - p.y0 > hullAt(p.t, p.u)) return null;
			if (!free(hallOf(p.t), p.u, y - p.y0, p.v)) return false;
			return p.on ? true : null;
		},
		ceiling(x, y, z) {
			const p = at(x, z);
			if (!p?.on || y - p.y0 > hullAt(p.t, p.u)) return null;
			return overHead(hallOf(p.t), p.u, y - p.y0, p.v) + p.y0;
		}
	};
}
