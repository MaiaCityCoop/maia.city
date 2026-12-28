// Gives the southern Isar its shores before the water is drawn: gravel before the lawns, bars and
// boulder rows in the stream, willows on them. It changes what the river itself knows of its bed, so
// the picture, whoever wades, swims or floats, and the stones that lie there all find the same.
import { banked } from '../../../city/height';
import { CELLS, PROPS, TILE } from '../../water/file';
import { HEAPED, unrest } from '../../water/shore';
import type { Arrays } from '../../../city/pack';
import type { Cells } from '../../water/cells';
import type { Sheet } from '../../water/sheet';
import { chance } from '../../water/strewn';
import { onCourse, placeAt, STEP } from '../course';
import { type Bar, BARS, CHANNEL, EASY, LEFT, RIGHT, rowAt, type Sill, SILLS } from './plan';
import { rimAt, type Rims, rimsOf } from './rims';

/** Metres the gravel stands over the water where the grass begins, and its fall below the water. */
const [TOP, FALL] = [0.62, 0.085];
/** Only here; north of it the museum's island and its quays begin. */
const REGION = { minX: -1240, maxX: 300, minZ: 1000, maxZ: 2336 } as const;
const GRAVEL = 0.5;
/** Metres by which the river's outline lies inside the map's shore on the first metres right. */
const ASTRAY = 4.8;

/** Metres from the first station over which the shores begin: farther up lies the map's own gravel. */
const BEGIN = 70;

const held = (v: number, low = 0, high = 1) => Math.min(Math.max(v, low), high);
const soft = (a: number, b: number, v: number) => {
	const t = held((v - a) / (b - a));
	return t * t * (3 - 2 * t);
};

/** Height of the gravel over the water, `d` metres out from the mapped shore; `foot` of them grass. */
function beach(d: number, foot: number, wide: number): number {
	if (wide < 0.6) return -9;
	const out = Math.max(d - foot, 0);
	return out < wide ? TOP * (1 - out / wide) ** 0.8 : -(out - wide) * FALL;
}

function barAt({ s, v, long, half, high }: Bar, at: number, off: number): number {
	const frayed = 1 + 0.22 * unrest(at, off * 2, 11, 36) + 0.12 * unrest(at, off, 4, 37);
	const r = Math.hypot((at - s) / long, (off - v - 3 * unrest(at, s, 23, 38)) / half) * frayed;
	return r > 2.6 ? -9 : r < 1 ? high * (1 - r ** 2.2) : -(r - 1) * half * 0.1;
}

/** Bed of the deep way: a man's height at most, and a pool behind every row of boulders, where the
 * falling water has dug. Beside it the river stays as shallow as it was. */
function channelAt(s: number, v: number, was: number): number {
	const off = Math.abs(v - rowAt(CHANNEL, s) - 1.6 * unrest(s, 11, 31, 39));
	let deep = -1.5 - 0.22 * unrest(s, v, 14, 40);
	for (const sill of SILLS) {
		const down = s - sill.s - sill.lean * v;
		deep -= 0.75 * soft(3, 9, down) * soft(34, 14, down);
	}
	return Math.min(was, was + (deep - was) * soft(13, 4, off));
}

/** The crest of a row of boulders, metres down the river from it told in `down`. */
function sillAt(sill: Sill, s: number, v: number): { bed: number; down: number } {
	const down = s - sill.s - sill.lean * v - 1.6 * unrest(v, sill.s, 7, 31);
	const open = soft(3.2, 6.5, Math.abs(v - sill.gap));
	const crest = -1.35 + open * (1.55 + 0.34 * unrest(v, sill.s, 3.4, 32));
	return { bed: crest - (down / 2.3) ** 2 * 0.5, down };
}

/** What is told of one cell of the river, `v` metres right of its middle and `s` down its way. */
function shape(sheet: Sheet, rims: Rims, i: number, s: number, v: number): void {
	const { bed, bank, edge, stony, rough, flowX, flowZ, level } = sheet.fields;
	const side = v > 0 ? 'right' : 'left';
	const built = stony[i]! > 0.75 || bank[i]! < 0.08;
	const d = rimAt(rims[side], s) - Math.abs(v);
	const wander = 1 + 0.34 * unrest(s, v > 0 ? 3 : 90, 26, 33);
	const begun = soft(4, BEGIN, s);
	const wide = rowAt(side === 'right' ? RIGHT : LEFT, s) * wander * begun;
	const lies = d < 14 ? wide > 0.6 : edge[i]! < 14;
	const [x, z] = placeAt(s, v + Math.sign(v) * (d + 3));
	const high = Math.max(sheet.height(x, z) - level[i]!, 0.1);
	// Where a bridge has its bank heaped up it stands steeper, not further out in the river.
	const easy = EASY[side] * Math.max(1 - banked(x, z) / high, 0.4);
	if (!built && lies) bank[i] = Math.max(bank[i]!, d < 14 ? easy : EASY.right);
	const foot = high * easy * 0.85;
	let high_ = built ? -9 : beach(d, foot, wide) + 0.09 * unrest(x + d, z - d, 5, 34);
	for (const bar of BARS) if (Math.abs(bar.s - s) < 90) high_ = Math.max(high_, barAt(bar, s, v));
	if (!built && high_ > bed[i]!) {
		bed[i] = high_;
		if (high_ > -0.7) stony[i] = GRAVEL - 0.26 * soft(0.45, 0.72, high_);
	}
	if (!built && s < 1960) bed[i]! += (channelAt(s, v, bed[i]!) - bed[i]!) * begun;
	const still = soft(-0.05, -0.7, bed[i]!);
	flowX[i]! *= 0.15 + 0.85 * still;
	flowZ[i]! *= 0.15 + 0.85 * still;
	rough[i]! *= still;
	if (built) return;
	for (const sill of SILLS) {
		if (Math.abs(sill.s - s) > 40) continue;
		const row = sillAt(sill, s, v);
		if (row.bed > bed[i]!) {
			bed[i] = row.bed;
			if (row.bed > -0.6) stony[i] = HEAPED;
		}
		if (row.down < -1 || row.down > 17 || bed[i]! > 0) continue;
		// Behind the stones the water is white and quick, and calms down on its way.
		const wild = (1 - row.down / 18) * (0.55 + 0.45 * unrest(x, z, 3.5, 35));
		rough[i] = Math.max(rough[i]!, held(wild) * 0.9 * still);
		flowX[i]! *= 1 + 0.6 * held(wild);
		flowZ[i]! *= 1 + 0.6 * held(wild);
	}
}

