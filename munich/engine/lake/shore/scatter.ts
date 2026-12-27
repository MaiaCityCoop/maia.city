// Many small things of a few shapes: stones, tufts, posts. Only what stands near the viewer is
// drawn, and it grows out of the ground at the edge of that circle, so nothing pops. The list is
// gone through again only when the viewer has moved on a little.
import {
	type BufferGeometry,
	DynamicDrawUsage,
	Group,
	InstancedBufferAttribute,
	InstancedMesh,
	type Material,
	Matrix4,
	Quaternion,
	Vector3
} from 'three';
import type { Frame } from '../../part';
import { Cells } from '../../plants/cells';

export type Spot = {
	x: number;
	y: number;
	z: number;
	/** Turn around the upright, and how far it leans that way, in radians. */
	turn: number;
	lean?: number;
	size: number;
	/** Height against width. */
	tall?: number;
	shape: number;
	/** Three numbers a shader may read as `iTone`. */
	tone?: readonly [number, number, number];
};

const up = new Vector3(0, 1, 0);
const side = new Vector3(1, 0, 0);

export class Scatter {
	readonly group = new Group();
	private readonly meshes: InstancedMesh[];
	private readonly cells: Cells;
	private readonly hits = new Uint32Array(16000);
	private readonly at = new Vector3(1e9, 0, 0);
	private readonly matrix = new Matrix4();
	private readonly turned = new Quaternion();
	private readonly leaned = new Quaternion();
	private readonly spot = new Vector3();
	private readonly scale = new Vector3();

	constructor(
		private readonly spots: readonly Spot[],
		shapes: readonly BufferGeometry[],
		material: Material,
		private readonly reach: number,
		{ most = 2000, casts = true, name = 'scatter' } = {}
	) {
		this.cells = new Cells(spots as Spot[], 12);
		this.group.name = name;
		this.meshes = shapes.map((shape) => {
			const geometry = shape.clone();
			const tone = new InstancedBufferAttribute(new Float32Array(most * 3), 3);
			tone.setUsage(DynamicDrawUsage);
			geometry.setAttribute('iTone', tone);
			const mesh = new InstancedMesh(geometry, material, most);
			mesh.instanceMatrix.setUsage(DynamicDrawUsage);
			mesh.count = 0;
			mesh.frustumCulled = false;
			mesh.castShadow = casts;
			mesh.receiveShadow = true;
			this.group.add(mesh);
			return mesh;
		});
	}

	update({ camera }: Frame): void {
		const eye = camera.position;
		const lens = Math.max(Math.tan((camera.fov * Math.PI) / 360) / Math.tan(Math.PI / 6), 0.3);
		const reach = this.reach / lens;
		if (this.at.distanceToSquared(eye) < (reach * 0.02) ** 2 && this.at.y !== 0) return;
		this.at.copy(eye);
		for (const mesh of this.meshes) mesh.count = 0;
		const n = this.cells.around(eye.x, eye.z, reach, this.hits);
		for (let k = 0; k < n; k++) this.put(this.spots[this.hits[k]!]!, eye, reach);
		for (const mesh of this.meshes) {
			mesh.visible = mesh.count > 0;
			mesh.instanceMatrix.needsUpdate = true;
			mesh.geometry.getAttribute('iTone').needsUpdate = true;
		}
	}

	private put(s: Spot, eye: Vector3, reach: number): void {
		const mesh = this.meshes[s.shape]!;
		const far = Math.hypot(s.x - eye.x, s.y - eye.y, s.z - eye.z);
		if (far >= reach || mesh.count >= mesh.instanceMatrix.count) return;
		const grown = Math.min((reach - far) / (reach * 0.16), 1);
		this.turned.setFromAxisAngle(up, -s.turn);
		this.turned.multiply(this.leaned.setFromAxisAngle(side, s.lean ?? 0));
		this.spot.set(s.x, s.y, s.z);
		const wide = s.size * (0.6 + 0.4 * grown);
		this.scale.set(wide, s.size * (s.tall ?? 1) * grown, wide);
		mesh.setMatrixAt(mesh.count, this.matrix.compose(this.spot, this.turned, this.scale));
		const [r, g, b] = s.tone ?? [1, 1, 1];
		(mesh.geometry.getAttribute('iTone') as InstancedBufferAttribute).setXYZ(mesh.count, r, g, b);
		mesh.count++;
	}

	dispose(): void {
		for (const mesh of this.meshes) {
			mesh.geometry.dispose();
			mesh.dispose();
		}
	}
}
