// Packs a file of the city as small as it gets without losing a bit: neighbours in a list are often
// close, and then the steps between them, sorted by byte, are far shorter than the numbers.
import { gzipSync } from 'node:zlib';
import { type Arrays, pack } from '../city/pack';

/** Lists that weigh less than this, packed, stay as they are. */
const SMALL = 4000;
/** How far back the neighbour lies: one list, or points of two, three or four numbers. */
const BACK = [0, 1, 2, 3, 4];

const size = (bytes: Uint8Array) => gzipSync(bytes, { level: 9 }).length;

/** For each list worth it, how far back its neighbours lie; 0 only sorts by byte. */
export function backOf(arrays: Arrays): Record<string, number> {
	const back: Record<string, number> = {};
	for (const [name, a] of Object.entries(arrays)) {
		let least = size(pack({ a }, {}));
		if (least < SMALL) continue;
		for (const b of a instanceof Float32Array ? [0] : BACK) {
			const now = size(pack({ a }, {}, { a: b }));
			if (now >= least) continue;
			least = now;
			back[name] = b;
		}
	}
	return back;
}

export const tight = (arrays: Arrays, meta: unknown): Uint8Array =>
	gzipSync(pack(arrays, meta, backOf(arrays)), { level: 9 });
