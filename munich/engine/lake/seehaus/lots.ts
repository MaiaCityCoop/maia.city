// Hundreds of the same thing for a few draw calls: tables, benches, glasses, bicycles. Each kind
// has a fine model for close by and plainer ones for further off; who is drawn as what is written
// anew only when the viewer has moved a little or guests have come or gone.
import {
	type BufferGeometry,
	DynamicDrawUsage,
	InstancedBufferAttribute,
	InstancedMesh,
	type Material,
	Matrix4,
	Quaternion,
	Vector3
} from 'three';
import type { Frame } from '../../part';

export type Item = {
	x: number;
	y: number;
	z: number;
	/** Clockwise from above, as everywhere in the plan; a lean, for bicycles and stacked chairs. */
	turn: number;
	lean?: number;
	size?: number;
	/** Stretches it upwards alone: how full a mug is. */
	tall?: number;
	/** How full the garden must be before it is there; left out, it always is. */
	rank?: number;
	tint?: readonly [number, number, number];
};
/** A model and the metres up to which it is used. */
export type LevelOf = { shape: BufferGeometry; until: number };

const [spot, spin, tilt, scale] = [
	new Vector3(),
	new Quaternion(),
	new Quaternion(),
	new Vector3()
];
const [UP, AHEAD] = [new Vector3(0, 1, 0), new Vector3(1, 0, 0)];

export function matrixOf(item: Item, out = new Matrix4()): Matrix4 {
	spin.setFromAxisAngle(UP, -item.turn);
	if (item.lean) spin.multiply(tilt.setFromAxisAngle(AHEAD, item.lean));
	scale.setScalar(item.size ?? 1);
	scale.y *= item.tall ?? 1;
	return out.compose(spot.set(item.x, item.y, item.z), spin, scale);
}

export class Lot {
	readonly meshes: InstancedMesh[];
	private readonly at: Float32Array;
	private readonly tints: Float32Array;
	private readonly eye = new Vector3(1e9, 0, 0);
	private share = -1;

	constructor(
		readonly items: readonly Item[],
		private readonly levels: readonly LevelOf[],
		material: Material | readonly Material[],
		how: { cast?: boolean; receive?: boolean } = {}
	) {
		const { cast = true, receive = true } = how;
		this.at = new Float32Array(items.length * 16);
		this.tints = new Float32Array(items.length * 3).fill(1);
		const m = new Matrix4();
		items.forEach((item, i) => {
			matrixOf(item, m).toArray(this.at, i * 16);
			if (item.tint) this.tints.set(item.tint, i * 3);
		});
		this.meshes = levels.map(({ shape }, k) => {
			const own = Array.isArray(material) ? (material as Material[])[k]! : (material as Material);
			const mesh = new InstancedMesh(shape, own, Math.max(items.length, 1));
			mesh.instanceMatrix.setUsage(DynamicDrawUsage);
			mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(items.length * 3 + 3), 3);
			mesh.instanceColor.setUsage(DynamicDrawUsage);
			mesh.frustumCulled = false;
			mesh.matrixAutoUpdate = false;
			mesh.castShadow = cast;
			mesh.receiveShadow = receive;
			mesh.count = 0;
			return mesh;
		});
	}

	/** `share` is how full the garden is, 0 to 1. */
	update({ camera }: Frame, share = 1): void {
		const eye = camera.position;
		if (this.share === share && eye.distanceToSquared(this.eye) < 0.36) return;
		this.share = share;
		this.eye.copy(eye);
		for (const mesh of this.meshes) mesh.count = 0;
		const { at, tints, levels, items } = this;
		for (let i = 0; i < items.length; i++) {
			if ((items[i]!.rank ?? -1) >= share) continue;
			const k = i * 16;
			const d = Math.hypot(at[k + 12]! - eye.x, at[k + 13]! - eye.y, at[k + 14]! - eye.z);
			let level = 0;
			while (level < levels.length && d > levels[level]!.until) level++;
			const mesh = this.meshes[level];
			if (!mesh) continue;
			const n = mesh.count++;
			const [to, hue] = [mesh.instanceMatrix.array, mesh.instanceColor!.array];
			for (let j = 0; j < 16; j++) to[n * 16 + j] = at[k + j]!;
			for (let j = 0; j < 3; j++) hue[n * 3 + j] = tints[i * 3 + j]!;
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
