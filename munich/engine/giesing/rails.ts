// The tram's rails around the stadium: Silberhornstraße, Tegernseer Landstraße, Wettersteinplatz
// and Grünwalder Straße. The centre has its rails in the ground itself; out here they are laid on
// it, two bands of steel with the groove beside each, exactly where the map's tracks run.
import { BufferAttribute, BufferGeometry } from 'three';
import { type Box, inBox, type Pt } from '../../city/geo';
import type { HeightAt } from '../../city/height';
import type { Arrays } from '../../city/pack';
import { drawn } from '../ground/facets';
import { GAUGE, GROOVE, RAIL_HEAD } from '../ground/kinds';
import { along, pad } from '../ground/plan/shapes';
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

export function railsOn(
	tracks: readonly (readonly Pt[])[],
	ground: Arrays,
	land: HeightAt
): BufferGeometry {
	const height = drawn(ground, land, passed(tracks));
	const [pos, run, index]: [number[], number[], number[]] = [[], [], []];
	for (const track of tracks) {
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
