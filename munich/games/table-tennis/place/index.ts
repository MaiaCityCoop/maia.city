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

/** In a city that streams (engine/stream) they come at once and whole, when their code is here. */
export const buildTables = (kit: Pick<Kit, 'height' | 'comes'>): Part | Promise<Part> =>
	kit.comes?.has('park furniture by the Isar')
		? import('./build').then((own) => whole(new own.Tables(kit)))
		: later(kit);
function whole(tables: Tables): Part {
	const object = new Group();
	object.name = 'stone tables by the Isar';
	object.add(tables.object);
	return {
		layer: 'facades',
		object,
		update: (frame) => tables.update(frame, farFrom(frame, tables.object.position.y)),
		dispose: () => tables.dispose()
	};
}
const farFrom = ({ camera: { position } }: Frame, y: number): number =>
	Math.hypot(position.x - PLACE.at[0], position.y - y, position.z - PLACE.at[1]);

function later(kit: Pick<Kit, 'height'>): Part {
	const object = new Group();
	object.name = 'stone tables by the Isar';
	let [asked, gone] = [false, false];
	let tables: Tables | undefined;
	return {
		layer: 'facades',
		object,
		update(frame: Frame) {
			const far = farFrom(frame, object.position.y);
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
