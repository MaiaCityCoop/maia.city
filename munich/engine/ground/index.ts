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
import { layMeshes } from './mesh';
import { paintPictures, SIDE } from './pictures';
import { carry, FULL } from '../render/carry';
import { once } from '../render/once';
import { made, pause } from '../render/queue';

/** The pictures of tar, stone, gravel and turf. */
export function* paving(): Generator<void, DataArrayTexture> {
	const side = Math.min(SIDE, carry.side);
	const texture = new DataArrayTexture(yield* paintPictures(side), side, side, LAYERS.length);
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

type Ground = { object: Group; material: MeshStandardMaterial };
/** The ground and its material, which whoever grows the grass on it may take further. It is laid
 * piece by piece, so that a phone can let go of one before it makes the next. */
export function* layPieces(
	arrays: Arrays,
	height: HeightAt,
	far?: (x: number, z: number) => boolean
): Generator<void, Ground> {
	const stones = yield* paving();
	const field = yield* pause(fieldTexture(arrays.field as Uint8Array));
	// A phone has no room for the file's copy beside it, and nobody else asks for that.
	if (carry.side < FULL.side) delete arrays.field;
	const material = groundMaterial(stones, field);
	return { object: yield* layMeshes(arrays, height, material, far), material };
}

/** The same at once, for whoever has no picture running meanwhile. */
export const buildGround = (arrays: Arrays, height: HeightAt): Ground =>
	made(layPieces(arrays, height));
