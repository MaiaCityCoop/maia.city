// One square of plants, laid many times: a mesh for each ring around the eye.
import {
	DynamicDrawUsage,
	Group,
	InstancedBufferGeometry,
	InstancedInterleavedBuffer,
	InterleavedBufferAttribute,
	Mesh,
	type MeshStandardMaterial
} from 'three';
import { patch } from './material';
import type { Ring } from './rings';
import { type Ground, type Lot, type Squares, WORDS } from './squares';

/** Room for the squares of one lot; a wide view from low down needs about 90. */
const ROOM = 220;

/** A square for a ring, how many corners one plant takes of its index, and how many plants there
 * are in its near squares and in its far ones. */
export type Stencil = {
	geometry: InstancedBufferGeometry;
	each: number;
	counts: readonly [number, number];
};
type Laid = Lot & { count: number; mesh: Mesh; buffer: InstancedInterleavedBuffer };
type Layer = { ring: Ring; lots: readonly [Laid, Laid] };

function laid(
	whole: InstancedBufferGeometry,
	each: number,
	count: number,
	material: MeshStandardMaterial
): Laid {
	const geometry = new InstancedBufferGeometry();
	for (const [name, attribute] of Object.entries(whole.attributes))
		geometry.setAttribute(name, attribute);
	geometry.setIndex(whole.index);
	geometry.setDrawRange(0, count * each);
	const squares = new Float32Array(ROOM * WORDS);
	const buffer = new InstancedInterleavedBuffer(squares, WORDS);
	buffer.setUsage(DynamicDrawUsage);
	geometry.setAttribute('iSquare', new InterleavedBufferAttribute(buffer, 4, 0));
	geometry.setAttribute('iRing', new InterleavedBufferAttribute(buffer, 4, 4));
	geometry.instanceCount = 0;
	const mesh = new Mesh(geometry, material);
	mesh.frustumCulled = false;
	mesh.receiveShadow = true;
	mesh.onBeforeRender = (renderer, _scene, camera) => {
		const high = renderer.getRenderTarget()?.height ?? renderer.domElement.height;
		patch.uPixel.value = 2 / (camera.projectionMatrix.elements[5]! * high);
	};
	return { squares, n: 0, count, mesh, buffer };
}

export class Layers {
	readonly group = new Group();
	private readonly all: Layer[];

	constructor(rings: Ring[], stencil: (ring: Ring) => Stencil, material: MeshStandardMaterial) {
		this.all = rings.map((ring) => {
			const { geometry, each, counts } = stencil(ring);
			const lot = (count: number) => laid(geometry, each, count, material);
			return { ring, lots: [lot(counts[0]), lot(counts[1])] };
		});
		this.group.add(...this.all.flatMap((l) => l.lots.map((lot) => lot.mesh)));
	}

	/** Lays the squares the camera sees. `tall` is what the highest plant may measure. */
	lay(squares: Squares, ground: Ground, tall: number): void {
		for (const { ring, lots } of this.all) {
			squares.fill(ring, tall, ground, lots);
			for (const { mesh, buffer, n } of lots) {
				(mesh.geometry as InstancedBufferGeometry).instanceCount = n;
				mesh.visible = n > 0;
				mesh.position.copy(patch.uBase.value);
				if (!n) continue;
				buffer.clearUpdateRanges();
				buffer.addUpdateRange(0, n * WORDS);
				buffer.needsUpdate = true;
			}
		}
	}

	/** Plants handed to the graphics card in the last frame, for whoever counts. */
	get laid(): number {
		let sum = 0;
		for (const { lots } of this.all) for (const lot of lots) sum += lot.n * lot.count;
		return sum;
	}

	dispose(): void {
		for (const { lots } of this.all) for (const { mesh } of lots) mesh.geometry.dispose();
		this.group.clear();
	}
}
