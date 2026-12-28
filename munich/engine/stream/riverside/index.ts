// The bridges and the buildings by the water in a small city. A phone may open its page anywhere and
// walk to any of them, so none of them ever goes: each stands from the first picture on as it looks
// from afar, with the street on it. That is why there is never water without the bridge over it
// (the ground gives way to a river when its tile arrives, engine/stream/water). Close by come the
// small parts, and the bodies one leans on and walks into; both are gone again behind.
import { Group, type MeshStandardMaterial } from 'three';
import type { Stands } from '../../mould';
import type { Frame, Part as CityPart, Turn } from '../../part';
import type { Kit } from '../../parts';
import { flood } from '../../riverside';
import { layUpon, type Upon } from '../../riverside/upon';
import { RIVERSIDE } from '../budget';
import { geometryOf } from '../ground/sheet';
import type { Stream } from '../index';
import { type Addresses, openStone, type Stones } from '../stone';
import type { StonePart } from '../stone/part';

export type Bridges = CityPart & Stands & { turf: MeshStandardMaterial; part: StonePart };

export async function openRiverside(
	{ renderer }: Pick<Kit, 'renderer'>,
	stream: Stream,
	files: Addresses,
	turn: Turn
): Promise<Bridges> {
	const stones = await openStone({ renderer, turn }, stream, 'riverside', files, RIVERSIDE);
	const lying = await stream.helper.ask.stone.plain('riverside', 'upon');
	return turn(function* () {
		const upon = layUpon(lying.map(geometryOf));
		yield* stream.sender.send(upon.object);
		return bridgesOf(stones, upon);
	});
}

/** Made apart from what was fetched, which it would hold (stone/index.ts). */
function bridgesOf({ part, lamps, object: stone, dispose }: Stones, upon: Upon): Bridges {
	const object = new Group();
	object.name = 'riverside';
	object.add(stone, upon.object);
	return {
		layer: 'facades',
		...{ object, part, turf: upon.turf, indoors: part.indoors },
		update(frame: Frame) {
			lamps.uHour.value = frame.air.hour;
			lamps.uFlood.value = flood(frame.air.hour, frame.air.night);
			part.look(frame);
		},
		dispose() {
			upon.dispose();
			dispose();
		}
	};
}
