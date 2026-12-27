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

export function buildRoof(kit: Kit): Part & { indoors: Indoors } {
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
			const { x, z } = frame.camera.position;
			const far = Math.hypot(x - PLACE.at[0], z - PLACE.at[1]);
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
