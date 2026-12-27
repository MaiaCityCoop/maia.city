// The skins of all houses on the card (slim.ts), in one picture of whole numbers. It gets its size
// once and never grows; a sheet writes its rows when it comes, and whoever comes after it writes
// over them. The page keeps none of the numbers.
import { DataTexture, NearestFilter, RGBAIntegerFormat, UnsignedIntType, Vector2 } from 'three';
import type { WebGLRenderer } from 'three';
import type { Corners } from '../../facades/material';
import type { Sheet } from '../contract';
import { DOTS, WIDE } from './slim';

export const blank = (words: Uint32Array | null, wide: number, high: number): DataTexture => {
	const picture = new DataTexture(words, wide, high, RGBAIntegerFormat, UnsignedIntType);
	picture.internalFormat = 'RGBA32UI';
	picture.minFilter = picture.magFilter = NearestFilter;
	picture.needsUpdate = true;
	return picture;
};

export class Skins {
	readonly picture: DataTexture;
	private readonly at = new Vector2();

	constructor(
		private readonly renderer: WebGLRenderer,
		readonly rows: number
	) {
		this.picture = blank(null, WIDE * DOTS, rows);
		this.picture.name = 'skins of the houses';
		// The card makes room for it, and nothing is sent.
		this.picture.source.dataReady = false;
	}

	write({ first, many, words }: NonNullable<Sheet['skins']>): void {
		if (first + many > this.rows) throw new Error('these skins lie outside their picture');
		const own = blank(words, WIDE * DOTS, many);
		this.renderer.copyTextureToTexture(own, this.picture, null, this.at.set(0, first));
		own.dispose();
	}

	/** How a corner finds its skin. */
	get corners(): Corners {
		return { ...CORNERS, uniforms: { uSkins: { value: this.picture } } };
	}

	dispose(): void {
		this.picture.dispose();
	}
}

/** Two numbers of sixteen bits, or four of eight, out of one word. */
const CORNERS = {
	name: ' with skins',
	head: /* glsl */ `
attribute vec2 aAt;
attribute uint aSkin;
uniform highp usampler2D uSkins;
flat varying vec4 vSize, vRows, vPane, vKind;
flat varying vec3 vTint;
varying vec2 vAt;
vec4 shorts(uvec2 w) {
	return vec4(float(w.x & 65535u), float(w.x >> 16), float(w.y & 65535u), float(w.y >> 16));
}
vec4 bytes(uint w) {
	return vec4(float(w & 255u), float((w >> 8) & 255u), float((w >> 16) & 255u), float(w >> 24));
}
`,
	vertex: /* glsl */ `
ivec2 skinAt = ivec2(int(aSkin % ${WIDE}u) * ${DOTS}, int(aSkin / ${WIDE}u));
uvec4 skinA = texelFetch(uSkins, skinAt, 0), skinB = texelFetch(uSkins, skinAt + ivec2(1, 0), 0);
vec4 aSize = shorts(skinA.xy), aRows = shorts(skinA.zw);
vec4 aPane = bytes(skinB.x), aKind = bytes(skinB.y);
vTint = bytes(skinB.z).rgb / 255.0;
`,
	seen: 'flat varying vec3 vTint;',
	colour: 'diffuseColor.rgb = vTint;\n'
};
