// Rivers, streams and lakes: one surface for the water and the gravel under it, the walls that
// hold it, the stones in it, and its mirror. From here on waterAt() tells the baked truth.
//
// Boats keep the water out of their hull by drawing the opening of the hull once more with
// colorWrite: false and renderOrder: 4; the water itself has 5 and stops behind that lid.
import { Group, type Material, type Mesh, type Object3D, type Scene } from 'three';
import type { HeightAt } from '../../city/height';
import type { Arrays } from '../../city/pack';
import type { Part } from '../part';
import type { Pass } from '../render/pipeline';
import { answers } from './answer';
import type { Cells } from './cells';
import type { WaterMeta } from './file';
import { holes } from './holes';
import { feed, uniformsOf, type WaterUniforms, waterMaterial } from './material';
import { WaterMirror } from './mirror';
import { Patches } from './patches';
import { Sheet } from './sheet';
import { Stones } from './stones';
import { answer, type WaterAt } from './surface';
import { calm, tideAt } from './tide';
import { wakes } from './wakes';
import { buildWalls } from './walls';

export { HOLES_GLSL, holes } from './holes';
export { propsOn, type Prop } from './stones';
export { type Water, waterAt } from './surface';
export { wakes } from './wakes';
export { WAVE, waveAt, waveSpot } from './wave';

export type WaterKit = {
	scene: Scene;
	height: HeightAt;
	pass: (pass: Pass) => () => void;
	baked: { water: { meta: unknown; arrays: Arrays } };
	/** Water that others draw and answer for, such as the lake with its own bed and shore. */
	guests?: readonly Guest[];
};

/** Inside its places the city's water is neither drawn, nor cut out of the ground, nor asked. */
export type Guest = { holds: (x: number, z: number) => boolean; waterAt: WaterAt };

/** One question for all water: a guest answers for its own places. */
export function shared(own: WaterAt, guests: readonly Guest[]): WaterAt {
	if (!guests.length) return own;
	return (x, z, time, out) => {
		for (let i = 0; i < guests.length; i++)
			if (guests[i]!.holds(x, z)) return guests[i]!.waterAt(x, z, time, out);
		return own(x, z, time, out);
	};
}

/** The part, and what others may read their own ground or shader from. */
export type WaterPart = Part & { sheet: Cells; uniforms: WaterUniforms };

/** The water as it stands: its numbers, its two pictures, its surface, and what lies in it. */
export type Bed = {
	sheet: Cells;
	uniforms: WaterUniforms;
	material: Material;
	patches: Patches;
	walls: Object3D;
	stones: Stones;
	/** Answers where the sheet knows of no water, for a city whose river comes and goes. */
	beside?: WaterAt;
	/** Lets go of the walls. */
	dispose(): void;
};

export function buildWater({ scene, height, pass, baked, guests = [] }: WaterKit): WaterPart {
	const { meta, arrays } = baked.water;
	const sheet = new Sheet(meta as WaterMeta, arrays, height, true);
	const drawn = (x: number, z: number) => !guests.some((g) => g.holds(x, z));
	const uniforms = uniformsOf(sheet, drawn);
	const material = waterMaterial(uniforms);
	const patches = new Patches(sheet, sheet.bases, material);
	const walls: Mesh = buildWalls(sheet, drawn);
	const stones = new Stones(sheet, drawn);
	sheet.rest();
	const dispose = () => walls.geometry.dispose();
	return flowing(
		{ sheet, uniforms, material, patches, walls, stones, dispose },
		{ scene, pass, guests }
	);
}

/** Lets water run in its bed: from here on it is drawn, mirrors, and answers. */
export function flowing(
	{ sheet, uniforms, material, patches, walls, stones, beside, dispose }: Bed,
	{ scene, pass, guests = [] }: Pick<WaterKit, 'scene' | 'pass' | 'guests'>
): WaterPart {
	const tide = calm();
	const mirror = new WaterMirror(scene, uniforms);
	const object = new Group();
	object.name = 'water';
	object.add(patches.object, walls, stones.object);
	const leave = pass(mirror);
	holes.tHoleIndex.value = uniforms.tIndex.value;
	holes.tHoleBed.value = uniforms.tBed.value;
	holes.uHoleFrame.value.copy(uniforms.uFrame.value);
	holes.uHoleAtlas.value.copy(uniforms.uAtlas.value);
	holes.uHoles.value = 1;
	const own = answers(sheet, tide, wakes);
	const all: WaterAt = beside
		? (x, z, time, out) => own(x, z, time, out) ?? beside(x, z, time, out)
		: own;
	answer(shared(all, guests));
	return {
		layer: 'map',
		object,
		sheet,
		uniforms,
		update({ air, time, camera, look, quality }) {
			tideAt(tide, air, time);
			wakes.update(time, look.x, look.z);
			feed(uniforms, tide, wakes, air);
			patches.update(camera);
			stones.update({ camera, air, quality });
			mirror.asleep = !object.visible || patches.seen === 0;
		},
		dispose() {
			answer(null);
			holes.uHoles.value = 0;
			holes.tHoleIndex.value = holes.tHoleBed.value = null;
			// First of all, or its next picture would send all of this to the card again.
			leave();
			patches.dispose();
			stones.dispose();
			dispose();
			for (const u of Object.values(uniforms)) {
				const v = u.value as { isTexture?: boolean; dispose?: () => void } | number;
				if (typeof v === 'object' && v.isTexture) v.dispose?.();
			}
			material.dispose();
		}
	};
}
