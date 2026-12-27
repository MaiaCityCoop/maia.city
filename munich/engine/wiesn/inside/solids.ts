// Everything in a hall that stops a walker, as upright blocks.
import { ceilingAt } from './hull';
import {
	COUNTER,
	FLOOR,
	GALLERY,
	type Hall,
	PORCH,
	SET,
	type Solid,
	type Stair,
	TABLE,
	type What
} from './measure';

/** Metres a front wall is thick, and how thick the wooden walls between the boxes are. */
const [FRONT, BOARD] = [0.45, 0.07];

type Put = (
	what: What,
	x: readonly [number, number],
	z: readonly [number, number],
	y: readonly [number, number]
) => void;

/** Outer walls; the front with its three porches; the rooms between those are locked. */
function walls(h: Hall, put: Put): void {
	const { tent, half, doors, room } = h;
	const top = tent.eaves;
	for (const side of [-1, 1])
		put('side', [side * half, (side * tent.wide) / 2], [-tent.deep, 0], [-1, top]);
	put('back', [-half, half], [-tent.deep, -tent.deep + 0.2], [-1, tent.ridge]);
	const sorted = [...doors].sort((p, q) => p.x - q.x);
	let from = -half;
	for (const d of sorted) {
		put('room', [from, d.x - d.wide / 2], [-PORCH, 0], [-1, tent.ridge]);
		put('front', [d.x - d.wide / 2, d.x + d.wide / 2], [-FRONT, 0], [d.high, tent.ridge]);
		put('front', [d.x - d.wide / 2, d.x + d.wide / 2], [-PORCH, -FRONT], [d.high, tent.ridge]);
		from = d.x + d.wide / 2;
	}
	put('room', [from, half], [-PORCH, 0], [-1, tent.ridge]);
	// Beside the kitchens: scullery, stores and the office.
	const back = [-tent.deep + 0.2, room.z0] as const;
	const [under, stair] = [GALLERY.y - GALLERY.thick, h.stairs[3]!];
	for (const side of [-1, 1]) {
		put('room', [side * h.nave, side * stair.x0], back, [-1, under]);
		put('room', [side * stair.x1, side * half], back, [-1, under]);
	}
	put('room', [-0.6, 0.6], back, [-1, under]);
}

function frame(h: Hall, put: Put): void {
	const { tent, look, ribs, nave, edge, room, balconies } = h;
	const thick = look.frame === 'steel' ? 0.12 : 0.17;
	const low = balconies[0]!;
	for (const z of ribs) {
		if (z > room.z1 - 0.3 || z < room.z0 + 0.3) continue;
		for (const side of [-1, 1]) {
			const x = side * nave;
			const top = ceilingAt(tent, look, x * 1.001);
			put('column', [x - thick, x + thick], [z - thick, z + thick], [0, top]);
			if (z > low.z1 || z < low.z0) continue;
			const post = side * (edge + 0.12);
			put('post', [post - 0.1, post + 0.1], [z - 0.1, z + 0.1], [0, GALLERY.y - GALLERY.thick]);
		}
	}
}

/** Walls between the boxes, and a low one towards the aisle beside the way in. */
function boxes(h: Hall, put: Put): void {
	const seen = new Set<string>();
	for (const { side, x0, x1, z0, z1 } of h.boxes) {
		const inner = side > 0 ? x0 + 0.2 : x1 - 0.2;
		const wall = side > 0 ? x1 : x0;
		for (const z of [z0, z1]) {
			const key = `${side} ${z.toFixed(2)}`;
			if (seen.has(key)) continue;
			seen.add(key);
			put('box', [inner, wall], [z - BOARD / 2, z + BOARD / 2], [FLOOR, FLOOR + h.look.box]);
		}
		for (const [a, b] of [
			[z0, z0 + 1.4],
			[z1 - 1.4, z1]
		] as const)
			put('box', [inner - 0.04, inner + 0.04], [a, b], [FLOOR, FLOOR + 1]);
	}
}

