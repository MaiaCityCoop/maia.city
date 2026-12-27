// The buildings everyone knows, modelled one by one. Each is moulded twice: once for the street
// and once for the skyline, and only one of the two is ever drawn.
import { Group, Mesh } from 'three';
import type { HeightAt } from '../../city/height';
import type { Frame } from '../part';
import type { Build } from '../parts';
import { nearby } from './detail';
import { Clay } from './kit/clay';
import { masonry } from './material';
import { MODELS } from './models';
import type { Model } from './models/model';
import { openPassages } from './passages';

type Pair = { model: Model; near: Mesh; far: Mesh };

function mould(model: Model, detail: 0 | 1, ground: HeightAt): Mesh {
	const clay = new Clay(detail);
	model.make(clay, ground);
	const mesh = new Mesh(clay.geometry());
	mesh.name = `${model.name} ${detail ? 'near' : 'far'}`;
	mesh.castShadow = true;
	mesh.receiveShadow = true;
	mesh.matrixAutoUpdate = false;
	return mesh;
}

/** Lamps come on at dusk; after midnight the city turns most of them off. */
const flood = (hour: number, night: number) => night * (hour > 0.5 && hour < 5 ? 0.35 : 1);

/** How much of the window boxes is in flower. */
const BLOOM = { spring: 0.7, summer: 1, autumn: 0.75, winter: 0 };

export const buildLandmarks: Build = ({ height, renderer, walls }) => {
	openPassages(walls.list);
	const { material, lamps, texture } = masonry(renderer);
	const object = new Group();
	object.name = 'landmarks';
	const pairs: Pair[] = MODELS.map((model) => {
		const pair = { model, near: mould(model, 1, height), far: mould(model, 0, height) };
		for (const mesh of [pair.near, pair.far]) mesh.material = material;
		object.add(pair.near, pair.far);
		return pair;
	});
	return {
		layer: 'facades',
		object,
		update({ camera, air, quality }: Frame) {
			lamps.uHour.value = air.hour;
			lamps.uBloom.value = BLOOM[air.season];
			lamps.uFlood.value = flood(air.hour, air.night);
			for (const { model, near, far } of pairs) {
				near.visible = nearby(camera.position, model, quality);
				far.visible = !near.visible;
			}
		},
		dispose() {
			for (const { near, far } of pairs) {
				near.geometry.dispose();
				far.geometry.dispose();
			}
			material.dispose();
			texture.dispose();
		}
	};
};
