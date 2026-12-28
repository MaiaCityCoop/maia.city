// What lies upon the bridges and beside them (engine/riverside/upon.ts), written down as it is: the
// streets with their rails, the water on the weir and the hill of the Monopteros.
import type { BufferGeometry } from 'three';
import type { Arrays } from '../../../city/pack';
import { tramsOf } from '../../../engine/riverside';
import { bareOf } from '../../../engine/riverside/decks';
import { uponShapes } from '../../../engine/riverside/upon';
import { listOf, type PlainMeta, STEPS } from '../../../engine/stream/stone/plain';
import { wound } from '../../../engine/stream/wire';
import { type Whole, wholeCity } from '../ground/city';
import type { Files } from '.';
import { wet } from './riverside';

/** Any shapes, list by list. */
export function plainTold(shapes: readonly BufferGeometry[]): { arrays: Arrays; meta: PlainMeta } {
	const arrays: Arrays = {};
	const meta = shapes.map((shape, i) => {
		const lists = Object.entries(shape.attributes);
		for (const [name, { array, itemSize }] of lists)
			arrays[listOf(i, name)] = wound(
				Array.from(array, (v) => Math.round(v * STEPS)),
				itemSize
			);
		arrays[listOf(i)] = wound(shape.index!.array);
		shape.computeBoundingSphere();
		const { center, radius } = shape.boundingSphere!;
		return {
			rows: lists.map(([name, { itemSize }]) => ({ name, size: itemSize })),
			ball: [center.x, center.y, center.z, radius] as PlainMeta['shapes'][0]['ball']
		};
	});
	return { arrays, meta: { shapes: meta } };
}

export const upon = (whole: Whole = wholeCity()): Files => {
	const { baked, height } = whole;
	const shapes = wet(whole)(() => uponShapes(bareOf(height), tramsOf(baked.streets)));
	return new Map([['upon', plainTold(shapes)]]);
};
