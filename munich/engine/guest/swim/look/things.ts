// What the river needs for swimmers: steel ladders on its walls, and ropes with red and white floats
// across it above every weir. Two draw calls for the ropes, one for all ladders near the eye.
import {
	BoxGeometry,
	CapsuleGeometry,
	Color,
	CylinderGeometry,
	DynamicDrawUsage,
	Group,
	InstancedMesh,
	Matrix4,
	MeshStandardMaterial,
	Quaternion,
	Vector3
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { chanceAt } from '../../../people/random';
import { weathered } from '../../../surface';
import { still, waterAt } from '../../../water/surface';
import type { Ladder } from '../ladders';
import { type Rope, sag } from '../weirs';

/** Metres up to which ladders and floats are drawn. */
const SEEN = { ladders: 130, ropes: 420 } as const;
/** Metres of one piece of a ladder with a single rung, and between two floats. */
const RUNG = 0.3;
const FLOATS = 1.6;
const MOST = { rungs: 260, floats: 170 } as const;
/** Half the ladder's width, and how far it stands off the wall. */
const HALF = 0.21;
const OFF = 0.13;
/** On a tall quay it leans: at the water it stands clear of the rubble at the wall's foot. */
const TALL = 1.4;
const LEANS = 0.52;

const m = new Matrix4();
const at = new Vector3();
const turn = new Quaternion();
const size = new Vector3(1, 1, 1);
const UP = new Vector3(0, 1, 0);
const ALONG = new Vector3(1, 0, 0);
const tilt = new Quaternion();
const lean = new Vector3();
const here = still();

/** One rung between its two rails. */
function piece() {
	const rail = (x: number) => new BoxGeometry(0.045, RUNG + 0.004, 0.016).translate(x, 0, 0);
	const rung = new CylinderGeometry(0.013, 0.013, HALF * 2, 7).rotateZ(Math.PI / 2);
	return mergeGeometries([rail(-HALF), rail(HALF), rung])!;
}

export class Things {
	readonly object = new Group();
	private readonly rungs: InstancedMesh;
	private readonly floats: InstancedMesh;
	private readonly ropes: InstancedMesh;
	private readonly from = { x: Number.NaN, z: Number.NaN };

	constructor(
		private readonly ladders: readonly Ladder[],
		private readonly lines: readonly Rope[]
	) {
		const steel = weathered(
			new MeshStandardMaterial({ color: 0x8a8d8c, metalness: 0.75, roughness: 0.48 }),
			{ soak: 0.1 }
		);
		const plastic = weathered(new MeshStandardMaterial({ roughness: 0.42 }), {
			soak: 0.1,
			// A band of slime where the water stands, and a little dirt everywhere.
			colour: 'diffuseColor.rgb *= 0.72 + 0.28 * cityNoise(vCity.xz * 19.0 + vCity.y * 23.0);'
		});
		const cord = weathered(new MeshStandardMaterial({ color: 0x5f6a4e, roughness: 0.95 }));
		this.rungs = new InstancedMesh(piece(), steel, MOST.rungs);
		this.floats = new InstancedMesh(
			new CapsuleGeometry(0.125, 0.26, 6, 14).rotateZ(Math.PI / 2),
			plastic,
			MOST.floats
		);
		this.ropes = new InstancedMesh(
			new CylinderGeometry(0.014, 0.014, 1, 5).rotateZ(Math.PI / 2),
			cord,
			MOST.floats + 8
		);
		const [red, white] = [new Color(0.5, 0.035, 0.02), new Color(0.62, 0.61, 0.56)];
		for (let i = 0; i < MOST.floats; i++) this.floats.setColorAt(i, i % 3 ? white : red);
		for (const mesh of [this.rungs, this.floats, this.ropes]) {
			mesh.instanceMatrix.setUsage(DynamicDrawUsage);
			mesh.count = 0;
			mesh.frustumCulled = false;
			mesh.receiveShadow = true;
			this.object.add(mesh);
		}
		this.rungs.castShadow = true;
		this.object.name = 'ladders and buoys';
	}

	update(eye: { x: number; z: number }, time: number): void {
		const { from } = this;
		if (!(Math.hypot(eye.x - from.x, eye.z - from.z) < 12)) {
			Object.assign(from, { x: eye.x, z: eye.z });
			this.hang(eye.x, eye.z);
		}
		this.lay(eye.x, eye.z, time);
	}

	private hang(x: number, z: number): void {
		const { rungs } = this;
		let n = 0;
		for (const l of this.ladders) {
			if (Math.hypot(l.x - x, l.z - z) > SEEN.ladders) continue;
			const steep = l.top - l.level > TALL ? LEANS / (l.top - l.level) : 0;
			turn.setFromAxisAngle(UP, Math.atan2(l.outX, l.outZ));
			turn.multiply(tilt.setFromAxisAngle(ALONG, -Math.atan(steep)));
			// From a step under the water to a hand over the edge.
			const [low, high] = [Math.max(l.foot + 0.1, l.level - 1.4), l.top + 0.05];
			for (let y = high - RUNG / 2; y > low && n < MOST.rungs; y -= RUNG) {
				const off = OFF + steep * Math.max(l.top - y, 0);
				at.set(l.x + l.outX * off, y, l.z + l.outZ * off);
				rungs.setMatrixAt(n++, m.compose(at, turn, size.set(1, 1, 1)));
			}
		}
		rungs.count = n;
		rungs.visible = n > 0;
		rungs.instanceMatrix.needsUpdate = true;
	}

	/** Floats ride the water, and the rope sags from one to the next. */
	private lay(x: number, z: number, time: number): void {
		const { floats, ropes } = this;
		let [n, k] = [0, 0];
		for (const line of this.lines) {
			const { a, b, up, long } = line;
			if (Math.hypot((a[0] + b[0]) / 2 - x, (a[1] + b[1]) / 2 - z) > SEEN.ropes + long / 2)
				continue;
			const many = Math.max(Math.round(long / FLOATS), 2);
			const yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
			let was: Vector3 | null = null;
			for (let i = 0; i <= many && n < MOST.floats; i++) {
				// Tied on by hand, so never quite evenly; and the river bends the rope and shakes it.
				const slips = i && i < many ? (chanceAt(a[0], i, 3) - 0.5) * 0.7 : 0;
				const s = (i + slips) / many;
				const pulled = sag(line, s * long) + 0.05 * Math.sin(time * 1.7 + i * 0.6) * (s && 1 - s);
				const u = a[0] + (b[0] - a[0]) * s - up[0] * pulled;
				const v = a[1] + (b[1] - a[1]) * s - up[1] * pulled;
				const w = waterAt(u, v, time, here);
				const y = (w?.level ?? was?.y ?? 0) + 0.035;
				turn.setFromAxisAngle(UP, yaw + (chanceAt(a[1], i, 4) - 0.5) * 0.5);
				if (w) turn.premultiply(tilt.setFromUnitVectors(UP, lean.set(...w.up)));
				floats.setMatrixAt(n++, m.compose(at.set(u, y, v), turn, size.set(1, 1, 1)));
				if (was) {
					turn.setFromAxisAngle(UP, Math.atan2(was.z - v, u - was.x));
					const far = Math.hypot(u - was.x, v - was.z);
					at.set((u + was.x) / 2, (y + was.y) / 2 - 0.03, (v + was.z) / 2);
					ropes.setMatrixAt(k++, m.compose(at, turn, size.set(far, 1, 1)));
				} else was = new Vector3();
				was.set(u, y, v);
			}
		}
		for (const [mesh, many] of [
			[floats, n],
			[ropes, k]
		] as const) {
			mesh.count = many;
			mesh.visible = many > 0;
			if (many) mesh.instanceMatrix.needsUpdate = true;
		}
	}

	dispose(): void {
		for (const mesh of [this.rungs, this.floats, this.ropes]) {
			mesh.geometry.dispose();
			(mesh.material as MeshStandardMaterial).dispose();
			mesh.dispose();
		}
	}
}
