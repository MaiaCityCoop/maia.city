// The ground's own material (engine/ground/material.ts), told to read corners of twelve bytes, a
// field that rolls along with the eye, and for the far ground a picture of what lies where. What a
// stone, a lane or a lawn looks like is decided there, in the same lines as for the whole city.
import {
	DataTexture,
	type MeshStandardMaterial,
	NearestFilter,
	NearestMipmapNearestFilter,
	RedFormat,
	UnsignedByteType,
	Vector4
} from 'three';
import type { WebGLProgramParametersWithUniforms } from 'three';
import { WORLD } from '../../../city/geo';
import { KINDS, kindOf } from '../../ground/kinds';
import { groundMaterial } from '../../ground/material';
import { DOT, DOTS, MOST } from './far';
import { ROLLED, type Rolling } from './rolling';

type Shader = WebGLProgramParametersWithUniforms;
type Swap = readonly [from: string | RegExp, to: string];

/** Puts other lines in the place of some of the shader; an error if those are not there any more. */
function swapped(text: string, swaps: readonly Swap[]): string {
	return swaps.reduce((out, [from, to]) => {
		const next = out.replace(from, () => to);
		if (next === out) throw new Error(`the ground's shader has no ${from} any more`);
		return next;
	}, text);
}

const FIELD: readonly Swap[] = [
	['uniform sampler2D uField;', ROLLED],
	[/return texture2D\(uField, \(at - [^;]+;/, 'return rolled(at);'],
	[/textureLod\(uField, \(middle - [^;]+\.b;/, 'rolled(middle).b;']
];
const LEAN = /* glsl */ `
	vec2 leans = (aHow.zw - 128.0) / 127.0;
	vec3 objectNormal = vec3(leans.x, sqrt(max(1.0 - dot(leans, leans), 0.0)), leans.y);`;

/** Corners as stream/ground/lay.ts writes them. */
const NEAR: readonly Swap[] = [
	['attribute vec4 paved;', 'attribute vec4 aAt;\nattribute vec4 aHow;\nvec4 paved;'],
	[
		'#include <beginnormal_vertex>',
		`${LEAN}
		paved = vec4(aHow.xy, 0.0, 0.0);
		if (aHow.x > 127.5) { paved.x -= 128.0; paved.z = 1.0; objectNormal.y = 0.0; }`
	],
	[
		'#include <begin_vertex>',
		`int cellHere = int(aAt.w + 0.5);
		vec2 cellFrom = vec2(cellHere & 31, (cellHere >> 5) & 31) * 32.0;
		vec2 cellAt = cellFrom + aAt.xz / 65535.0 * float(32 << (cellHere >> 10));
		vec3 transformed = vec3(cellAt.x, aAt.y * 0.001, cellAt.y);`
	]
];

/** The far ground: a tile whose own ground is there lies under it, as dark as a crack. */
const FAR: readonly Swap[] = [
	[
		'attribute vec4 paved;',
		`attribute float aDeep;
		attribute vec4 aHow;
		uniform vec4 uThere[${MOST / 4}];
		varying float vSunk;
		vec4 paved;`
	],
	['#include <beginnormal_vertex>', `${LEAN}\npaved = vec4(0.0);`],
	[
		'#include <begin_vertex>',
		`int tileHere = int(aHow.x + 0.5);
		vSunk = uThere[tileHere >> 2][tileHere & 3];
		vec3 transformed = vec3(position.x, mix(position.y, aDeep, vSunk), position.z);`
	]
];
const f = (v: number) => v.toFixed(1);
/** What the ground's shader is told by its corners else: here it asks the picture, and mixes the
 * tones of the four dots around it. From higher up it takes the coarser pictures. */
const PAINTED: readonly Swap[] = [
	[
		/varying vec4 vPaved;\s+varying vec4 vTone;\s+varying vec3 vPicture;/,
		`vec4 vPaved, vTone;
vec3 vPicture;
float farGreen;
varying float vSunk;
uniform sampler2D uKinds;
uniform vec4 uTones[${KINDS.length}];
uniform vec3 uPictures[${KINDS.length}];
int kindAt(ivec2 i, int level) {
	ivec2 all = ivec2(${DOTS[0]}, ${DOTS[1]}) >> level;
	if (any(lessThan(i, ivec2(0))) || any(greaterThanEqual(i, all))) return ${kindOf('grass')};
	return int(texelFetch(uKinds, i, level).r * 255.0 + 0.5);
}
void painted(vec2 at) {
	vec2 p = (at - vec2(${f(WORLD.minX)}, ${f(WORLD.minZ)})) / ${f(DOT)};
	float wide = sqrt(length(dFdx(p)) * length(dFdy(p)));
	int level = clamp(int(log2(max(wide, 1.0)) + 0.5), 0, 3);
	p = p / float(1 << level) - 0.5;
	ivec2 i = ivec2(floor(p));
	vec2 off = p - floor(p);
	int most = ${kindOf('groove')};
	float best = -1.0;
	vTone = vec4(0.0);
	farGreen = 0.0;
	for (int k = 0; k < 4 && vSunk < 0.5; k++) {
		ivec2 d = ivec2(k & 1, k >> 1);
		vec2 w = mix(1.0 - off, off, vec2(d));
		int kind = kindAt(i + d, level);
		float much = w.x * w.y;
		vTone += uTones[kind] * much;
		if (kind == ${kindOf('grass')} || kind == ${kindOf('tramgrass')}) farGreen += much;
		if (much > best) { best = much; most = kind; }
	}
	if (vSunk > 0.5) vTone = uTones[most];
	vPaved = vec4(float(most), 1.0, 0.0, 0.0);
	vPicture = uPictures[most];
}`
	],
	['#include <map_fragment>', 'painted(vCity.xz);\n#include <map_fragment>']
];

/** Lets one more hand at a material's shader, after all that were there before. */
function further(
	material: MeshStandardMaterial,
	name: string,
	uniforms: object,
	vertex: readonly Swap[],
	fragment: readonly Swap[]
): MeshStandardMaterial {
	const { onBeforeCompile, customProgramCacheKey } = material;
	material.onBeforeCompile = (shader: Shader, renderer) => {
		onBeforeCompile.call(material, shader, renderer);
		Object.assign(shader.uniforms, uniforms);
		shader.vertexShader = swapped(shader.vertexShader, vertex);
		shader.fragmentShader = swapped(shader.fragmentShader, fragment);
	};
	material.customProgramCacheKey = () => `${customProgramCacheKey.call(material)} ${name}`;
	material.name = `ground, ${name}`;
	return material;
}

type Stones = Parameters<typeof groundMaterial>[0];
export const nearGround = (stones: Stones, field: Rolling): MeshStandardMaterial =>
	further(groundMaterial(stones, field.window), 'streamed', field.uniforms, NEAR, FIELD);

/** Says of every tile whether its own ground is there. */
export class There {
	readonly uniform = { value: Array.from({ length: MOST / 4 }, () => new Vector4(0, 0, 0, 0)) };
	constructor(private readonly order: readonly string[]) {}
	set(tile: string, there: boolean): void {
		const k = this.order.indexOf(tile);
		if (k >= 0) this.uniform.value[k >> 2]!.setComponent(k & 3, there ? 1 : 0);
	}
}

/** What lies where, at every size: one byte a dot. */
export function kindsPicture(levels: readonly Uint8Array[]): DataTexture {
	const [wide, high] = DOTS;
	const made = new DataTexture(levels[0]!, wide, high, RedFormat, UnsignedByteType);
	made.name = 'the far ground';
	made.mipmaps = levels.map((data, k) => ({ data, width: wide >> k, height: high >> k }));
	made.generateMipmaps = false;
	made.magFilter = NearestFilter;
	made.minFilter = NearestMipmapNearestFilter;
	made.needsUpdate = true;
	return made;
}

export const farGround = (
	stones: Stones,
	field: Rolling,
	kinds: DataTexture,
	there: There
): MeshStandardMaterial =>
	further(
		groundMaterial(stones, field.window),
		'from afar',
		{ ...field.uniforms, uKinds: { value: kinds }, uThere: there.uniform },
		FAR,
		[...FIELD, ...PAINTED]
	);
/** How much of a place is lawn, for the meadow (engine/meadow/ground.ts). */
export const GREEN = { near: 'IS_GREEN ? 1.0 : 0.0', far: 'farGreen' } as const;