/** Bushes on the bars and at the back of the widest banks; a few trunks the last flood has left. */
function grow(rims: Rims): Float32Array {
	const [willow, drift] = [PROPS.indexOf('willow'), PROPS.indexOf('drift')];
	const out: number[] = [];
	const put = (kind: number, s: number, v: number, size: number) =>
		out.push(kind, ...placeAt(s, v), size);
	for (const { s, v, long, half } of BARS)
		for (let k = 0; k < 26; k++) {
			const [a, r] = [k * 2.4, 0.75 * Math.sqrt((k + 0.5) / 26)];
			const at = [s + Math.cos(a) * r * long, v + Math.sin(a) * r * half] as const;
			put(willow, ...at, 1.1 + 1.5 * chance(k, s, 51) * (1 - r * 0.6));
			if (k % 11 === 5) put(drift, at[0], at[1] + half * 0.4, 1.6 + chance(k, s, 52));
		}
	for (let s = 30; s < 1860; s += 3) {
		const wide = rowAt(RIGHT, s);
		const [some, own, size] = [54, 55, 56].map((salt) => chance(s, 7, salt)) as [
			number,
			number,
			number
		];
		// They stand in groups with open gravel between, where one gets to the water.
		if (wide < 8 || unrest(s, 5, 24, 57) < 0.12 || some > 0.62) continue;
		const back = rimAt(rims.right, s) - 6 - own * wide * 0.4;
		put(willow, s + 3 * own, back, 0.9 + 1.3 * size);
	}
	return Float32Array.from(out);
}

/** The river as it was last told its shores, for whoever lays things on them. */
export type Shore = {
	sheet: Cells;
	rims: Rims;
	/** The map's ground beside it, where the city does not hold the whole of it. It is gone as soon as
	 * the walk is laid on it, which has lists of its own from then on. */
	ground?: Arrays;
	/** A walk stands on it and needs nothing of this again. */
	laid?: boolean;
};
let known: Shore | undefined;
export const shoreNow = (): Shore | undefined => known;
/** For a city whose river comes tile by tile and has its shores from the bake (stream/water/walk.ts). */
export const shoreIs = (shore?: Shore): void => void (known = shore);

const done = new WeakSet<object>();
/** Called once by the river's sheet, after its file is read and before its banks are raised. */
export function shoresOf(sheet: Sheet): void {
	const { meta, tiles, fields } = sheet;
	const near = tiles.some((_, slot) => {
		const [x, z] = sheet.corner(slot);
		return x < 0 && z > 1500;
	});
	if (!near) return;
	const rims = rimsOf(sheet);
	known = { sheet, rims };
	for (let slot = 0; slot < tiles.length; slot++) {
		const [x0, z0] = sheet.corner(slot);
		if (x0 + TILE < REGION.minX || x0 > REGION.maxX) continue;
		if (z0 + TILE < REGION.minZ || z0 > REGION.maxZ) continue;
		const mid = onCourse(x0 + TILE / 2, z0 + TILE / 2);
		if (!mid || Math.abs(mid[1]) > 95) continue;
		const from = Math.round(mid[0] / STEP);
		for (let k = 0; k < CELLS; k++) {
			const i = slot * CELLS + k;
			const lost = fields.edge[i]! <= -3;
			if (fields.edge[i]! <= -9 || fields.swing[i]! < 0.5 || (lost && mid[0] > 80)) continue;
			const at = onCourse(x0 + (k % TILE) + 0.5, z0 + Math.floor(k / TILE) + 0.5, from);
			if (!at || at[0] <= 4 || Math.abs(at[1]) >= 64) continue;
			// Above the railway bridge the two maps do not agree on the right shore.
			if (at[1] > 0) fields.edge[i]! += ASTRAY * soft(48, 36, at[0]);
			if (!lost) shape(sheet, rims, i, at[0], at[1]);
		}
	}
	if (done.has(sheet.arrays) || !meta.tiles) return;
	done.add(sheet.arrays);
	const old = sheet.arrays.props as Float32Array;
	const more = grow(rims);
	const all = new Float32Array(old.length + more.length);
	all.set(old);
	all.set(more, old.length);
	sheet.arrays.props = all;
}
