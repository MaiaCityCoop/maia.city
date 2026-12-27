// Streets, squares, lawns and water: one seamless ground, cut in the bake and paved here.
import {
	DataArrayTexture,
	DataTexture,
	type Group,
	LinearFilter,
	LinearMipmapLinearFilter,
	type MeshStandardMaterial,
	RepeatWrapping,
	RGBAFormat
} from 'three';
import type { HeightAt } from '../../city/height';
import type { Arrays } from '../../city/pack';
import { FIELD, LAYERS } from './kinds';
import { groundMaterial } from './material';
import { meshes } from './mesh';
import { pictures, SIDE } from './pictures';
import { once } from '../render/once';

function paving(): DataArrayTexture {
	const texture = new DataArrayTexture(pictures(), SIDE, SIDE, LAYERS.length);
	texture.format = RGBAFormat;
	texture.wrapS = texture.wrapT = RepeatWrapping;
	texture.minFilter = LinearMipmapLinearFilter;
	texture.magFilter = LinearFilter;
	texture.generateMipmaps = true;
	texture.anisotropy = 8;
	texture.needsUpdate = true;
	return once(texture);
}

/** The field's four maps lie one after the other in the file; the card wants them side by side. */
function fieldTexture(packed: Uint8Array): DataTexture {
	const all = FIELD.size * FIELD.size;
	const out = new Uint8Array(all * 4);
	for (let c = 0; c < 4; c++)
		for (let i = 0; i < all; i++)
			out[i * 4 + c] = Math.min(packed[c * all + i]! * FIELD.steps[c]!, 255);
	const texture = new DataTexture(out, FIELD.size, FIELD.size, RGBAFormat);
	texture.minFilter = texture.magFilter = LinearFilter;
	texture.needsUpdate = true;
	return once(texture);
}

/** The ground and its material, which whoever grows the grass on it may take further. */
export function buildGround(
	arrays: Arrays,
	height: HeightAt
): { object: Group; material: MeshStandardMaterial } {
	const field = fieldTexture(arrays.field as Uint8Array);
	const material = groundMaterial(paving(), field);
	return { object: meshes(arrays, height, material), material };
}
