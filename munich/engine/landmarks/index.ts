// The buildings everyone knows, modelled one by one. Each is moulded twice: for the skyline when
// the city opens, and for the street when somebody comes near. Only one of the two is ever drawn.
import { Group, Mesh } from 'three';
import type { HeightAt } from '../../city/height';
import type { Frame, Part } from '../part';
import type { Kit } from '../parts';
import { Moulds, type Stands } from '../mould';
import { mouldsOf, shapeOf } from './bodies';
import { nearby, toEdge } from './detail';
import { masonry } from './material';
import { MODELS } from './models';
import type { Model } from './models/model';
import { openPassages } from './passages';

type Pair = { model: Model; near: Mesh | null; far: Mesh };

/** Metres before the small parts show at which they are moulded, and at which they are let go. */
const [AHEAD, GONE] = [90, 700];

function mould(model: Model, detail: 0 | 1, ground: HeightAt): Mesh {
	const mesh = new Mesh(shapeOf(model, detail, ground));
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

/** `models`: which of them; the city takes them all. */
export const buildLandmarks = (
	{ height, renderer, walls }: Kit,
	models = MODELS
): Part & Stands => {
	openPassages(walls.list);
	const { material, lamps, texture } = masonry(renderer);
	const object = new Group();
	object.name = 'landmarks';
	const show = (model: Model, detail: 0 | 1): Mesh => {
		const mesh = mould(model, detail, height);
		mesh.material = material;
		object.add(mesh);
		return mesh;
	};
	const pairs: Pair[] = models.map((model) => ({ model, near: null, far: show(model, 0) }));
	const drawn = (model: Model) => pairs.find((p) => p.model === model)?.near?.geometry;
	const bodies = new Moulds(mouldsOf(models, height, drawn), height);
	/** Moulds what will soon be near: one in a frame, or all at once for a still picture. */
	const prepare = ({ camera, dt }: Frame, seen: (m: Model) => boolean) => {
		let free = true;
		for (const pair of pairs) {
			const off = toEdge(camera.position, pair.model);
			if (pair.near && off > GONE) {
				object.remove(pair.near);
				pair.near.geometry.dispose();
				pair.near = null;
			}
			const wanted = seen(pair.model) || off < AHEAD + Math.min(pair.model.near ?? 170, 170);
			if (pair.near || !wanted || !(free || !dt)) continue;
			pair.near = show(pair.model, 1);
			free = false;
		}
	};
	return {
		layer: 'facades',
		object,
		indoors: bodies.indoors,
		update(frame: Frame) {
			const { camera, air, quality } = frame;
			const seen = (model: Model) => nearby(camera.position, model, quality);
			prepare(frame, seen);
			bodies.near(frame);
			lamps.uHour.value = air.hour;
			lamps.uBloom.value = BLOOM[air.season];
			lamps.uFlood.value = flood(air.hour, air.night);
			for (const { model, near, far } of pairs) {
				if (near) near.visible = seen(model);
				far.visible = !near?.visible;
			}
		},
		dispose() {
			for (const { near, far } of pairs) {
				near?.geometry.dispose();
				far.geometry.dispose();
			}
			material.dispose();
			texture.dispose();
		}
	};
};
