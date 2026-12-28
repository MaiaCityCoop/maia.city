// What was built on the walk and is seen from afar: the Friedensengel with its terraces, and the
// chimney of the Muffatwerk. Each is moulded twice, like all landmarks, and one of the two is drawn.
import { Group, Mesh } from 'three';
import { nearby } from '../../../landmarks/detail';
import { mouldsOf, shaping } from '../../../landmarks/bodies';
import { masonry } from '../../../landmarks/material';
import type { Model } from '../../../landmarks/models/model';
import type { Frame, Part } from '../../../part';
import type { Kit } from '../../../parts';
import { Moulds, type Stands } from '../../../mould';
import { friedensengel } from './angel';
import { chimney } from './chimney';
import { fountain } from './fountain';

export const STANDING: readonly Model[] = [friedensengel, chimney];

/** The models and the fountain; the masks of the hour and the floodlight are the landmarks' own.
 * Built in pieces: at every `yield` the picture that is already running draws a frame. */
export function* northStanding({
	height,
	renderer
}: Pick<Kit, 'height' | 'renderer'>): Generator<void, Part & Stands> {
	const { material, lamps, texture } = masonry(renderer);
	const object = new Group();
	object.name = 'Friedensengel and Muffatwerk';
	const moulded = function* (model: Model, detail: 0 | 1): Generator<void, Mesh> {
		const mesh = new Mesh(yield* shaping(model, detail, height), material);
		mesh.name = `${model.name} ${detail ? 'near' : 'far'}`;
		mesh.castShadow = mesh.receiveShadow = true;
		mesh.matrixAutoUpdate = false;
		object.add(mesh);
		return mesh;
	};
	const pairs: { model: Model; near: Mesh; far: Mesh }[] = [];
	for (const model of STANDING) {
		yield;
		const near = yield* moulded(model, 1);
		yield;
		pairs.push({ model, near, far: yield* moulded(model, 0) });
	}
	yield;
	const drawn = (model: Model) => pairs.find((p) => p.model === model)?.near.geometry;
	const bodies = new Moulds(mouldsOf(STANDING, height, drawn), height);
	yield;
	const water = fountain();
	object.add(water.object);
	return {
		layer: 'facades',
		object,
		indoors: bodies.indoors,
		update(frame: Frame) {
			const { air, camera, quality } = frame;
			bodies.near(frame);
			lamps.uHour.value = air.hour;
			lamps.uFlood.value = air.night * (air.hour > 0.5 && air.hour < 5 ? 0.35 : 1);
			for (const { model, near, far } of pairs) {
				near.visible = nearby(camera.position, model, quality);
				far.visible = !near.visible;
			}
			water.update(frame);
		},
		dispose() {
			for (const { near, far } of pairs) for (const mesh of [near, far]) mesh.geometry.dispose();
			water.dispose();
			for (const one of [material, texture]) one.dispose();
		}
	};
}
