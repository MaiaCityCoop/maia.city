// Draws the mallards near the eye: one shape for drakes, one for ducks, in the stuff all things by
// the river are made of.
import {
	Color,
	DynamicDrawUsage,
	Euler,
	Group,
	InstancedMesh,
	Matrix4,
	Quaternion,
	Vector3
} from 'three';
import type { Frame } from '../../part';
import { stuff } from '../things/field';
import { duck } from './form';
import { type Duck, swimAt } from './plan';

/** Metres up to which one sees more than a dot, and how many of each sex are drawn at most. */
const REACH = 150;
const MOST = 48;

export class Ducks {
	readonly object = new Group();
	private readonly look = stuff();
	private readonly rows: readonly InstancedMesh[];
	private readonly m = new Matrix4();
	private readonly q = new Quaternion();
	private readonly e = new Euler(0, 0, 0, 'YXZ');
	private readonly at = new Vector3();
	private readonly size = new Vector3();

	constructor(private readonly list: readonly Duck[]) {
		this.object.name = 'mallards on the river';
		this.rows = [true, false].map((drake) => {
			const mesh = new InstancedMesh(duck(drake).geometry(), this.look, MOST);
			mesh.name = drake ? 'drakes' : 'ducks';
			mesh.instanceMatrix.setUsage(DynamicDrawUsage);
			mesh.setColorAt(0, new Color(1, 1, 1));
			mesh.frustumCulled = false;
			mesh.castShadow = mesh.receiveShadow = true;
			mesh.count = 0;
			mesh.visible = false;
			this.object.add(mesh);
			return mesh;
		});
	}

	update({ camera, time, above }: Pick<Frame, 'camera' | 'time' | 'above'>): void {
		const eye = camera.position;
		for (const mesh of this.rows) mesh.count = 0;
		if (above < REACH)
			for (const [i, d] of this.list.entries()) {
				if (Math.hypot(d.x - eye.x, d.z - eye.z) > REACH) continue;
				const mesh = this.rows[d.drake ? 0 : 1]!;
				if (mesh.count >= MOST) continue;
				const { x, y, z, turn, tip } = swimAt(d, time);
				this.q.setFromEuler(this.e.set(tip, turn, 0));
				this.size.setScalar((d.drake ? 1.04 : 0.95) + 0.02 * (i % 4));
				mesh.setMatrixAt(mesh.count++, this.m.compose(this.at.set(x, y, z), this.q, this.size));
			}
		for (const mesh of this.rows) {
			mesh.visible = mesh.count > 0;
			mesh.instanceMatrix.needsUpdate = true;
		}
	}

	dispose(): void {
		for (const mesh of this.rows) {
			mesh.geometry.dispose();
			mesh.dispose();
		}
		this.look.dispose();
	}
}
