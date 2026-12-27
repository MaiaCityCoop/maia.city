// What the streamed houses are painted with. Near ones wear the city's own faces (facades); far
// ones have a colour for their walls and one for their roof, mixed as the near ones look when a
// window is smaller than a pixel, so that nobody sees the one take the place of the other.
import {
	BufferAttribute,
	BufferGeometry,
	InterleavedBuffer,
	InterleavedBufferAttribute,
	Matrix4,
	Mesh,
	MeshStandardMaterial,
	Sphere,
	Vector3,
	type WebGLRenderer
} from 'three';
import { type FaceUniforms, facesMaterial } from '../../facades/material';
import { weathered } from '../../surface';
import type { Sheet } from '../contract';
import { ORIGIN, SIDE, STEP } from './far';
import { blank, Skins } from './skins';

export const PLACE = new Matrix4().makeScale(STEP, STEP, STEP).setPosition(new Vector3(...ORIGIN));

/** The way a flat piece looks, from how its place changes from dot to dot. */
const FLAT = 'normalize(cross(dFdx(vCity), dFdy(vCity)))';

/** `paint`: four words per house, as far.ts writes them. */
export function farMaterial(paint: Uint32Array, uHour: { value: number }): MeshStandardMaterial {
	const uPaint = { value: blank(paint, SIDE, SIDE) };
	uPaint.value.name = 'colours of the far houses';
	const material = weathered(new MeshStandardMaterial({ flatShading: true, roughness: 0.88 }), {
		soak: 0.3,
		film: 0.22,
		head: /* glsl */ `
			uniform float uHour;
			flat varying vec4 vFar;
			flat varying float vLid;`,
		colour: COLOUR,
		glow: 'totalEmissiveRadiance += farGlow;'
	});
	const weather = material.onBeforeCompile;
	const key = material.customProgramCacheKey();
	material.onBeforeCompile = (shader, renderer) => {
		weather.call(material, shader, renderer);
		Object.assign(shader.uniforms, { uPaint, uHour });
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\n${HEAD}`)
			.replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX}`);
		// Its corners do not say which way they look.
		shader.fragmentShader = shader.fragmentShader
			.replaceAll('normalize(vUpward)', 'farUp')
			.replace('void main() {', `void main() {\nvec3 farUp = ${FLAT};`);
	};
	material.customProgramCacheKey = () => `far houses ${key}`;
	material.addEventListener('dispose', () => uPaint.value.dispose());
	return material;
}

const HEAD = /* glsl */ `
attribute float aHouse;
uniform highp usampler2D uPaint;
flat varying vec4 vFar;
flat varying float vLid;
`;
const VERTEX = /* glsl */ `
int farHouse = int(aHouse + 0.5);
vLid = float(farHouse & 1);
int farAt = farHouse >> 1;
uvec4 farPaint = texelFetch(uPaint, ivec2(farAt % ${SIDE}, farAt / ${SIDE}), 0);
uint farWord = (farHouse & 1) == 1 ? farPaint.y : farPaint.x;
vFar = vec4(float(farWord & 255u), float((farWord >> 8) & 255u), float((farWord >> 16) & 255u),
	float(farWord >> 24)) / 255.0;
`;
/** Panes, their glow and the colours of the roofs as in facades/glsl (front.ts, window.ts, roof.ts). */
const COLOUR = /* glsl */ `
vec3 farGlow = vec3(0.0);
vec3 farTone = pow(vFar.rgb, vec3(2.2));
if (vLid < 0.5) {
	float panes = vFar.a;
	farTone = mix(farTone, vec3(0.13, 0.13, 0.125), panes);
	float h = uHour < 12.0 ? uHour + 24.0 : uHour;
	float lit = 0.5 * (1.0 - smoothstep(21.5, 25.5, h)) + 0.03 + 0.3 * smoothstep(29.0, 30.5, h);
	farGlow = vec3(1.0, 0.62, 0.3) * panes * lit * uNight * 0.75;
} else {
	float cover = floor(vFar.a * 255.0 + 0.5);
	farTone *= cover < 0.5 ? vec3(1.14, 1.03, 0.86) : cover < 1.5 ? vec3(1.05, 1.0, 0.72)
		: cover < 2.5 ? vec3(1.27, 1.04, 0.74) : vec3(1.08, 1.02, 0.92);
}
diffuseColor.rgb = farTone;
`;

/** One tile of far houses. */
export function farMesh({ rows, index, ball }: Sheet, material: MeshStandardMaterial): Mesh {
	const geometry = new BufferGeometry();
	const lists = new InterleavedBuffer(rows[0]!.array, 4);
	geometry.setAttribute('position', new InterleavedBufferAttribute(lists, 3, 0));
	geometry.setAttribute('aHouse', new InterleavedBufferAttribute(lists, 1, 3));
	return meshOf(geometry, index, ball, material, PLACE);
}

export function meshOf(
	geometry: BufferGeometry,
	index: Sheet['index'],
	[x, y, z, r]: Sheet['ball'],
	material: MeshStandardMaterial,
	place?: Matrix4
): Mesh {
	geometry.setIndex(new BufferAttribute(index, 1));
	geometry.boundingSphere = new Sphere(new Vector3(x, y, z), r);
	const mesh = new Mesh(geometry, material);
	mesh.castShadow = mesh.receiveShadow = true;
	mesh.matrixAutoUpdate = false;
	if (place) mesh.matrix.copy(place);
	mesh.updateMatrixWorld(true);
	return mesh;
}

export function nearMesh(sheet: Sheet, material: MeshStandardMaterial): Mesh {
	const geometry = new BufferGeometry();
	for (const { name, array, size, unit } of sheet.rows)
		geometry.setAttribute(name, new BufferAttribute(array, size, unit));
	return meshOf(geometry, sheet.index, sheet.ball, material);
}

/** The faces' own material with corners that keep the number of their skin. */
export const nearMaterial = (
	renderer: WebGLRenderer,
	rows: number,
	uniforms: FaceUniforms
): { skins: Skins; material: MeshStandardMaterial } => {
	const skins = new Skins(renderer, rows);
	return { skins, material: facesMaterial(uniforms, skins.corners) };
};
