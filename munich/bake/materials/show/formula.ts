// The surfaces as formulas drew them before, to put beside the photographed ones: the pictures of
// the landmarks and of the ground, each in the colour it is used in.
import {
	type BufferGeometry,
	DataArrayTexture,
	Float32BufferAttribute,
	LinearFilter,
	LinearMipmapLinearFilter,
	MeshStandardMaterial,
	RepeatWrapping,
	type WebGLRenderer
} from 'three';
import { KINDS, kindOf, type Kind } from '../../../engine/ground/kinds';
import { pictures } from '../../../engine/ground/pictures';
import { skin, type LayerName } from '../../../engine/landmarks/kit/skins';
import { masonry } from '../../../engine/landmarks/material';
import { lookOf, type MaterialName } from '../../../engine/materials/names';

type Old = { skin: LayerName; colour?: number } | { ground: Kind };
const OLD: Record<MaterialName, Old> = {
	brick: { skin: 'brick', colour: 0x9b5a47 },
	plaster: { skin: 'plaster', colour: 0xcdbf9f },
	plasterRough: { skin: 'plaster', colour: 0xc4baa6 },
	stucco: { skin: 'plain' },
	sandstone: { skin: 'rustic', colour: 0xc2ae84 },
	ashlar: { skin: 'ashlar', colour: 0xaea38d },
	tufa: { skin: 'ashlar', colour: 0x9f9684 },
	setts: { ground: 'setts' },
	settsFan: { ground: 'setts' },
	slabs: { ground: 'slabs' },
	granite: { ground: 'kerb' },
	asphalt: { ground: 'road' },
	asphaltPatched: { ground: 'road' },
	tiles: { skin: 'tiles', colour: 0x965f4a },
	copper: { skin: 'copper', colour: 0x7fa392 },
	zinc: { skin: 'plain' },
	oak: { skin: 'planks', colour: 0x4a3323 },
	floorboards: { skin: 'planks' },
	parquet: { skin: 'planks' },
	solnhofen: { ground: 'slabs' },
	marbleRed: { skin: 'plain' },
	marbleGrey: { skin: 'plain' },
	marbleWhite: { skin: 'plain' },
	gold: { skin: 'plain', colour: 0xd9a63a },
	gravel: { ground: 'gravel' },
	lawn: { ground: 'grass' },
	bark: { skin: 'plain' },
	velvet: { skin: 'plain' },
	glassDirt: { skin: 'panes' }
};

let paving: DataArrayTexture | undefined;
function groundMaterial(kind: Kind): MeshStandardMaterial {
	if (!paving) {
		const all = pictures();
		const side = 1024;
		paving = new DataArrayTexture(all, side, side, all.length / (side * side * 4));
		paving.wrapS = paving.wrapT = RepeatWrapping;
		paving.magFilter = LinearFilter;
		paving.minFilter = LinearMipmapLinearFilter;
		paving.generateMipmaps = true;
		paving.anisotropy = 8;
		paving.needsUpdate = true;
	}
	const look = KINDS[kindOf(kind)]!;
	const made = new MeshStandardMaterial({ color: look.colour, roughness: look.rough });
	made.onBeforeCompile = (shader) => {
		shader.uniforms.uPaving = { value: paving };
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nvarying vec2 vAt;')
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = uv;');
		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <common>',
				'#include <common>\nvarying vec2 vAt;\nuniform sampler2DArray uPaving;'
			)
			.replace(
				'#include <color_fragment>',
				`vec4 pic = texture(uPaving, vec3(vAt / ${look.tile.toFixed(2)}, ${look.layer}.0));
				diffuseColor.rgb *= pic.b * 2.0;`
			)
			.replace(
				'#include <normal_fragment_maps>',
				`vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
				vec2 s0 = dFdx(vAt), s1 = dFdy(vAt);
				vec3 a = cross(q1, normal), b = cross(normal, q0);
				vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
				vec2 lean = (pic.rg * 2.0 - 1.0) * ${look.bump.toFixed(2)};
				normal = normalize(normal + (T * lean.x + B * lean.y) * inversesqrt(max(dot(T, T), dot(B, B))));`
			);
	};
	made.customProgramCacheKey = () => `old ${kind}`;
	return made;
}

let landmark: MeshStandardMaterial | undefined;
/** The former material of a surface; the shape needs its uv in metres. */
export function formula(name: MaterialName, shape: BufferGeometry, renderer: WebGLRenderer) {
	const old = OLD[name];
	if ('ground' in old) return groundMaterial(old.ground);
	landmark ??= masonry(renderer).material;
	const { layer, span, tint } = skin(old.skin, old.colour ?? lookOf(name).colour);
	const uv = shape.getAttribute('uv');
	const [at, tints] = [[] as number[], [] as number[]];
	for (let i = 0; i < uv.count; i++) {
		at.push(uv.getX(i) / span, uv.getY(i) / span, layer);
		tints.push(...tint.map(Math.sqrt), 0);
	}
	shape.setAttribute('aSkin', new Float32BufferAttribute(at, 3));
	shape.setAttribute('aTint', new Float32BufferAttribute(tints, 4));
	return landmark;
}
