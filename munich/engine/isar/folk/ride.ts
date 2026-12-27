// Those who ride along the river: how one sits on a town bicycle and treads it, and the bicycles
// under them. A rider is one of the people as everybody else; the bicycle is put under them every
// frame at the place the people's own sum gives.
import { type Group, InstancedMesh, Matrix4, type MeshStandardMaterial, Quaternion } from 'three';
import { Color, Euler, Vector3 } from 'three';
import type { Frame } from '../../part';
import { B, JOINT, moved, type Pose, solve } from '../../people/motion/bones';
import type { People, Place } from '../../people/table';
import { bike } from '../things/bike';

/** The people's row this pose takes: here nobody sits in a wheelchair. */
export const RIDE = 'sit';
const TAU = Math.PI * 2;
/** Turns of the pedals in one round of the pose, which is eleven metres of the way. */
const TURNS = 2;
/** The rider looks to -z: middle of the pedals, their length, the ends of the handlebar. */
const [CRANK, LONG] = [{ z: 0.08, y: 0.29 }, 0.165];
const GRIP = { z: -0.34, y: 1.02 };
const [THIGH, SHIN] = [JOINT.thighL[1] - JOINT.shinL[1], JOINT.shinL[1] - JOINT.footL[1]];
const [UPPER, FORE] = [JOINT.upperL[1] - JOINT.foreL[1], JOINT.foreL[1] - JOINT.handL[1] + 0.05];

/** Two limbs from a joint to a place ahead or below: how far each swings forward, `bend` says to
 * which side the middle joint goes. */
function reach(z: number, y: number, a: number, b: number, bend: 1 | -1): [number, number] {
	const far = Math.min(Math.hypot(z, y), a + b - 0.004);
	const at = Math.atan2(-z, -y);
	const first = Math.acos((a * a + far * far - b * b) / (2 * a * far));
	const mid = Math.PI - Math.acos((a * a + b * b - far * far) / (2 * a * b));
	return [at + bend * first, -bend * mid];
}

export function ride(phase: number): Pose {
	const [hips, chest] = [-0.16, -0.2];
	const pose: Pose = { shift: [0, 0.01, 0.17], hips: [hips, 0, 0], chest: [chest, 0, 0] };
	Object.assign(pose, { head: [0.26, 0.14 * Math.sin(phase * TAU), 0] });
	const bones = solve(pose);
	const { y, z } = moved(bones[B.hips]!, JOINT.thighL);
	const neck = moved(bones[B.chest]!, JOINT.upperL);
	for (const side of ['L', 'R'] as const) {
		const turn = phase * TAU * TURNS + (side === 'L' ? 0 : Math.PI);
		// The ball of the foot treads, the ankle is behind and over it.
		const foot = {
			z: CRANK.z - Math.sin(turn) * LONG + 0.1,
			y: CRANK.y + Math.cos(turn) * LONG + 0.1
		};
		const [thigh, knee] = reach(foot.z - z, foot.y - y, THIGH, SHIN, 1);
		pose[`thigh${side}`] = [thigh - hips, 0, side === 'L' ? -0.02 : 0.02];
		pose[`shin${side}`] = [knee, 0, 0];
		pose[`foot${side}`] = [-thigh - knee - 0.08 + 0.12 * Math.sin(turn), 0, 0];
		const [upper, fore] = reach(GRIP.z - neck.z, GRIP.y - neck.y, UPPER, FORE, -1);
		const w = side === 'L' ? -1 : 1;
		pose[`upper${side}`] = [upper - hips - chest, 0, 0.12 * w];
		pose[`fore${side}`] = [fore, 0, -0.06 * w];
	}
	return pose;
}

/** Metres from the eye up to which a bicycle has spokes, and up to which it is drawn at all. */
const [FINE, LAST] = [18, 260];
const MOST = [16, 80] as const;
export type Rider = { i: number; tint: number };

export class Bicycles {
	private readonly meshes: readonly InstancedMesh[];
	private readonly place: Place = { x: 0, y: 0, z: 0, heading: 0 };
	private readonly m = new Matrix4();
	private readonly q = new Quaternion();
	private readonly e = new Euler();
	private readonly at = new Vector3();
	private readonly one = new Vector3(1, 1, 1);
	private readonly tint = new Color();

	constructor(
		private readonly people: People,
		private readonly riders: readonly Rider[],
		look: MeshStandardMaterial,
		to: Group
	) {
		this.meshes = [true, false].map((near, k) => {
			const mesh = new InstancedMesh(bike(near).geometry(), look, MOST[k]!);
			mesh.name = near ? 'ridden bicycles near' : 'ridden bicycles';
			mesh.setColorAt(0, this.tint);
			mesh.frustumCulled = false;
			mesh.castShadow = mesh.receiveShadow = true;
			to.add(mesh);
			return mesh;
		});
	}

	update({ camera, time }: Frame, crowd: number): void {
		for (const mesh of this.meshes) mesh.count = 0;
		const eye = camera.position;
		for (const { i, tint } of this.riders) {
			if (this.people.rank(i) >= crowd) continue;
			const { x, y, z, heading } = this.people.whereIs(i, time, this.place);
			const off = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
			const mesh = this.meshes[off < FINE ? 0 : 1]!;
			if (off > LAST || mesh.count >= mesh.instanceMatrix.count) continue;
			this.q.setFromEuler(this.e.set(0, Math.PI / 2 - heading, 0));
			this.m.compose(this.at.set(x, y, z), this.q, this.one);
			mesh.setMatrixAt(mesh.count, this.m);
			mesh.setColorAt(mesh.count++, this.tint.set(tint));
		}
		for (const mesh of this.meshes) {
			mesh.visible = mesh.count > 0;
			mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
		}
	}

	dispose(): void {
		for (const mesh of this.meshes) {
			mesh.geometry.dispose();
			mesh.dispose();
		}
	}
}
