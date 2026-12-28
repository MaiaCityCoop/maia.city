// One's own shadow. Nobody sees themselves in the street, but everybody knows the shadow that walks
// along at their feet, so this throws one and draws nothing else. Its walk is that of the city's
// people, kept as sixteen moments of one stride.
import {
	BufferAttribute,
	BufferGeometry,
	Mesh,
	MeshBasicMaterial,
	MeshDepthMaterial,
	RGBADepthPacking
} from 'three';
import { armsOf, legsOf, trunkOf } from '../people/models/body';
import { hairOf, headOf } from '../people/models/head';
import { BONES, solve } from '../people/motion/bones';
import { walkPose } from '../people/motion/gait';
import { type Walker, WALKING } from './walk';
import { clamp } from './wish';

const MOMENTS = 16;
/** Three rows of a bone's matrix, four numbers each. */
const SIZE = BONES.length * 12;

/** All moments of the walk and, behind them, a body that stands. */
function bake(): Float32Array {
	const out = new Float32Array((MOMENTS + 1) * SIZE);
	for (let k = 0; k <= MOMENTS; k++) {
		const pose =
			k < MOMENTS
				? walkPose(k / MOMENTS, 1.48)
				: { thighL: [0.03, 0.08, -0.05] as const, thighR: [0, -0.08, 0.05] as const };
		solve(pose).forEach(({ elements: e }, bone) => {
			for (let row = 0; row < 3; row++)
				for (let i = 0; i < 4; i++) out[k * SIZE + bone * 12 + row * 4 + i] = e[i * 4 + row]!;
		});
	}
	return out;
}

function body(): BufferGeometry {
	const [position, hold]: number[][] = [[], []];
	for (const part of [
		legsOf('trousers', false),
		trunkOf('jacket', false),
		armsOf('long', false),
		headOf(false),
		hairOf('short', false)
	])
		for (const c of part.corners) {
			position!.push(...c.p);
			hold!.push(...c.hold);
		}
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(new Float32Array(position!), 3));
	g.setAttribute('hold', new BufferAttribute(new Float32Array(hold!), 3));
	return g;
}

const HEAD = /* glsl */ `
#include <common>
attribute vec3 hold;
uniform vec4 uBones[${BONES.length * 3}];
vec3 hung(vec3 p, float bone) {
	int i = int(bone + 0.5) * 3;
	vec4 at = vec4(p, 1.0);
	return vec3(dot(uBones[i], at), dot(uBones[i + 1], at), dot(uBones[i + 2], at));
}`;

export class Shade {
	readonly mesh: Mesh;
	private readonly moments = bake();
	private readonly now = new Float32Array(SIZE);
	private early = 3;

	constructor() {
		// The picture gets nothing of it, not even its depth.
		const unseen = new MeshBasicMaterial({ colorWrite: false, depthWrite: false });
		const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
		depth.onBeforeCompile = (shader) => {
			shader.uniforms.uBones = { value: this.now };
			shader.vertexShader = shader.vertexShader
				.replace('#include <common>', HEAD)
				.replace(
					'#include <begin_vertex>',
					'vec3 transformed = mix(hung(position, hold.x), hung(position, hold.y), hold.z);'
				);
		};
		depth.customProgramCacheKey = () => 'own shadow';
		this.mesh = new Mesh(body(), unseen);
		this.mesh.customDepthMaterial = depth;
		this.mesh.castShadow = true;
		this.mesh.frustumCulled = false;
		this.mesh.name = 'own shadow';
	}

	dispose(): void {
		const { geometry, material, customDepthMaterial } = this.mesh;
		for (const it of [geometry, material as MeshBasicMaterial, customDepthMaterial]) it?.dispose();
	}

	/** Null for whoever has no feet on the ground. */
	update(w: Walker | null): void {
		const { mesh, moments, now } = this;
		// In the first pictures it is there without any size, so its recipe is ready for the street.
		mesh.visible = !!w || this.early-- > 0;
		mesh.scale.setScalar(w ? 1 : 0);
		if (!w) return;
		mesh.position.set(w.x, w.soft, w.z);
		mesh.rotation.y = -w.yaw;
		// The head is highest when the legs pass each other, a quarter of a stride after the heel.
		const at = ((((w.steps / 2 + 0.31) % 1) + 1) % 1) * MOMENTS;
		const a = Math.floor(at) % MOMENTS;
		const [from, to, rest] = [a * SIZE, ((a + 1) % MOMENTS) * SIZE, MOMENTS * SIZE];
		const [t, walks] = [at - Math.floor(at), clamp(Math.hypot(w.vx, w.vz) / WALKING, 0, 1)];
		for (let i = 0; i < SIZE; i++) {
			const step = moments[from + i]! * (1 - t) + moments[to + i]! * t;
			now[i] = moments[rest + i]! * (1 - walks) + step * walks;
		}
	}
}
