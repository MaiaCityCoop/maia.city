// The land, the water and all that stands in it, as the page puts them together: for the gates of
// whoever goes into the river.
import { surfaceAt } from '../engine/eisbach/plan';
import { atWave, waveLand } from '../engine/eisbach/seam';
import { jetty } from '../engine/guest/kinds/water/shore';
import { Waters } from '../engine/guest/swim/waters';
import { lakeAt } from '../engine/lake/place';
import { inLake, seamed } from '../engine/lake/seam';
import { riverOf } from '../engine/move/river';
import { Space } from '../engine/move/space';
import { bridged } from '../engine/riverside/decks';
import { answers } from '../engine/water/answer';
import type { WaterMeta } from '../engine/water/file';
import { shared } from '../engine/water/index';
import { Sheet } from '../engine/water/sheet';
import { answer } from '../engine/water/surface';
import { calm } from '../engine/water/tide';
import { Wakes } from '../engine/water/wakes';
import { asset, ground, outlines } from './read';

export function riverside(): { space: Space; sheet: Sheet; waters: Waters } {
	const land = waveLand(seamed(ground()));
	const baked = asset<WaterMeta>('water');
	const sheet = new Sheet(baked.meta, baked.arrays, land);
	const wave = { holds: atWave, waterAt: surfaceAt };
	const lake = { holds: inLake, waterAt: lakeAt };
	answer(shared(answers(sheet, calm(), new Wakes()), [wave, lake] as never));
	const height = bridged(land);
	const space = new Space(height, outlines().list);
	space.rooms.push(riverOf(height), jetty);
	return { space, sheet, waters: new Waters(space, sheet) };
}
