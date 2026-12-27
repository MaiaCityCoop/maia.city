// What light.glsl.ts and the boards of the floor know of a hall from above, on squares of a
// quarter metre: left the ground, right the balconies. Red: the shade under tables and people.
// Green: where many feet go. Blue: spilt beer. Alpha: the root of the light of all lamps.
import { DataTexture, LinearFilter, RGBAFormat, UnsignedByteType } from 'three';
import { BENCH, GALLERY, type Hall, type Hung, TABLE } from '../plan';

const CELL = 0.25;
type Sheet = { w: number; h: number; half: number; data: Float32Array };

/** Every lamp of the hall as places that shine: x, y, z and how strong. */
export function* lampsOf(h: Hall): Generator<[number, number, number, number]> {
	const at = (l: Hung) => l.at;
	for (const l of h.hung) {
		const [x, y, z] = at(l);
		if (l.kind === 'lamp') yield [x, y, z, 7];
		else if (l.kind === 'wreath' && l.r > 1.3) yield [x, y, z, 5];
		else if (l.kind === 'wreath') yield [x, y, z, 6];
		else if (l.kind === 'star') yield [x, y, z, 3.4];
		else if (l.kind === 'small') yield [x, y, z, y < GALLERY.y ? 0.55 : 1.5];
		else if (l.kind === 'bulbs')
			for (let k = -3; k <= 3; k++) yield [(k / 3.4) * l.half, y - Math.abs(k) * 0.95, z, 1.5];
	}
	const under = GALLERY.y - 0.6;
	for (const c of h.counters) for (const [x, z] of c.taps) yield [x, under, z, 0.9];
	for (const k of h.kitchens) {
		for (const w of k.hatches) yield [(w.x0 + w.x1) / 2, under, k.z1 - 0.9, 1.6];
		for (let x = k.x0 + 1.6; x < k.x1 - 1; x += 3.2) yield [x, under, (k.z0 + k.z1) / 2 + 1, 2.4];
	}
	// Bulbs under the ceilings of the porches, and lamps that shine on the wall over the doors.
	for (const d of h.doors)
		for (const z of [-1.3, -3.4]) yield [d.x, d.high - 0.2, z, d.wide * 0.55];
	for (const s of [-1, 0, 1]) yield [(s * h.nave) / 1.6, 5.2, h.room.z1 - 1.2, 3];
	yield [h.band.x, h.band.y + 3.4, h.band.z, 7];
}

function shine(s: Sheet, floor: number, right: boolean, [x, y, z, strong]: readonly number[]) {
	const high = y! - floor;
	const reach = 3 + high * 2.6;
	const from = right ? s.w / 2 : 0;
	const i0 = Math.max(Math.floor((x! + s.half - reach) / CELL), 0);
	const i1 = Math.min(Math.ceil((x! + s.half + reach) / CELL), s.w / 2 - 1);
	const j0 = Math.max(Math.floor((-z! - reach) / CELL), 0);
	const j1 = Math.min(Math.ceil((-z! + reach) / CELL), s.h - 1);
	for (let j = j0; j <= j1; j++)
		for (let i = i0; i <= i1; i++) {
			const [dx, dz] = [(i + 0.5) * CELL - s.half - x!, -(j + 0.5) * CELL - z!];
			const far = dx * dx + dz * dz;
			if (far > reach * reach) continue;
			const fade = 1 - far / (reach * reach);
			const all = far + high * high;
			s.data[(j * s.w + from + i) * 4 + 3]! +=
				(strong! * high * fade * fade) / (all * Math.sqrt(all));
		}
}

