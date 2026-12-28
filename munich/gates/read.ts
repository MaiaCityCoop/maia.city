// The gates read the same baked files the browser loads.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import type { Pt } from '../city/geo';
import { heightField, type HeightMeta } from '../city/height';
import { readOutlines, type Outline } from '../city/outlines';
import { unpack } from '../city/pack';
// Whoever builds a Space by itself gets the solid things of the whole city from here.
import '../engine/solid/register';
import rails from './rails.truth.json';

export function asset<M>(name: string) {
	const plain = gunzipSync(readFileSync(new URL(`../assets/${name}.bin`, import.meta.url)));
	return unpack<M>(new Uint8Array(plain).buffer);
}

export function ground() {
	const { meta, arrays } = asset<HeightMeta>('terrain');
	return heightField(meta, arrays.cm as Int16Array);
}

type Meta = { count: number; core: number; names: { i: number; name: string }[] };
export function outlines(): { meta: Meta; list: Outline[] } {
	const { meta, arrays } = asset<Meta>('buildings');
	return { meta, list: readOutlines(arrays) };
}

/** The mapped rails beside the tunnels: x and z one after another, as bake/under/truth.ts wrote them. */
export const mappedRails = (system: 'u' | 's'): Pt[][] =>
	rails[system].map((line) =>
		Array.from({ length: line.length / 2 }, (_, i): Pt => [line[2 * i]!, line[2 * i + 1]!])
	);
