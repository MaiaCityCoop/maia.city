// Five stone tables by the Isar, as a part of the city: they stand there whether or not anybody
// plays. The game on them is a module like any other (../game.ts) and knows nothing of this. Until
// somebody comes near it costs one distance a picture.
import { Group } from 'three';
import type { Frame, Part } from '../../../engine/part';
import type { Kit } from '../../../engine/parts';
import type { Tables } from './build';
import { PLACE } from './plan';

/** Metres at which it is built. */
const BUILT = 400;

export function buildTables(kit: Pick<Kit, 'height'>): Part {
	const object = new Group();
	object.name = 'stone tables by the Isar';
	let [asked, gone] = [false, false];
	let tables: Tables | undefined;
	return {
		layer: 'facades',
		object,
		update(frame: Frame) {
			const { x, y, z } = frame.camera.position;
			const far = Math.hypot(x - PLACE.at[0], y - object.position.y, z - PLACE.at[1]);
			if (far < BUILT && !asked) {
				asked = true;
				void import('./build').then(({ Tables }) => {
					if (gone) return;
					tables = new Tables(kit);
					object.add(tables.object);
				});
			}
			tables?.update(frame, far);
		},
		dispose() {
			gone = true;
			tables?.dispose();
		}
	};
}
