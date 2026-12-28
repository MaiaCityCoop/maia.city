// The two pictures white water is made of (grown.ts), for the graphics card.
import {
	DataTexture,
	LinearFilter,
	LinearMipmapLinearFilter,
	RepeatWrapping,
	RGBAFormat,
	UnsignedByteType
} from 'three';
import { atOnce, type Turn } from '../../part';
import { type Grain, growing, SIDE } from './grown';

export { type Grain, grow, growing, SIDE, STEEPEST } from './grown';

function texture(data: Uint8Array): DataTexture {
	const t = new DataTexture(
		data as Uint8Array<ArrayBuffer>,
		SIDE,
		SIDE,
		RGBAFormat,
		UnsignedByteType
	);
	t.wrapS = t.wrapT = RepeatWrapping;
	t.magFilter = LinearFilter;
	t.minFilter = LinearMipmapLinearFilter;
	t.generateMipmaps = true;
	t.anisotropy = 8;
	t.needsUpdate = true;
	return t;
}

export type Textures = { matter: DataTexture; lean: DataTexture };
export const texturesOf = ({ matter, lean }: Grain): Textures => ({
	...{ matter: texture(matter), lean: texture(lean) }
});
export const grainTextures = async (turn: Turn = atOnce): Promise<Textures> =>
	texturesOf(await turn(() => growing()));
