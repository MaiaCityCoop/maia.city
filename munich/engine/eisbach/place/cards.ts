// Every spray of leaves in the gorge: crowns, saplings, boughs over the water, ivy, nettles, the
// fence's wire. Each is one card, all of them one draw call. A card knows where it grows, which way
// it lies, what it carries in every season and how much of the sky it sees (leaves.ts).
import {
	BufferAttribute,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	Mesh,
	Sphere,
	Vector3
} from 'three';
import type { Season } from '../../../film/types';
import type { Frame } from '../../part';
import { letGo } from '../../render/once';
import { ZERO } from '../plan';
import { clamp, mix } from './dice';
import { foliageDepth, foliageMaterial, foliage } from './foliage';
import { type Leaves, WORDS } from './leaves';

export { HUES, worn } from './leaves';

/** The middle of all cards, and metres around it in which they hang. */
const WOOD = new Sphere(new Vector3(914, ZERO + 5, -700), 95);

/** One square a card: across the twig, and along it from its foot. */
function geometryOf({ place, lie, face, look, tint }: Leaves): InstancedBufferGeometry {
	const geometry = new InstancedBufferGeometry();
	const square = [-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0];
	geometry.setAttribute('position', new BufferAttribute(new Float32Array(square), 3));
	geometry.setIndex([0, 1, 2, 0, 2, 3]);
	const add = (name: string, array: Leaves['place' | 'lie' | 'look'], unit: boolean) => {
		const list = new InstancedBufferAttribute(array, WORDS, unit);
		// Another season brings other lists: once these are on the card nobody asks for them again.
		letGo(list);
		geometry.setAttribute(name, list);
	};
	add('iPlace', place, false);
	add('iLie', lie, true);
	add('iFace', face, true);
	add('iLook', look, false);
	add('iTint', tint, true);
	geometry.boundingSphere = WOOD;
	return geometry;
}

export class Foliage {
	readonly mesh: Mesh<InstancedBufferGeometry>;
	private readonly depth = foliageDepth();
	private readonly material = foliageMaterial();
	/** Cards there are in this season. */
	private all: number;

	constructor(leaves: Leaves) {
		this.all = leaves.count;
		this.mesh = new Mesh(geometryOf(leaves), this.material);
		this.mesh.name = 'leaves';
		this.mesh.castShadow = this.mesh.receiveShadow = true;
		this.mesh.customDepthMaterial = this.depth;
		this.mesh.matrixAutoUpdate = false;
		// Shadows make do with fewer and larger cards.
		let seen = this.all;
		this.mesh.onBeforeShadow = () => {
			const { geometry } = this.mesh;
			seen = geometry.instanceCount;
			geometry.instanceCount = Math.ceil(this.all * foliage.uFew.value);
		};
		this.mesh.onAfterShadow = () => {
			this.mesh.geometry.instanceCount = seen;
		};
	}

	/** Puts the cards of a season on the graphics card: what is there, its colour, its leaves. */
	wear(leaves: Leaves): void {
		this.mesh.geometry.dispose();
		this.mesh.geometry = geometryOf(leaves);
		this.all = leaves.count;
	}

	/** Near by all cards; from afar fewer and larger ones. */
	update({ camera, quality }: Frame, middle: Vector3): void {
		const far = clamp((camera.position.distanceTo(middle) - 60) / 60);
		const loss = quality === 'low' ? Math.max(far, 0.7) : far;
		foliage.uLoss.value = loss;
		const part = mix(1, foliage.uFew.value, loss) + 0.02;
		this.mesh.geometry.instanceCount = Math.min(Math.ceil(this.all * part), this.all);
	}

	dispose(): void {
		this.mesh.geometry.dispose();
		this.material.dispose();
		this.depth.dispose();
	}
}

/** How much of the light the crowns let through in a season. */
export const LEAFY: Record<Season, number> = { spring: 1, summer: 1, autumn: 0.35, winter: 0 };
