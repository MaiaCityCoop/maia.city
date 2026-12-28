// The rivers as they are baked, once for all gates that look at them.
import { bakeWater, wholeWater } from '../../bake/tiles/water';
import { type Arrays, pack, unpack } from '../../city/pack';
import { readWater, type WaterTileMeta } from '../../engine/stream/water/data';
import { cornerIn, openedOf, type Drawn, drawnOf, type Said } from '../../engine/stream/water/pour';
import { once } from '../standing/town';
import { whole } from '../stream-ground/map';

export const sheet = once(() => wholeWater(whole()));
export const files = once(() => bakeWater(whole()));
/** A file as the page gets it: written, and read again. */
const again = <M>({ arrays, meta }: { arrays: Arrays; meta: object }) =>
	unpack<M>(pack(arrays, meta).buffer as ArrayBuffer);
export const said = once(() => openedOf(again<Said>(files().get('far')!)));
export const tile = (id: string) => readWater(again<WaterTileMeta>(files().get(id)! as never));
export const poured = (id: string, veiled: (x: number, z: number) => boolean): Drawn =>
	drawnOf(tile(id), { corner: cornerIn(said().frame), veiled });
