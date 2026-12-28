// Opens the one small answer for the height of the whole city (lift.ts).
import type { HeightAt } from '../../../city/height';
import { load } from '../../../city/pack';
import { lifted } from '../../isar/north/opened';
import type { Files } from '../../opening';
import { streams } from '../budget';
import { type LiftMeta, liftOf } from './lift';

/** Where the walk's land lies in a file of its own the height knows it from the beginning on, before
 * anything of the map is here. */
export async function openLand(height: HeightAt, files: Files): Promise<void> {
	const file = streams(files) && files.tiles!.ground?.land;
	if (file) lifted(height, liftOf(await load<LiftMeta>(file)));
}
