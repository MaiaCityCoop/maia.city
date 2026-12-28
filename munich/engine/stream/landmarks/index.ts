// The famous buildings in a small city. Each stands from the first picture on as it looks from
// afar, wherever the page opened, so the towers are on the skyline of every street; no plain house
// ever takes their place. Whoever comes near gets the small parts and the bodies, moulded by the
// bake (stone/part.ts), and both are gone again behind. Computers and films mould them as before.
import type { Stands } from '../../mould';
import type { Frame, Part as CityPart, Turn } from '../../part';
import type { Kit } from '../../parts';
import { lit } from '../../landmarks/lamps';
import { openingPassages } from '../../landmarks/passages';
import { LANDMARKS } from '../budget';
import type { Stream } from '../index';
import { type Addresses, openStone } from '../stone';
import type { StonePart } from '../stone/part';

export type Landmarks = CityPart & Stands & { part: StonePart };

export async function openLandmarks(
	{ renderer, walls }: Pick<Kit, 'renderer' | 'walls'>,
	stream: Stream,
	files: Addresses,
	turn: Turn
): Promise<Landmarks> {
	const stones = await openStone({ renderer, turn }, stream, 'landmarks', files, LANDMARKS);
	const { part, lamps, object } = stones;
	// Whoever asks the outlines later, a car, the people or a sound, goes through the arches.
	await turn(() => openingPassages(walls.list));
	return {
		layer: 'facades',
		...{ object, part, indoors: part.indoors },
		update(frame: Frame) {
			lit(lamps, frame.air);
			part.look(frame);
		},
		dispose: () => stones.dispose()
	};
}
