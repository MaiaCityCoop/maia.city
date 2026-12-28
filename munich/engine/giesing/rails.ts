// The tram's rails around the stadium: Silberhornstraße, Tegernseer Landstraße, Wettersteinplatz
// and Grünwalder Straße. The centre has its rails in the ground itself; out here they are laid on
// it, two bands of steel with the groove beside each, exactly where the map's tracks run.
import { BufferAttribute, BufferGeometry } from 'three';
import { type Box, inBox, type Pt } from '../../city/geo';
import type { HeightAt } from '../../city/height';
import type { Arrays } from '../../city/pack';
import { drawn, WORDS } from '../ground/facets';
import { GAUGE, GROOVE, RAIL_HEAD } from '../ground/kinds';
import { along, pad } from '../ground/plan/shapes';
import type { Baked } from '../parts';
import { made } from '../render/queue';
import { tramsOf } from '../riverside';
import { pavingOf } from '../riverside/paving';

/** The middle of the stadium, and the metres around it in which tracks have rails. */
export const STADIUM: Pt = [-76.7, 2936.1];
export const LAID = 900;
/** Metres between two rows of corners; the ground out here bends no finer. */
const STEP = 3;
/** Metres over the asphalt: enough for the card to tell them apart, too little to see. */
const OVER = 0.015;

/** The bands of one track: metres from its middle, half its width, and what it is made of. */
const BANDS = [-1, 1].flatMap((side) => [
	{ off: (side * (GAUGE + RAIL_HEAD)) / 2, half: RAIL_HEAD / 2, kind: pavingOf('steel') },
	{ off: (side * (GAUGE - GROOVE)) / 2, half: GROOVE / 2, kind: pavingOf('groove') }
]);

const near = ([x, z]: Pt) => Math.hypot(x - STADIUM[0], z - STADIUM[1]) < LAID;

/** Tells of a cell of the map whether a track runs through it. */
function passed(tracks: readonly (readonly Pt[])[]): (cell: Box) => boolean {
	const stops: Pt[] = [];
	for (const track of tracks) for (const { at } of along(track, 8)) if (near(at)) stops.push(at);
	const known = new Map<string, boolean>();
	return (cell) => {
		const key = `${cell.minX},${cell.minZ}`;
		let is = known.get(key);
		if (is === undefined) {
			const wide = pad(cell, 6);
			known.set(key, (is = stops.some(([x, z]) => inBox(x, z, wide))));
		}
		return is;
	};
}

type Eight = [number, number, number, number, number, number, number, number];

/** Of the map's ground only what the rails lie on, in lists of its own: a phone lets go of the whole
 * once its city stands, and the rails come long after that. */
export function groundUnder(tracks: readonly (readonly Pt[])[], ground: Arrays): Arrays {
	const { pieces, xz, index, lift } = ground as unknown as Record<string, Int32Array>;
	const wanted = passed(tracks);
	const own = { pieces: [], xz: [], index: [], lift: [] } as Record<string, number[]>;
	for (let p = 0; p < pieces!.length; p += WORDS) {
		const words = Array.from(pieces!.subarray(p, p + WORDS));
		const [zone, x, z, size, v, corners, i, n] = words.slice(1) as unknown as Eight;
		if (zone === 1 || !wanted({ minX: x, minZ: z, maxX: x + size, maxZ: z + size })) continue;
		const [first, from] = [own.lift!.length, own.index!.length];
		own.pieces!.push(...words.slice(0, 5), first, corners, from, n);
		own.xz!.push(...xz!.subarray(v * 2, (v + corners) * 2));
		own.lift!.push(...lift!.subarray(v, v + corners));
		own.index!.push(...index!.subarray(i, i + n));
	}
	return {
		pieces: new Int32Array(own.pieces!),
		xz: new Uint16Array(own.xz!),
		lift: new Uint8Array(own.lift!),
		index: new Uint32Array(own.index!)
	};
}

export const railBed = ({
	ground,
	streets
}: Pick<Baked, 'ground' | 'streets'>): Baked['ground'] => ({
	...ground,
	arrays: groundUnder(tramsOf(streets), ground.arrays)
});

/** Pieces of the ground whose triangles are listed in one go. */
const FEW = 24;
/** The drawn ground under one track, listed piece by piece. */
function* under(track: readonly Pt[], ground: Arrays, land: HeightAt): Generator<void, HeightAt> {
	const [wanted, all] = [passed([track]), ground.pieces as Int32Array];
	const parts: HeightAt[] = [];
	for (let p = 0; p < all.length; p += FEW * WORDS) {
		parts.push(drawn({ ...ground, pieces: all.subarray(p, p + FEW * WORDS) }, land, wanted));
		yield;
	}
	return (x, z) => {
		const bare = land(x, z);
		for (const part of parts) {
			const y = part(x, z);
			if (y !== bare) return y;
		}
		return bare;
	};
}

/** In pieces, as the viaduct is raised. */
export function* laying(
	tracks: readonly (readonly Pt[])[],
	ground: Arrays,
	land: HeightAt
): Generator<void, BufferGeometry> {
	const own = groundUnder(tracks, ground);
	yield;
	const [pos, run, index]: [number[], number[], number[]] = [[], [], []];
	for (const track of tracks) {
		if (!along(track, 8).some(({ at }) => near(at))) continue;
		const height = yield* under(track, own, land);
		let before = -1;
		for (const { at, dir, d } of along(track, STEP)) {
			if (!near(at)) {
				before = -1;
				continue;
			}
			const first = pos.length / 3;
			for (const { off, half, kind } of BANDS)
				for (const v of [off - half, off + half]) {
					const [x, z] = [at[0] - dir[1] * v, at[1] + dir[0] * v];
					pos.push(x, height(x, z) + OVER, z);
					run.push(d, v, kind, 0.12);
				}
			for (let k = 0; before >= 0 && k < BANDS.length * 2; k += 2)
				index.push(before + k, before + k + 1, first + k + 1, before + k, first + k + 1, first + k);
			before = first;
		}
		yield;
	}
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
	const up = Float32Array.from(pos, (_, i) => (i % 3 === 1 ? 1 : 0));
	g.setAttribute('normal', new BufferAttribute(up, 3));
	g.setAttribute('aRun', new BufferAttribute(new Float32Array(run), 4));
	g.setIndex(index);
	g.computeBoundingSphere();
	return g;
}

export const railsOn = (...from: Parameters<typeof laying>): BufferGeometry =>
	made(laying(...from));
