// The field of the centre (engine/ground/kinds.ts: how far the next kerb and wall are, and where on
// its lane a point of the street lies), cut into quarters of a tile; and once more, coarser and in
// one piece, for whatever lies outside the window around the eye.
import { CORE } from '../../../city/geo';
import { boxOf, type TileId, tilesIn } from '../../../city/tile';
import { FIELD } from '../../../engine/ground/kinds';
import { QUARTER } from '../../../engine/stream/ground/data';
import { COARSER, type Cut, SEEN, WIDE } from '../../../engine/stream/ground/rolling';

const { size, step } = FIELD;
/** The first dot whose middle lies at or behind a border. */
const first = (border: number, from: number) =>
	Math.min(Math.max(Math.ceil((border - from) / step - 0.5), 0), size);

export function fields(packed: Uint8Array): Map<TileId, Cut> {
	const out = new Map<TileId, Cut>();
	for (const id of tilesIn(CORE, QUARTER)) {
		const box = boxOf(id);
		const [c0, c1] = [first(box.minX, CORE.minX), first(box.maxX, CORE.minX)];
		const [r0, r1] = [first(box.minZ, CORE.minZ), first(box.maxZ, CORE.minZ)];
		const [wide, high] = [c1 - c0, r1 - r0];
		if (wide <= 0 || high <= 0) continue;
		const field = new Uint8Array(wide * high * SEEN.length);
		SEEN.forEach((channel, k) => {
			for (let r = 0; r < high; r++) {
				const from = channel * size * size + (r0 + r) * size + c0;
				field.set(packed.subarray(from, from + wide), (k * high + r) * wide);
			}
		});
		out.set(id, { rect: [c0, r0, wide, high], field });
	}
	return out;
}

/** Every third dot of it, the middle one of nine. */
export function wideField(packed: Uint8Array): Uint8Array {
	const out = new Uint8Array(WIDE * WIDE * SEEN.length);
	SEEN.forEach((channel, k) => {
		for (let i = 0; i < WIDE * WIDE; i++) {
			const [c, r] = [(i % WIDE) * COARSER + 1, Math.floor(i / WIDE) * COARSER + 1];
			out[k * WIDE * WIDE + i] = packed[channel * size * size + r * size + c]!;
		}
	});
	return out;
}
