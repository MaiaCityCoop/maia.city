// Small things that fly for half a second: blades of grass where a boot tears them out, drops where
// ball and boots hit wet ground. Each is a pure function of when it was torn loose.
import {
	BufferAttribute,
	DynamicDrawUsage,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	Mesh,
	MeshStandardMaterial
} from 'three';
import { chance } from '../../../people/random';
import { weathered } from '../../../surface';
import { floodlit } from '../../build/flood';
import type { Act } from '../play/game';
import type { Tape } from '../play/tape';

const MOST = 160;
const LASTS = 0.95;
const MANY: Partial<Record<Act['what'], number>> = {
	...{ slide: 34, shot: 12, long: 10, cross: 9, tackle: 8, save: 14, punt: 0, pass: 3, dribble: 2 }
};

export class Bits {
	readonly mesh: Mesh<InstancedBufferGeometry, MeshStandardMaterial>;
	/** Place and size; the turn, and whether it is water. */
	private readonly at = new Float32Array(MOST * 4);
	private readonly how = new Float32Array(MOST * 4);

	constructor(private readonly tape: Tape) {
		const shape = new InstancedBufferGeometry();
		// A bent blade: two triangles.
		const corners = [-0.5, 0, 0, 0.5, 0, 0, 0.2, 0.55, 0.16, 0, 1, 0];
		shape.setAttribute('position', new BufferAttribute(new Float32Array(corners), 3));
		shape.setAttribute(
			'normal',
			new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3)
		);
		shape.setIndex([0, 1, 2, 0, 2, 3, 2, 1, 0, 3, 2, 0]);
		for (const [name, list] of [
			['aAt', this.at],
			['aHow', this.how]
		] as const)
			shape.setAttribute(name, new InstancedBufferAttribute(list, 4).setUsage(DynamicDrawUsage));
		shape.instanceCount = 0;
		const skin = weathered(new MeshStandardMaterial({ roughness: 0.7 }), {
			...{ snow: false, soak: 0, head: 'varying vec2 vBit;' },
			colour: `diffuseColor.rgb = vBit.x > 0.5 ? vec3(0.75, 0.8, 0.85)
				: mix(vec3(0.05, 0.12, 0.02), vec3(0.16, 0.2, 0.05), vBit.y);`
		});
		const before = skin.onBeforeCompile;
		skin.onBeforeCompile = (shader, renderer) => {
			before.call(skin, shader, renderer);
			shader.vertexShader = shader.vertexShader
				.replace(
					'#include <common>',
					`#include <common>\nattribute vec4 aAt;\nattribute vec4 aHow;\nvarying vec2 vBit;
					vec3 tumble(vec3 v) {
						float a = cos(aHow.x), b = sin(aHow.x), c = cos(aHow.y), d = sin(aHow.y);
						v = vec3(a * v.x - b * v.y, b * v.x + a * v.y, v.z);
						return vec3(c * v.x - d * v.z, v.y, d * v.x + c * v.z);
					}`
				)
				.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = tumble(normal);')
				.replace(
					'#include <begin_vertex>',
					`vBit = aHow.zw;
					vec3 bit = aHow.z > 0.5 ? position * vec3(0.4, 0.5, 0.4) : position * vec3(0.12, 1.0, 0.5);
					vec3 transformed = aAt.xyz + tumble(bit * aAt.w);`
				);
		};
		skin.customProgramCacheKey = () => 'match bits';
		this.mesh = new Mesh(shape, floodlit(skin));
		this.mesh.frustumCulled = false;
	}

	update(second: number, wet: number): void {
		const { acts } = this.tape;
		let [low, high] = [0, acts.length];
		while (low < high) {
			const middle = (low + high) >> 1;
			if (acts[middle]!.at < second - LASTS) low = middle + 1;
			else high = middle;
		}
		let n = 0;
		for (let i = low; i < acts.length && acts[i]!.at <= second; i++) {
			const act = acts[i]!;
			const grass = MANY[act.what] ?? 0;
			const drops = act.y < 0.5 && act.who < 25 ? Math.round(18 * wet) : 0;
			for (let k = 0; k < grass + drops && n < MOST; k++)
				if (this.fly(n, act, i * 64 + k, second - act.at, k >= grass)) n++;
		}
		const { geometry } = this.mesh;
		geometry.instanceCount = n;
		this.mesh.visible = n > 0;
		for (const name of ['aAt', 'aHow']) geometry.getAttribute(name).needsUpdate = true;
	}

	private fly(n: number, act: Act, seed: number, t: number, water: boolean): boolean {
		const own = (k: number) => chance(seed, k);
		const strong = Math.min(Math.hypot(act.vx, act.vz) * 0.13 + 0.6, 3);
		const way = Math.hypot(act.vx, act.vz) || 1;
		const round = own(1) * Math.PI * 2;
		const out = 0.9 * own(2);
		const up = (water ? 1.1 : 1.6) + 1.6 * own(3);
		const drag = (1 - Math.exp(-t * 2.4)) / 2.4;
		const y = 0.02 + up * drag - 2.6 * t * t;
		if (y < 0) return false;
		const x = act.x + ((act.vx / way) * strong * own(4) + Math.cos(round) * out) * drag;
		const z = act.z + ((act.vz / way) * strong * own(4) + Math.sin(round) * out) * drag;
		this.at.set([x, y, z, water ? 0.014 + 0.012 * own(5) : 0.03 + 0.035 * own(5)], n * 4);
		this.how.set(
			[own(6) * 6 + t * 9 * (own(7) - 0.5), own(8) * 6 + t * 5, water ? 1 : 0, own(9)],
			n * 4
		);
		return true;
	}
	dispose(): void {
		this.mesh.geometry.dispose();
		this.mesh.material.dispose();
	}
}