/** Adds to one of the first three channels in a box with soft edges. */
function press(
	s: Sheet,
	k: number,
	right: boolean,
	x: readonly [number, number],
	z: readonly [number, number],
	by: number,
	soft = 0.25
) {
	const from = right ? s.w / 2 : 0;
	const share = (v: number, a: number, b: number) =>
		Math.min(Math.max(Math.min(v - a, b - v) / soft + 1, 0), 1);
	for (
		let j = Math.max(Math.floor((-z[1] - soft) / CELL), 0);
		j <= Math.min(Math.ceil((-z[0] + soft) / CELL), s.h - 1);
		j++
	)
		for (
			let i = Math.max(Math.floor((x[0] - soft + s.half) / CELL), 0);
			i <= Math.min(Math.ceil((x[1] + soft + s.half) / CELL), s.w / 2 - 1);
			i++
		) {
			const own =
				share((i + 0.5) * CELL - s.half, x[0], x[1]) * share(-(j + 0.5) * CELL, z[0], z[1]);
			const at = (j * s.w + from + i) * 4 + k;
			s.data[at] = Math.max(s.data[at]!, own * by);
		}
}

/** What all lamps are to be multiplied with, so that the tables of every hall are equally bright. */
function evened(h: Hall, s: Sheet): number {
	const below = h.tables.filter((t) => t.y < 1);
	const at = (x: number, z: number) =>
		s.data[(Math.floor(-z / CELL) * s.w + Math.floor((x + s.half) / CELL)) * 4 + 3]!;
	return (0.95 * below.length) / below.reduce((sum, t) => sum + at(t.x, t.z), 0);
}

export function* mapOf(h: Hall): Generator<void, DataTexture> {
	const [w, high] = [Math.ceil((2 * h.half) / CELL) * 2, Math.ceil(h.tent.deep / CELL)];
	const s: Sheet = { w, h: high, half: h.half, data: new Float32Array(w * high * 4) };
	let n = 0;
	for (const lamp of lampsOf(h)) {
		const [x, y] = lamp;
		const under = y < GALLERY.y;
		// What hangs over a balcony never reaches the ground under it.
		if (under || Math.abs(x) < h.edge) shine(s, 0.9, false, lamp);
		// Boards of the balcony keep what hangs under them, and hide the ground from what is over it.
		if (!under && Math.abs(x) > h.edge - 12) shine(s, GALLERY.y + 0.9, true, lamp);
		else if (!under && lamp[2] < h.room.z0 + 14) shine(s, GALLERY.y + 0.9, true, lamp);
		if (++n % 6 === 0) yield;
	}
	yield;
	for (const t of h.tables) {
		if (t.n % 90 === 89) yield;
		const up = t.y > 1;
		const [long, wide] = [TABLE.long / 2, TABLE.wide / 2];
		const lay = (v0: number, v1: number, by: number) =>
			t.along
				? press(s, 0, up, [t.x + v0, t.x + v1], [t.z - long, t.z + long], by)
				: press(s, 0, up, [t.x - long, t.x + long], [t.z + v0, t.z + v1], by);
		lay(-wide, wide, 1);
		for (const side of [-1, 1])
			lay(side * BENCH.out - BENCH.wide / 2, side * BENCH.out + BENCH.wide / 2, 0.75);
	}
	yield;
	for (const a of h.aisles) press(s, 1, false, [a.x0, a.x1], [a.z0, a.z1], 1, 0.6);
	const { band } = h;
	const ring = band.pit;
	press(s, 1, false, [-ring, ring], [band.z - ring, band.z + ring], 1, 1);
	for (const c of h.counters) press(s, 2, false, [c.x0 - 1.3, c.x1 + 1.3], [c.z0, c.z1], 1, 1.4);
	for (const k of h.kitchens) press(s, 2, false, [k.x0, k.x1], [k.z0, k.z1 + 1.2], 0.7, 1);
	yield;
	const even = evened(h, s);
	const out = new Uint8Array(w * high * 4);
	for (let i = 0; i < w * high; i++) {
		for (let k = 0; k < 3; k++) out[i * 4 + k] = Math.round(Math.min(s.data[i * 4 + k]!, 1) * 255);
		// Many lamps together never get brighter than an eye would let them.
		const v = 1.3 * (1 - Math.exp((-s.data[i * 4 + 3]! * even) / 1.3));
		out[i * 4 + 3] = Math.round(Math.sqrt(Math.min(v / 1.3, 1)) * 255);
	}
	const map = new DataTexture(out, w, high, RGBAFormat, UnsignedByteType);
	map.minFilter = map.magFilter = LinearFilter;
	map.needsUpdate = true;
	return map;
}
