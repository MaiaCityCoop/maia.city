// Blades of grass around the eye. A patch of tufts travels with the camera, each tuft snapping to
// its own fixed place, so standing still or walking the same blades stand where they stood. Beyond
// the patch and from above the lawn's picture does the job alone.
import {
	BufferAttribute,
	type Camera,
	DataTexture,
	DoubleSide,
	FloatType,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	Mesh,
	MeshStandardMaterial,
	NearestFilter,
	Object3D,
	RedFormat
} from 'three';
import { CORE } from '../../city/geo';
import type { HeightAt } from '../../city/height';
import { weathered } from '../surface';
import { FIELD } from './kinds';
import { dice } from './pictures';

/** Metres the patch spans, tufts per metre side, blades per tuft. */
const SPAN = 20;
const ROW = 8;
const BLADES = 5;
/** The terrain's own grid, so the shader reads the same heights as everyone else. */
const STEP = 32;
/** Above this many metres nobody sees a blade. */
const TOP = 9;

function heights(height: HeightAt): DataTexture {
	const cols = (CORE.maxX - CORE.minX) / STEP + 1;
	const rows = (CORE.maxZ - CORE.minZ) / STEP + 1;
	const out = new Float32Array(cols * rows);
	for (let j = 0; j < rows; j++)
		for (let i = 0; i < cols; i++)
			out[j * cols + i] = height(CORE.minX + i * STEP, CORE.minZ + j * STEP);
	const texture = new DataTexture(out, cols, rows, RedFormat, FloatType);
	texture.minFilter = texture.magFilter = NearestFilter;
	texture.needsUpdate = true;
	return texture;
}

function tufts(): InstancedBufferGeometry {
	const roll = dice(71);
	const g = new InstancedBufferGeometry();
	const pos: number[] = [];
	for (let b = 0; b < BLADES; b++) {
		const turn = (b / BLADES + roll() * 0.15) * Math.PI * 2;
		const [c, s] = [Math.cos(turn), Math.sin(turn)];
		const away = 0.01 + roll() * 0.05;
		const [x, z] = [Math.cos(turn * 2.3) * away, Math.sin(turn * 2.3) * away];
		const lean = 0.25 + roll() * 0.5;
		const tall = 0.7 + roll() * 0.5;
		pos.push(x - s * 0.0055, 0, z + c * 0.0055, x + s * 0.0055, 0, z - c * 0.0055);
		pos.push(x + c * lean * 0.05, tall, z + s * lean * 0.05);
	}
	g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
	const up = pos.map((_, i) => (i % 3 === 1 ? 1 : 0));
	g.setAttribute('normal', new BufferAttribute(new Float32Array(up), 3));
	const side = SPAN * ROW;
	const spots = new Float32Array(side * side * 4);
	for (let i = 0; i < side * side; i++)
		spots.set(
			[((i % side) + roll()) / ROW, (Math.floor(i / side) + roll()) / ROW, roll(), roll()],
			i * 4
		);
	g.setAttribute('spot', new InstancedBufferAttribute(spots, 4));
	g.instanceCount = side * side;
	return g;
}

const STAND = /* glsl */ `
	vec2 root = spot.xy + floor((cameraPosition.xz - spot.xy) / ${SPAN.toFixed(1)} + 0.5) * ${SPAN.toFixed(1)};
	vec2 told = (root - vec2(${CORE.minX.toFixed(1)}, ${CORE.minZ.toFixed(1)}));
	float lawn = textureLod(uField, told / ${(FIELD.size * FIELD.step).toFixed(1)}, 0.0).g;
	vec2 cell = clamp(told / ${STEP.toFixed(1)}, vec2(0.0), vec2(textureSize(uHeights, 0)) - 1.001);
	ivec2 c = ivec2(cell);
	vec2 f = cell - vec2(c);
	float ground = mix(mix(texelFetch(uHeights, c, 0).r, texelFetch(uHeights, c + ivec2(1, 0), 0).r, f.x),
		mix(texelFetch(uHeights, c + ivec2(0, 1), 0).r, texelFetch(uHeights, c + ivec2(1, 1), 0).r, f.x), f.y);
	float away = length(root - cameraPosition.xz) / ${(SPAN / 2).toFixed(1)};
	float grown = step(0.72, lawn) * smoothstep(1.0, 0.7, away) * (0.035 + 0.035 * spot.z) * (1.0 - 0.75 * uSnow);
	float spin = spot.w * 6.2832;
	vec2 leaf = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * position.xz * (1.0 + 0.6 * spot.z);
	vec2 sway = uWind * 0.0022 * position.y * (0.6 + 0.6 * sin(uTime * 2.3 + dot(root, vec2(0.7, 0.4))));
	vec3 transformed = grown > 0.004
		? vec3(root.x + leaf.x + sway.x, ground - 0.012 + position.y * grown, root.y + leaf.y + sway.y)
		: vec3(root.x, ground - 5.0, root.y);
	vBlade = vec2(position.y, spot.z);
`;

function blades(field: DataTexture, height: HeightAt): MeshStandardMaterial {
	const material = weathered(
		new MeshStandardMaterial({ color: 0x5b6b3a, roughness: 0.9, side: DoubleSide }),
		{
			soak: 0.25,
			film: 0.5,
			head: 'varying vec2 vBlade;',
			colour: 'diffuseColor.rgb *= mix(0.75, 1.6, vBlade.x) * (0.8 + 0.45 * vBlade.y);'
		}
	);
	const weather = material.onBeforeCompile;
	const uniforms = { uField: { value: field }, uHeights: { value: heights(height) } };
	material.onBeforeCompile = (shader, renderer) => {
		weather.call(material, shader, renderer);
		Object.assign(shader.uniforms, uniforms);
		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				`#include <common>
				attribute vec4 spot;
				uniform sampler2D uField;
				uniform highp sampler2D uHeights;
				uniform float uTime, uSnow;
				uniform vec2 uWind;
				varying vec2 vBlade;`
			)
			.replace('#include <begin_vertex>', STAND);
		// A lawn is lit as a whole: every blade, seen from either side, takes the light from above.
		shader.fragmentShader = shader.fragmentShader.replace(
			'#include <normal_fragment_maps>',
			'normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);'
		);
	};
	return material;
}

/** Drawn only near the ground. The renderer asks anything that calls itself an LOD each frame. */
export class Lawn extends Object3D {
	readonly isLOD = true;
	readonly autoUpdate = true;
	private readonly patch: Mesh;

	constructor(
		field: DataTexture,
		private readonly height: HeightAt
	) {
		super();
		this.patch = new Mesh(tufts(), blades(field, height));
		this.patch.frustumCulled = false;
		this.patch.receiveShadow = true;
		this.add(this.patch);
	}

	update(camera: Camera): void {
		const { x, y, z } = camera.position;
		this.patch.visible = y - this.height(x, z) < TOP;
	}
}
