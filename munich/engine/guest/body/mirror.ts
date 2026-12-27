// One's own image, faint in a dark window or a puddle. It is the plain body on the other side of
// the pane. So that whatever stands before the glass hides it and the glass itself does not, it is
// drawn at the depth of the pane; its strength is what glass or water gives back at that angle.
import {
	AddEquation,
	type BufferGeometry,
	CustomBlending,
	Matrix4,
	MeshStandardMaterial,
	OneFactor,
	OneMinusSrcAlphaFactor,
	type PerspectiveCamera,
	type Skeleton,
	SkinnedMesh,
	Vector3
} from 'three';
import { shared } from '../../surface';
import { ROOF } from './paint/light.glsl';
import type { Inks } from './paint/material';

/** Something flat that gives back an image, in the city: its middle, the way out, its half sizes. */
export type Pane = {
	at: readonly [number, number, number];
	out: readonly [number, number, number];
	wide: number;
	high: number;
	/** Water lies in puddles, glass is whole. */
	water: boolean;
};

const HEAD = /* glsl */ `
uniform vec3 uPaneAt, uPaneOut, uPaneSide, uPaneHalf;
varying vec3 vPaneRay;
`;
const DEPTH = /* glsl */ `
#include <project_vertex>
{
	vec3 out1 = mat3(viewMatrix) * uPaneOut;
	vec3 on = (viewMatrix * vec4(uPaneAt, 1.0)).xyz;
	// How much farther than the pane this corner is; everything here is a straight line of the
	// place, so it stays right between the corners.
	float far = dot(out1, mvPosition.xyz) / dot(out1, on);
	gl_Position.z = projectionMatrix[2][2] * mvPosition.z
		+ projectionMatrix[3][2] * (far * 1.0025 + 0.004);
	vPaneRay = mvPosition.xyz;
	// The light falls on the body, not on its image: it is counted where the body really is.
	mvPosition = viewMatrix * uReal * vec4(transformed, 1.0);
	vNormal = normalize(mat3(viewMatrix) * mat3(uReal) * objectNormal);
}`;
const MASK = /* glsl */ `
vec3 paneOut = mat3(viewMatrix) * uPaneOut;
vec3 paneAt = (viewMatrix * vec4(uPaneAt, 1.0)).xyz;
vec3 paneRay = vPaneRay;
vec3 paneHit = paneRay * dot(paneOut, paneAt) / dot(paneOut, paneRay);
vec3 paneIn = inverseTransformDirection(paneHit - paneAt, viewMatrix) * length(paneHit - paneAt);
float paneFacing = abs(dot(normalize(paneRay), paneOut));
// A window has two panes and four faces that each give back a twenty-fifth.
float paneBack = 0.15 + 0.85 * pow(1.0 - paneFacing, 5.0);
float paneHides = 0.5;
if (uPaneHalf.z > 0.5) {
	// Puddles lie where the picture of the wet street has them (render/mirror.ts).
	vec2 at = uPaneAt.xz + paneIn.xz;
	float pool = smoothstep(0.4, 0.6, paneLumps(at * 0.35) * 0.65 + paneLumps(at * 1.9) * 0.35);
	paneBack = (0.03 + 1.1 * pow(1.0 - paneFacing, 4.4)) * pool
		* smoothstep(uPaneHalf.x, uPaneHalf.x * 0.6, length(paneIn));
	// The sky's light in the puddle ends where one stands in its way.
	paneHides = 0.45 * pool * smoothstep(uPaneHalf.x, uPaneHalf.x * 0.6, length(paneIn));
} else {
	float across = dot(paneIn, uPaneSide);
	paneBack *= step(abs(across), uPaneHalf.x) * step(abs(paneIn.y), uPaneHalf.y);
}
if (paneBack < 0.002) discard;
gl_FragColor = vec4(outgoingLight * paneBack, paneHides);
`;
const LUMPS = /* glsl */ `
float paneHash(vec2 p) {
	vec3 q = fract(vec3(p.xyx) * 0.1031);
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}
float paneLumps(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(paneHash(i), paneHash(i + vec2(1, 0)), f.x),
		mix(paneHash(i + vec2(0, 1)), paneHash(i + vec2(1, 1)), f.x), f.y);
}
`;

const flip = new Matrix4();
const n = new Vector3();

