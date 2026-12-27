// The inner courtyards and the gateways into them, as one part of the city. Whoever adds something
// to them puts a stage on the list: it gets the plan of all ways and yards (plan.ts) and the
// houses, and is told about every frame.
import { Group, type Object3D } from 'three';
import type { Blocks } from '../facades/blocks';
import type { Indoors } from '../move/space';
import type { Frame } from '../part';
import type { Build, Kit } from '../parts';
import { courtStage } from './court';
import { buildGates } from './gate';
import { waysIn, yardsIn, type WayIn, type Yard } from './plan';

export type YardSite = {
	kit: Kit;
	ways: readonly WayIn[];
	yards: readonly Yard[];
	/** The houses, and the material of their faces: `blocks.skin`. */
	blocks: Blocks;
};
export type Stage = (site: YardSite) => {
	object: Object3D;
	/** What a walker cannot walk through. */
	indoors?: Indoors;
	update(frame: Frame): void;
	dispose(): void;
};

const STAGES: Stage[] = [buildGates, courtStage];

export const buildYards: Build = (kit) => {
	const object = new Group();
	object.name = 'yards';
	const arrays = kit.baked.buildings.arrays;
	const blocks = kit.scene.getObjectByName('blocks') as Blocks | undefined;
	const site = blocks && {
		...{ kit, blocks },
		...{ ways: waysIn(arrays, kit.height), yards: yardsIn(arrays) }
	};
	// Without houses there is nothing to lead through.
	const parts = site ? STAGES.map((stage) => stage(site)) : [];
	for (const part of parts) object.add(part.object);
	const solid = parts.flatMap((part) => part.indoors ?? []);
	const indoors: Indoors = {
		floor: () => null,
		free: (x, y, z) => (solid.some((s) => s.free(x, y, z) === false) ? false : null)
	};
	return {
		layer: 'facades',
		object,
		indoors,
		update: (frame) => {
			for (const part of parts) part.update(frame);
		},
		dispose: () => {
			for (const part of parts) part.dispose();
		}
	};
};
