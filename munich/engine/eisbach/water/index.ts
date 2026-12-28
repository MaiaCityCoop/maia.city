// The water of the Eisbach wave: the running sheet, what flies over it, and the wet foot of the
// walls. Its shape is the plan's, so that whoever rides the wave stands on what one sees.
import { type BufferGeometry, Group, Mesh, type WebGLRenderer } from 'three';
import type { Frame, Part } from '../../part';
import type { EisbachBuild } from '..';
import { WAVE } from '../plan';
import { foot } from './foot';
import { grainTextures, type Textures } from './grain';
import { tellWater, waterMaterial, waterUniforms } from './material';
import { sheet, sheetFor } from './sheet';
import { Spray } from './spray';

/** Drops are too small to be seen from further off. */
const SPRAY = 80;

export const build: EisbachBuild = async ({ renderer, turn }) =>
	flowing(await grainTextures(turn), renderer);

export function flowing({ matter, lean }: Textures, renderer: WebGLRenderer): Part {
	const uniforms = waterUniforms(matter, lean);
	const material = waterMaterial(uniforms);
	// Each sheet is made when it is first looked at: a phone never needs the finest.
	const sheets = new Map<readonly number[], BufferGeometry>();
	const water = new Mesh<BufferGeometry>(undefined, material);
	water.receiveShadow = true;
	const object = new Group();
	object.name = 'eisbach-water';
	object.add(water);
	const spray = new Spray(uniforms, renderer);
	const wet = foot(uniforms);
	object.add(wet, spray.mesh);
	return {
		layer: 'map',
		object,
		update(frame: Frame) {
			const { x, y, z } = frame.camera.position;
			const away = Math.hypot(x - WAVE.at[0], y, z - WAVE.at[1]);
			const fits = sheetFor(away, frame.quality);
			if (!sheets.has(fits)) sheets.set(fits, sheet(fits[0], fits[1]));
			water.geometry = sheets.get(fits)!;
			uniforms.uRays!.value = frame.quality === 'low' ? 0 : 1;
			spray.mesh.visible = wet.visible = away < SPRAY;
			tellWater(uniforms, frame);
			spray.update(frame);
		},
		dispose() {
			spray.dispose();
			wet.geometry.dispose();
			wet.material.dispose();
			for (const geometry of sheets.values()) geometry.dispose();
			material.dispose();
			matter.dispose();
			lean.dispose();
		}
	};
}