/** The two sides of a flight; the block under it is for whoever stands on the ground. */
function flight(s: Stair, put: Put): void {
	const span = [Math.min(s.foot, s.head), Math.max(s.foot, s.head)] as const;
	for (const x of [s.x0, s.x1])
		put('stair', [x - 0.05, x + 0.05], span, [s.y0, s.y1 + GALLERY.rail]);
	const n = 6;
	for (let k = 1; k < n; k++) {
		const at = (t: number) => s.foot + (s.head - s.foot) * t;
		put('stair', [s.x0, s.x1], [at(k / n), at((k + 1) / n)], [0, s.y0 + ((s.y1 - s.y0) * k) / n]);
	}
}

/** Rails: along the balconies, at their ends beside the stairs, and along the gallery. */
function rails(h: Hall, put: Put): void {
	const { edge, half, room } = h;
	const under = GALLERY.y - GALLERY.thick;
	const high = [under, GALLERY.y + GALLERY.rail] as const;
	put('rail', [-edge, edge], [room.z0 - 0.1, room.z0], high);
	for (const s of h.stairs) {
		if (s.foot < room.z0) continue;
		const side = Math.sign(s.x0);
		const [inner, outer] = side > 0 ? [s.x0, s.x1] : [s.x1, s.x0];
		put('rail', [side * edge, side * edge + side * 0.1], [room.z0, s.head], high);
		const z = [s.head - 0.05, s.head + 0.05] as const;
		put('rail', [side * edge, inner], z, high);
		put('rail', [outer, side * half], z, high);
		// Beside the flight: the cloakroom, closed with boards.
		put('room', [outer + side * 0.05, side * half], [s.foot - 1, s.head], [0, under]);
	}
}

function services(h: Hall, put: Put): void {
	for (const c of h.counters) {
		put('counter', [c.x0, c.x1], [c.z0, c.z1], [0, FLOOR + COUNTER.high]);
		const side = c.x0 > 0 ? 1 : -1;
		// Barrels and shelves at the wall, and the boards at both ends of the bar.
		put('taps', [side * (h.half - 1.6), side * h.half], [c.z0, c.z1], [0, FLOOR + 2.3]);
		for (const z of [c.z0 - 0.3, c.z1 + 0.3])
			put('taps', [side * (h.edge + 0.25), side * h.half], [z - 0.05, z + 0.05], [0, GALLERY.y]);
	}
	for (const k of h.kitchens) {
		// The hatches are for plates, not for people: the wall is one block to a walker.
		put('kitchen', [k.x0, k.x1], [k.z1 - 0.12, k.z1], [0, GALLERY.y - GALLERY.thick]);
		put('counter', [k.x0 + 0.2, k.x1 - 0.2], [k.z1, k.z1 + 0.45], [0, FLOOR + 1]);
		for (const f of k.fires) put('grill', [f.x0, f.x1], [f.z0, f.z1], [f.y0, f.y1]);
	}
}

/** Every solid of a hall. The bandstand is round and is asked on its own in walk.ts. */
export function solidsOf(h: Hall): Solid[] {
	const out: Solid[] = [];
	const put: Put = (what, x, z, y) =>
		out.push({
			...{ what, x0: Math.min(...x), x1: Math.max(...x) },
			...{ z0: Math.min(...z), z1: Math.max(...z), y0: y[0], y1: y[1] }
		});
	walls(h, put);
	frame(h, put);
	boxes(h, put);
	for (const s of h.stairs) flight(s, put);
	rails(h, put);
	services(h, put);
	for (const f of h.fences) put('fence', [f.x0, f.x1], [f.z0, f.z1], [FLOOR, FLOOR + 1.1]);
	for (const t of h.tables) {
		const [hx, hz] = t.along ? [SET, TABLE.long / 2] : [TABLE.long / 2, SET];
		put('table', [t.x - hx, t.x + hx], [t.z - hz, t.z + hz], [t.y, t.y + TABLE.high]);
	}
	return out;
}
