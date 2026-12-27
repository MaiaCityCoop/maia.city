// The ball: white with black patches as everybody draws it, turning as it rolls. Beside the lines
// lie the ball boys' spare ones, and for a while the one that went out.
import {
	DynamicDrawUsage,
	IcosahedronGeometry,
	InstancedMesh,
	Matrix4,
	MeshStandardMaterial,
	Quaternion,
	Vector3
} from 'three';
import { weathered } from '../../../surface';
import { floodlit } from '../../build/flood';
import type { Tape } from '../play/tape';
import { BOYS } from '../play/restart';

const R = 0.11;
const PHI = (1 + Math.sqrt(5)) / 2;
/** The twelve black patches are the corners of an icosahedron. */
const PATCHES = [
	...[
		[0, 1, PHI],
		[0, -1, PHI],
		[0, 1, -PHI],
		[0, -1, -PHI]
	],
	...[
		[1, PHI, 0],
		[-1, PHI, 0],
		[1, -PHI, 0],
		[-1, -PHI, 0]
	],
	...[
		[PHI, 0, 1],
		[-PHI, 0, 1],
		[PHI, 0, -1],
		[-PHI, 0, -1]
	]
].map(([x, y, z]) => new Vector3(x, y, z).normalize());

const LEATHER = /* glsl */ `
	vec3 on = normalize(vBall);
	float best = -1.0, next = -1.0;
	vec3 patches[12] = vec3[12](${PATCHES.map((p) => `vec3(${p.x.toFixed(5)}, ${p.y.toFixed(5)}, ${p.z.toFixed(5)})`).join(', ')});
	for (int i = 0; i < 12; i++) {
		float d = dot(on, patches[i]);
		if (d > best) { next = best; best = d; } else next = max(next, d);
	}
	float soft_ = max(length(fwidth(on)), 0.01);
	float black = smoothstep(0.937 - soft_ * 0.17, 0.937 + soft_ * 0.17, best);
	float seam_ = (1.0 - smoothstep(0.0, 0.012 + soft_, best - next)) * step(best, 0.93);
	diffuseColor.rgb = mix(vec3(0.82, 0.83, 0.82), vec3(0.025), black) * (1.0 - 0.45 * seam_);
	diffuseColor.rgb *= mix(vec3(1.0), vec3(0.72, 0.76, 0.6), 0.5 * cityNoise(on.xy * 3.0 + on.z));
`;

export class Balls {
	readonly mesh: InstancedMesh;
	private readonly m = new Matrix4();
	private readonly q = new Quaternion();
	private readonly turn = new Quaternion();
	private readonly at = new Vector3();
	private readonly size = new Vector3();
	private readonly axis = new Vector3();
	private readonly p = { x: 0, y: 0, z: 0 };
	private readonly o = { x: 0, y: 0, z: 0 };

	constructor(private readonly tape: Tape) {
		const skin = weathered(new MeshStandardMaterial({ roughness: 0.42 }), {
			...{ soak: 0.05, snow: false, head: 'varying vec3 vBall;', colour: LEATHER }
		});
		const before = skin.onBeforeCompile;
		skin.onBeforeCompile = (shader, renderer) => {
			before.call(skin, shader, renderer);
			shader.vertexShader = shader.vertexShader
				.replace('#include <common>', '#include <common>\nvarying vec3 vBall;')
				.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBall = position;');
		};
		skin.customProgramCacheKey = () => 'match ball';
		this.mesh = new InstancedMesh(new IcosahedronGeometry(R, 3), floodlit(skin), 2 + BOYS.length);
		this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
		this.mesh.castShadow = true;
		this.mesh.frustumCulled = false;
		BOYS.forEach(([x, z], i) => {
			const [a, b] = [Math.abs(x) > 50 ? 0 : 0.55, Math.abs(x) > 50 ? 0.55 : 0];
			this.put(2 + i, x + a, R, z + b, 1);
		});
	}
	private put(i: number, x: number, y: number, z: number, size: number): void {
		this.m.compose(this.at.set(x, y, z), this.q, this.size.setScalar(size));
		this.mesh.setMatrixAt(i, this.m);
	}

	/** Turns it by the way it went in the last seconds: the same second, the same patches. */
	private spun(second: number): void {
		const { tape, p, o, q, turn, axis } = this;
		q.identity();
		const from = Math.floor(second / 4) * 4;
		tape.ballAt(from, o);
		for (let s = from; s < second; s += 0.1) {
			tape.ballAt(Math.min(s + 0.1, second), p);
			const [dx, dz] = [p.x - o.x, p.z - o.z];
			const far = Math.hypot(dx, dz);
			if (far > 0.002 && far < 4) {
				turn.setFromAxisAngle(axis.set(dz / far, 0, -dx / far), far / R / (p.y > 0.3 ? 5 : 1));
				q.premultiply(turn);
			}
			Object.assign(o, p);
		}
	}

	/** `at` is where it is now, `far` how far the eye is: a ball is never smaller than one can see. */
	update(second: number, at: { x: number; y: number; z: number }, far: number, tan: number): void {
		this.spun(second);
		const least = (far * tan * 2 * 3.2) / 1080 / (R * 2);
		const size = Math.min(Math.max(least, 1), 1.7);
		this.put(0, at.x, at.y + R * (size - 1), at.z, size);
		const out = this.tape.told.find(
			(t) => t.kind === 'newball' && second >= t.at && second < t.at + 14
		);
		this.q.identity();
		this.put(1, out?.x ?? 0, out ? R : -9, out?.z ?? 0, 1);
		this.mesh.instanceMatrix.needsUpdate = true;
	}
	dispose(): void {
		this.mesh.geometry.dispose();
		(this.mesh.material as MeshStandardMaterial).dispose();
		this.mesh.dispose();
	}
}
