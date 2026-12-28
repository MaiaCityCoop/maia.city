// Grass for every lawn, meadow, verge and yard of the city, at every distance. Whoever owns the
// ground answers one question (contract.ts); from that answer come blades around the eye, flowers
// between them, and the colour and the light of the ground itself, all from the same places.
//
//   const meadow = buildMeadow({ green, height });
//   meadow.onGreen(groundMaterial);          // the ground, wherever its mesh says it is green
//   city.join(meadow);                       // blades and flowers; a Part like any other
import { Group, type MeshStandardMaterial } from 'three';
import type { Box } from '../../city/geo';
import type { HeightAt } from '../../city/height';
import type { Frame, Part } from '../part';
import { Blades } from './blades';
import type { GreenAt } from './contract';
import { Field, type Ground, type Tells } from './field';
import { Flowers } from './flowers';
import { onGreen } from './ground';
import { followLamp } from './lamp';
import { patch } from './material';
import { EFFORT } from './rings';
import { Squares } from './squares';
import { turn } from './sward';

export { bare, type Green, type GreenAt, KINDS, REACH } from './contract';

export type Meadow = Part & {
	/** Makes a lit ground grass where `own` (GLSL, 0 to 1) or the field says so. */
	onGreen<M extends MeshStandardMaterial>(material: M, own?: string): M;
	/** Something else lies in a box from now on: whoever answers for the green knows more of it. */
	again(box: Box): void;
	/** Asks in pieces about the ground of a place that comes and goes, seen from `x`, `z`, and gives
	 * back what tells that it stands: its lawn is part of this meadow for as long. */
	hosts(place: Ground, x: number, z: number): Generator<void, Tells>;
	/** Blades and flowers handed to the graphics card in the last frame. */
	laid(): { blades: number; flowers: number };
};

export function buildMeadow({ green, height }: { green: GreenAt; height: HeightAt }): Meadow {
	const field = new Field(green, height);
	const blades = new Blades(field);
	const flowers = new Flowers(field);
	const squares = new Squares();
	const reach = { value: 1 };
	const object = new Group();
	object.name = 'meadow';
	object.add(blades.group, flowers.group);
	return {
		layer: 'map',
		object,
		again: (box) => field.again(box),
		hosts: (place, x, z) => field.hosts(place, x, z),
		onGreen: (material, own) => onGreen(material, field, own, reach),
		laid: () => ({ blades: blades.laid, flowers: flowers.laid }),
		update(frame: Frame) {
			const { camera } = frame;
			camera.updateMatrixWorld();
			const eye = camera.position;
			field.update(eye, frame.dt);
			turn(frame.air);
			followLamp(object, frame);
			// Blades are placed from a point near the eye, or their corners would tremble: a number
			// for a place kilometres away has no room left for tenths of a millimetre.
			patch.uBase.value.set(Math.round(eye.x), Math.round(eye.y), Math.round(eye.z));
			squares.look(camera, patch.uBase.value.x, patch.uBase.value.z);
			reach.value = frame.above < EFFORT[frame.quality].reach ? EFFORT[frame.quality].reach : 0.01;
			blades.update(frame, squares);
			flowers.update(frame, squares);
		},
		dispose() {
			field.dispose();
			blades.dispose();
			flowers.dispose();
		}
	};
}