export class Mirror {
	readonly mesh: SkinnedMesh;
	private readonly at = { value: new Vector3() };
	private readonly out = { value: new Vector3(0, 0, 1) };
	private readonly side = { value: new Vector3(1, 0, 0) };
	private readonly half = { value: new Vector3() };
	private readonly real = { value: new Matrix4() };

	constructor(shape: BufferGeometry, skeleton: Skeleton, inks: Inks) {
		const { uTint, uSkin, uRoof } = inks;
		const material = new MeshStandardMaterial({ roughness: 0.8, transparent: true });
		Object.assign(material, { blending: CustomBlending, blendEquation: AddEquation });
		Object.assign(material, { blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, fog: false });
		material.onBeforeCompile = (shader) => {
			const { at, out, side, half, real } = this;
			Object.assign(shader.uniforms, { uPaneAt: at, uPaneOut: out, uPaneSide: side });
			Object.assign(shader.uniforms, { uReal: real });
			Object.assign(shader.uniforms, { uPaneHalf: half, uTint, uSkin, uRoof });
			shader.uniforms.uNight = shared.uNight;
			shader.vertexShader = shader.vertexShader
				.replace(
					'#include <common>',
					`#include <common>\n${HEAD}\nuniform mat4 uReal;\nattribute vec2 made;\nflat varying float vStuff;`
				)
				.replace('#include <begin_vertex>', '#include <begin_vertex>\nvStuff = made.x;')
				.replace('#include <project_vertex>', DEPTH);
			shader.fragmentShader = shader.fragmentShader
				.replace(
					'#include <common>',
					`#include <common>\n${HEAD}\n${LUMPS}\nflat varying float vStuff;\nuniform vec3 uTint[8];\nuniform vec4 uSkin;\nuniform float uRoof, uNight;`
				)
				.replace(
					'#include <color_fragment>',
					`diffuseColor.rgb = vStuff > 1.5 && vStuff < 9.5 ? uTint[int(vStuff + 0.5) - 2]
						: vec3(0.68, 0.4, 0.31) * exp(-uSkin.x * vec3(1.55, 2.75, 3.7));`
				)
				.replace(
					'#include <aomap_fragment>',
					`if (uRoof > 0.5) {
						${ROOF('1.2')}
						reflectedLight.indirectDiffuse += roof;
					}`
				)
				.replace('#include <opaque_fragment>', MASK);
		};
		this.mesh = new SkinnedMesh(shape, material);
		this.mesh.bindMode = 'detached';
		this.mesh.bind(skeleton, new Matrix4());
		this.mesh.frustumCulled = false;
		this.mesh.matrixAutoUpdate = false;
		this.mesh.renderOrder = 6;
		this.mesh.visible = false;
		// The shape is shared with the shadow, which hides it from the picture otherwise.
		this.mesh.onBeforeRender = () => this.mesh.geometry.setDrawRange(0, Infinity);
		this.mesh.onAfterRender = () => this.mesh.geometry.setDrawRange(0, -1);
	}

	/** Whether the eye can see itself there: it is before the pane, near it and looks that way. */
	show(pane: Pane | null, world: Matrix4, camera: PerspectiveCamera): boolean {
		const { mesh, at, out, side, half } = this;
		mesh.visible = false;
		if (!pane) return false;
		at.value.set(...pane.at);
		out.value.set(...pane.out).normalize();
		const far = n.subVectors(camera.position, at.value).dot(out.value);
		if (far < 0.05 || far > 7) return false;
		camera.getWorldDirection(n);
		if (n.dot(out.value) > 0.35) return false;
		side.value.set(out.value.z, 0, -out.value.x);
		if (side.value.lengthSq() < 0.01) side.value.set(1, 0, 0);
		side.value.normalize();
		half.value.set(pane.wide, pane.high, pane.water ? 1 : 0);
		const { x, y, z } = out.value;
		const d = -at.value.dot(out.value);
		flip.set(
			...[1 - 2 * x * x, -2 * x * y, -2 * x * z, -2 * x * d],
			...[-2 * x * y, 1 - 2 * y * y, -2 * y * z, -2 * y * d],
			...[-2 * x * z, -2 * y * z, 1 - 2 * z * z, -2 * z * d],
			...([0, 0, 0, 1] as [number, number, number, number])
		);
		this.real.value.copy(world);
		mesh.matrix.multiplyMatrices(flip, world);
		mesh.matrixWorldNeedsUpdate = true;
		mesh.visible = true;
		return true;
	}
}
