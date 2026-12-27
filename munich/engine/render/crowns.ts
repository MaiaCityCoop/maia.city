// How much of the sky trees hide. Crowns let light through, so they cannot stand in the map of
// heights with the houses; they get a small picture of their own: how much of a place lies under
// leaves, and how high the top of the crown is. Worked out once from where the trees stand.
import {
	DataTexture,
	DataUtils,
	HalfFloatType,
	LinearFilter,
	LinearMipmapLinearFilter,
	RGFormat
} from 'three';
import { WORLD } from '../../city/geo';
import type { HeightAt } from '../../city/height';
import type { Season } from '../../film/types';
import { once } from './once';

/** Where a tree stands, how high it is and how far its crown spans, in metres. */
export type Crown = { x: number; z: number; tall: number; wide: number };

export const SIDE = 1024;
export const REACH = Math.max(WORLD.maxX - WORLD.minX, WORLD.maxZ - WORLD.minZ) / 2;
const MIDDLE = [(WORLD.minX + WORLD.maxX) / 2, (WORLD.minZ + WORLD.maxZ) / 2] as const;
const TEXEL = (2 * REACH) / SIDE;
/** Points looked at in each texel, a side. */
const FINE = 10;

/** Share of the sky a closed crown takes. */
export const LEAFY: Record<Season, number> = {
	spring: 0.5,
	summer: 0.7,
	autumn: 0.55,
	winter: 0.25
};

export type CrownMap = { cover: Float32Array; top: Float32Array };

/** Share of a texel that a round crown covers. */
function share(cx: number, cz: number, r: number, i: number, j: number): number {
	let on = 0;
	// Ten million points for all trees: squares are compared, no root is drawn.
	for (let b = 0; b < FINE; b++) {
		const v = j + (b + 0.5) / FINE - cz;
		for (let a = 0; a < FINE; a++) {
			const u = i + (a + 0.5) / FINE - cx;
			if (u * u + v * v < r * r) on++;
		}
	}
	return on / (FINE * FINE);
}

export function crownPicture(trees: readonly Crown[], height: HeightAt): CrownMap {
	const cover = new Float32Array(SIDE * SIDE);
	const top = new Float32Array(SIDE * SIDE);
	for (const { x, z, tall, wide } of trees) {
		const [cx, cz] = [(x - MIDDLE[0] + REACH) / TEXEL, (z - MIDDLE[1] + REACH) / TEXEL];
		const r = wide / 2 / TEXEL;
		if (cx < r || cz < r || cx >= SIDE - r || cz >= SIDE - r) continue;
		const up = height(x, z) + tall;
		for (let j = Math.floor(cz - r); j <= cz + r; j++)
			for (let i = Math.floor(cx - r); i <= cx + r; i++) {
				const own = share(cx, cz, r, i, j);
				if (!own) continue;
				const at = j * SIDE + i;
				// The height is that of the leaves alone, however little of the texel they fill.
				const both = cover[at]! + own;
				top[at] = (top[at]! * cover[at]! + up * own) / both;
				cover[at] = Math.min(1 - (1 - cover[at]!) * (1 - own), 1);
			}
	}
	return { cover, top };
}

export function crownAt({ cover, top }: CrownMap, x: number, z: number) {
	const i = Math.floor((x - MIDDLE[0] + REACH) / TEXEL);
	const j = Math.floor((z - MIDDLE[1] + REACH) / TEXEL);
	return { cover: cover[j * SIDE + i]!, top: top[j * SIDE + i]! };
}

/** Cover, and height times cover: so a mixture of leaves and no leaves still knows its height. */
export function crownTexture({ cover, top }: CrownMap): DataTexture {
	const out = new Uint16Array(SIDE * SIDE * 2);
	for (let i = 0; i < cover.length; i++) {
		out[i * 2] = DataUtils.toHalfFloat(cover[i]!);
		out[i * 2 + 1] = DataUtils.toHalfFloat(cover[i]! * top[i]!);
	}
	const texture = new DataTexture(out, SIDE, SIDE, RGFormat, HalfFloatType);
	texture.minFilter = LinearMipmapLinearFilter;
	texture.magFilter = LinearFilter;
	texture.generateMipmaps = true;
	texture.needsUpdate = true;
	return once(texture);
}

export const CROWNS_GLSL = /* glsl */ `
uniform sampler2D tCrowns;
/** Share of the sky a closed crown takes in this season; 0 while there are no trees. */
uniform float uLeafy;
/** Cover, and metres from the city's zero to the top. */
vec2 crownOver(vec2 at, float wide) {
	vec2 spot = (at - vec2(${(MIDDLE[0] - REACH).toFixed(1)}, ${(MIDDLE[1] - REACH).toFixed(1)})) / ${(2 * REACH).toFixed(1)};
	vec2 c = textureLod(tCrowns, spot, max(log2(wide / ${TEXEL.toFixed(3)}), 0.0)).rg;
	return vec2(c.r, c.g / max(c.r, 1e-3));
}
`;
