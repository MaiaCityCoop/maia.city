// Many small things of a few shapes: stones, tufts, posts. Only what stands near the viewer is
// drawn, and it grows out of the ground at the edge of that circle, so nothing pops. The list is
// gone through again only when the viewer has moved on or turned a little. What has a plain model
// for further off throws no shadow there and is left out behind one's back.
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
/** Plain models of the same shapes, and the metres from which on they stand for them. */
export type Plain = { from: number; shapes: readonly BufferGeometry[] };

export class Scatter {
	readonly group = new Group();
	private readonly meshes: InstancedMesh[];
	private readonly cells: Cells;
	private readonly hits: Uint32Array;
	private readonly at = new Vector3(1e9, 0, 0);
	private readonly matrix = new Matrix4();
	private readonly turned = new Quaternion();
	private readonly leaned = new Quaternion();
	private readonly spot = new Vector3();
	private readonly scale = new Vector3();
	/** Where the camera looked when the list was made, flat, and how much of a circle it sees. */
	private readonly look = new Vector3();
	private readonly ahead = new Vector3();
	private wide = -1;
	private readonly plain: Plain | undefined;
	private readonly fine: number;

	constructor(
		private readonly spots: readonly Spot[],
		shapes: readonly BufferGeometry[],
		material: Material,
		private readonly reach: number,
		{
			most = 2000,
			casts = true,
			name = 'scatter',
			plain
		}: { most?: number; casts?: boolean; name?: string; plain?: Plain } = {}
	) {
		this.cells = new Cells(spots as Spot[], 12);
		this.hits = new Uint32Array(spots.length);
		this.group.name = name;
		this.plain = plain;
		this.fine = shapes.length;
		this.meshes = [...shapes, ...(plain?.shapes ?? [])].map((shape, i) => {
			const geometry = shape.clone();
			const tone = new InstancedBufferAttribute(new Float32Array(most * 3), 3);
			tone.setUsage(DynamicDrawUsage);
			geometry.setAttribute('iTone', tone);
			const mesh = new InstancedMesh(geometry, material, most);
			mesh.instanceMatrix.setUsage(DynamicDrawUsage);
			mesh.count = 0;
			mesh.frustumCulled = false;
			mesh.castShadow = casts && i < shapes.length;
			mesh.receiveShadow = true;
			this.group.add(mesh);
			return mesh;
		});
	}

	update({ camera }: Frame): void {
		const eye = camera.position;
		const lens = Math.max(Math.tan((camera.fov * Math.PI) / 360) / Math.tan(Math.PI / 6), 0.3);
		const reach = this.reach / lens;
		const stands = this.at.distanceToSquared(eye) < (reach * 0.02) ** 2 && this.at.y !== 0;
		camera.getWorldDirection(this.ahead).setY(0).normalize();
		// Straight up or down there is no ahead: then everything around is asked for.
		const half = Math.atan(
			Math.tan((camera.fov * Math.PI) / 360) * Math.max(camera.aspect, 1) * 1.1
		);
		const wide = Math.abs(camera.matrixWorld.elements[9]!) > 0.6 ? -1 : Math.cos(half + 0.35);
		if (stands && (!this.plain || (wide === this.wide && this.ahead.dot(this.look) > 0.97))) return;
		this.at.copy(eye);
		this.look.copy(this.ahead);
		this.wide = wide;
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
		const far = Math.hypot(s.x - eye.x, s.y - eye.y, s.z - eye.z);
		const less = !!this.plain && far > this.plain.from;
		if (less && (s.x - eye.x) * this.look.x + (s.z - eye.z) * this.look.z < this.wide * far) return;
		const mesh = this.meshes[less ? this.fine + s.shape : s.shape]!;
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
