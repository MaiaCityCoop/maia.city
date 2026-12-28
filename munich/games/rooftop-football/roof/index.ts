// The sports ground on a roof at Müllerstraße, as a part of the city: it is there whether or not
// anybody plays. The game in it is a module like any other (../game.ts) and knows nothing of this.
// Until somebody comes near it costs one distance a picture.
import { Group } from 'three';
import type { Indoors } from '../../../engine/move/space';
import type { Frame, Part } from '../../../engine/part';
import type { Kit } from '../../../engine/parts';
import { floors, PLACE } from './plan';
import type { Roof } from './build';

/** Metres at which it is built. */
const BUILT = 700;

type Ground = Part & { indoors: Indoors };
/** In a city that streams (engine/stream) it comes at once and whole, when its code is here. */
export const buildRoof = (kit: Kit): Ground | Promise<Ground> =>
	kit.comes?.has('sports ground on a roof')
		? import('./build').then((own) => whole(kit, new own.Roof(kit)))
		: later(kit);
function whole(kit: Kit, roof: Roof): Ground {
	const object = new Group();
	object.name = 'sports ground on the roof';
	object.add(roof.object);
	return {
		layer: 'facades',
		object,
		indoors: floors(kit.height),
		update: (frame) => roof.update(frame, farFrom(frame)),
		dispose: () => roof.dispose()
	};
}
const farFrom = ({ camera: { position } }: Frame): number =>
	Math.hypot(position.x - PLACE.at[0], position.z - PLACE.at[1]);

function later(kit: Kit): Ground {
	const object = new Group();
	object.name = 'sports ground on the roof';
	let asked = false;
	let gone = false;
	let roof: Roof | undefined;
	return {
		layer: 'facades',
		object,
		indoors: floors(kit.height),
		update(frame: Frame) {
			const far = farFrom(frame);
			if (far < BUILT && !asked) {
				asked = true;
				void import('./build').then(({ Roof }) => {
					if (gone) return;
					roof = new Roof(kit);
					object.add(roof.object);
				});
			}
			roof?.update(frame, far);
		},
		dispose() {
			gone = true;
			roof?.dispose();
		}
	};
}
