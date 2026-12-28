// The ground as it is baked, once for all gates that look at it, and what they read out of it.
import { lotsOf, Homes } from '../../bake/tiles/ground/cells';
import { type Whole, wholeCity } from '../../bake/tiles/ground/city';
import { bakeGround, type GroundFile } from '../../bake/tiles/ground';
import { pack, unpack } from '../../city/pack';
import type { Sheet } from '../../engine/stream/contract';
import { cellOf, type GroundMeta, readGround } from '../../engine/stream/ground/data';
import { type FarMeta, type Laid, laidOf, opened } from '../../engine/stream/ground/paver';
import { UPRIGHT } from '../../engine/stream/ground/lay';
import { once } from '../standing/town';

export const whole = once((): Whole => wholeCity());
export const files = once(() => bakeGround(whole()));
export const lots = once(() => {
	const map = whole().baked.ground.arrays;
	return lotsOf(map, new Homes(map));
});
/** A file as the page gets it: written, and read again. */
const again = <M>({ arrays, meta }: { arrays: GroundFile['arrays']; meta: object }) =>
	unpack<M>(pack(arrays, meta).buffer as ArrayBuffer);
export const tile = (id: string) => readGround(again<GroundMeta>(files().get(id)!));
export const laid = (id: string): Laid => laidOf(tile(id));
export const far = once(() => opened(again<FarMeta>(files().get('far')!)));

/** What the shader makes of a corner (engine/stream/ground/look.ts). */
export type Seen = {
	at: [x: number, y: number, z: number];
	kind: number;
	way: number;
	upright: boolean;
	lean: [east: number, south: number];
};
export function corner({ rows }: Sheet, from: Laid['from'], n: number): Seen {
	const [at, how] = [rows[0]!.array.subarray(n * 4, n * 4 + 4), rows[1]!.array.subarray(n * 4)];
	const [column, row, size] = cellOf(at[3]!);
	const upright = how[0]! >= UPRIGHT;
	return {
		at: [
			from[0] + column * 32 + (at[0]! / 65535) * size,
			from[1] + at[1]! / 1000,
			from[2] + row * 32 + (at[2]! / 65535) * size
		],
		kind: how[0]! - (upright ? UPRIGHT : 0),
		way: how[1]!,
		upright,
		lean: [how[2]! - 128, how[3]! - 128]
	};
}
