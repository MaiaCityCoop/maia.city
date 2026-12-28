// Puts the lists of a thing on the card before it is seen, sheet by sheet, and lets the page's own
// copies go. Nothing but a real draw makes three.js send a list, so three corners of each sheet are
// drawn into a picture of one dot nobody looks at, with the plainest material there is.
import {
	type BufferAttribute,
	type BufferGeometry,
	Camera,
	type InstancedMesh,
	type InterleavedBufferAttribute,
	type Material,
	type Mesh,
	MeshBasicMaterial,
	type Object3D,
	Scene,
	type WebGLRenderer,
	WebGLRenderTarget
} from 'three';

type List = { array: ArrayLike<number>; onUploadCallback?: () => void };
const listsOf = (geometry: BufferGeometry, more: (BufferAttribute | null)[]): List[] =>
	[...Object.values(geometry.attributes), geometry.index, ...more].flatMap((a) =>
		a ? [(a as InterleavedBufferAttribute).data ?? (a as BufferAttribute)] : []
	);

export class Sender {
	private readonly scene = new Scene();
	private readonly camera = new Camera();
	private readonly dot = new WebGLRenderTarget(1, 1, { depthBuffer: false });
	private readonly plain: Material = new MeshBasicMaterial();

	constructor(private readonly renderer: WebGLRenderer) {
		this.scene.matrixWorldAutoUpdate = false;
		this.scene.overrideMaterial = this.plain;
	}

	/** One sheet at a step; each step says how many bytes went. */
	*send(root: Object3D): Generator<number, void> {
		const all: Mesh[] = [];
		root.traverse((o) => void ((o as Mesh).isMesh && all.push(o as Mesh)));
		for (const mesh of all) yield this.one(mesh);
	}

	private one(mesh: Mesh): number {
		const { renderer, scene, camera } = this;
		const { geometry, visible, frustumCulled } = mesh;
		const { start, count } = geometry.drawRange;
		const before = renderer.getRenderTarget();
		const lists = new Set(
			listsOf(geometry, [
				(mesh as Partial<InstancedMesh>).instanceMatrix ?? null,
				(mesh as Partial<InstancedMesh>).instanceColor ?? null
			])
		);
		let bytes = 0;
		for (const { array } of lists) bytes += (array as Uint8Array).byteLength;
		[mesh.visible, mesh.frustumCulled] = [true, false];
		geometry.setDrawRange(start, 3);
		scene.children = [mesh];
		try {
			renderer.setRenderTarget(this.dot);
			renderer.render(scene, camera);
		} finally {
			renderer.setRenderTarget(before);
			scene.children = [];
			geometry.setDrawRange(start, count);
			[mesh.visible, mesh.frustumCulled] = [visible, frustumCulled];
		}
		for (const list of lists) {
			const Kind = list.array.constructor as typeof Float32Array;
			list.array = new Kind(0);
		}
		return bytes;
	}

	dispose(): void {
		this.dot.dispose();
		this.plain.dispose();
	}
}
