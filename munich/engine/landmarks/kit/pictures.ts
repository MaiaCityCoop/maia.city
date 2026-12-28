// The pictures on the landmarks' walls (paint.ts) as the graphics card takes them.
import {
	DataArrayTexture,
	LinearFilter,
	LinearMipmapLinearFilter,
	RepeatWrapping,
	RGBAFormat,
	UnsignedByteType
} from 'three';
import { once } from '../../render/once';
import { pixels, SIZE } from './paint';
import { LAYERS } from './skins';

/** `painted` is what somebody else has drawn already. */
export function pictures(anisotropy: number, painted = pixels()): DataArrayTexture {
	const texture = new DataArrayTexture(painted, SIZE, SIZE, LAYERS.length);
	texture.format = RGBAFormat;
	texture.type = UnsignedByteType;
	texture.wrapS = texture.wrapT = RepeatWrapping;
	texture.magFilter = LinearFilter;
	texture.minFilter = LinearMipmapLinearFilter;
	texture.generateMipmaps = true;
	texture.anisotropy = anisotropy;
	texture.needsUpdate = true;
	return once(texture);
}
