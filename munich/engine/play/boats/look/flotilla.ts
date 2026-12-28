// Every boat, oar and board of the hire in one draw call. A thing is a number: it gets a model, a
// near and a plain one, its colours once, and a matrix every frame.
//
// A rowing boat's floor lies under the level of the lake, and the lake is one flat sheet. So the
// boats are drawn first, then an unseen lid over each open hull that only marks how near it is,
// and the water after it stays outside.
import {
	BatchedMesh,
	BufferAttribute,
	BufferGeometry,
	DoubleSide,
	DynamicDrawUsage,
	InstancedMesh,
	type Matrix4,
	MeshBasicMaterial,
	Object3D,
	Sphere
} from 'three';
import { settle } from '../../../render/once';
import { made, pause } from '../../../render/queue';
import { cranks, pedalboat, tiller } from '../model/pedalboat';
import { hire } from '../model/hire';
import { oar } from '../model/oar';
import { lid, rowboat, rowing, waterline } from '../model/rowboat';
import type { Shape } from '../model/shape';
import { boatPaint, Cards } from './material';

/** What can be put on the lake. A plain model is drawn from afar. */
const MODELS = {
	row: [() => rowing(true), () => rowboat(false)],
	pedal: [() => pedalboat(true), () => pedalboat(false)],
	oar: [() => oar(true), () => oar(false)],
	cranks: [cranks],
	tiller: [tiller],
	hire: [hire]
} satisfies Record<string, (() => Shape | Generator<void, Shape>)[]>;
export type ModelName = keyof typeof MODELS;
/** Metres from the eye up to which a thing is drawn in full; small things vanish at the second, and
 * beyond the third nobody can tell whether it casts a shadow. */
const NEAR: Record<ModelName, [number, number, number]> = {
	row: [26, 900, 60],
	pedal: [26, 900, 60],
	oar: [22, 260, 26],
	cranks: [30, 30, 0],
	tiller: [30, 30, 0],
	hire: [900, 900, 260]
};

type Moulds = { name: ModelName; geometries: BufferGeometry[]; merged?: BufferGeometry }[];
/** Moulds that lie ready for the next flotillas: the hire's own and that of whoever takes guests.
 * Those draw from one and the same list of corners, which only the card keeps. */
let ready: Moulds | undefined;
/** Shapes the models one after the other. They are kept until spent() is called. */
export function* moulded(): Generator<void, void> {
	if (ready) return;
	const all: Moulds = [];
	for (const [name, makes] of Object.entries(MODELS)) {
		const geometries: BufferGeometry[] = [];
		for (const make of makes) {
			const making = make();
			const shape = yield* pause('next' in making ? yield* making : making);
			const geometry = yield* pause(yield* shape.building());
			// How big it is: whoever puts it together with others takes that from here.
			yield* pause(geometry.computeBoundingBox());
			yield* pause(geometry.computeBoundingSphere());
			geometries.push(geometry);
		}
		all.push({ name: name as ModelName, geometries });
	}
	ready = all;
}
export function spent(): void {
	for (const { geometries } of ready ?? []) for (const g of geometries) g.dispose();
	ready = undefined;
}

/** All flotillas of the same moulds put them together in the same way, so the first one's corners
 * serve the others. */
function merge(mesh: BatchedMesh, shapes: Moulds): void {
	const first = shapes[0]!;
	if (first.merged) {
		mesh.geometry.dispose();
		mesh.geometry = first.merged;
	}
	// How big each of them is has to be known before the corners are gone.
	shapes
		.flatMap((s) => s.geometries)
		.forEach((_, id) => mesh.getBoundingSphereAt(id, new Sphere()));
	if (first.merged) return;
	first.merged = mesh.geometry;
	settle(mesh);
}

type Fitted = { cards: Cards; mesh: BatchedMesh; ids: Map<ModelName, number[]> };

/** One mesh with every model in it, for so many things. */
function* fitted(count: number): Generator<void, Fitted> {
	const own = !ready;
	yield* moulded();
	const shapes = ready!;
	const all = shapes.flatMap((s) => s.geometries);
	const points = all.reduce((sum, g) => sum + g.attributes.position!.count, 0);
	const corners = all.reduce((sum, g) => sum + g.index!.count, 0);
	const cards = yield* pause(new Cards(count));
	const mesh = yield* pause(new BatchedMesh(count, points, corners, boatPaint(cards)));
	const ids: Fitted['ids'] = new Map();
	for (const { name, geometries } of shapes) {
		const mine: number[] = [];
		for (const g of geometries) mine.push(yield* pause(mesh.addGeometry(g)));
		ids.set(name, mine);
	}
	if (own) spent();
	else merge(mesh, shapes);
	return { cards, mesh, ids };
}

export class Flotilla {
	readonly object = new Object3D();
	readonly cards: Cards;
	private readonly mesh: BatchedMesh;
	private readonly lids: InstancedMesh<BufferGeometry, MeshBasicMaterial>;
	private readonly bellies: InstancedMesh<BufferGeometry, MeshBasicMaterial>;
	private readonly ids: Map<ModelName, number[]>;
	private readonly kinds: ModelName[] = [];
	/** Things that are drawn in this picture, but cast no shadow. */
	private readonly unshaded = new Set<number>();
	private open = 0;

	/** The same in pieces. */
	static *launched(count: number, rowers: number): Generator<void, Flotilla> {
		return new Flotilla(count, rowers, yield* pause(yield* fitted(count)));
	}

	constructor(count: number, rowers: number, { cards, mesh, ids } = made(fitted(count))) {
		[this.cards, this.mesh, this.ids] = [cards, mesh, ids];
		mesh.name = 'boats';
		mesh.sortObjects = false;
		mesh.castShadow = mesh.receiveShadow = true;
		mesh.frustumCulled = false;
		mesh.renderOrder = -2;
		this.shade();
		this.lids = new InstancedMesh(
			sheet(lid()),
			new MeshBasicMaterial({ side: DoubleSide }),
			rowers
		);
		this.lids.material.colorWrite = false;
		this.lids.instanceMatrix.setUsage(DynamicDrawUsage);
		this.lids.frustumCulled = false;
		this.lids.renderOrder = -1;
		this.lids.name = 'lids';
		// The lake cuts a hull at its surface and mirrors what is above. Without a bottom one would
		// see the benches from below in it; from above this dark sheet turns its back and is gone.
		const dark = new MeshBasicMaterial({ color: 0x120a07 });
		this.bellies = new InstancedMesh(sheet(waterline()), dark, rowers);
		this.bellies.instanceMatrix = this.lids.instanceMatrix;
		this.bellies.frustumCulled = false;
		this.bellies.renderOrder = -2;
		this.bellies.name = 'bellies';
		this.object.add(mesh, this.lids, this.bellies);
	}

	/** Leaves the far things out while the shadows are drawn. */
	private shade(): void {
		const { mesh, unshaded } = this;
		const own = mesh.onBeforeShadow;
		mesh.onBeforeShadow = (...args) => {
			for (const id of unshaded) mesh.setVisibleAt(id, false);
			own.apply(mesh, args);
			for (const id of unshaded) mesh.setVisibleAt(id, true);
		};
	}

	/** How many things are drawn, and how many of them cast a shadow. */
	seen(): { drawn: number; shaded: number } {
		const drawn = this.kinds.filter((_, id) => this.mesh.getVisibleAt(id)).length;
		return { drawn, shaded: drawn - this.unshaded.size };
	}

	/** A new thing; its number is where its matrix and its card go. */
	add(
		name: ModelName,
		colour: readonly number[] = [0, 0, 0],
		no = 0,
		second: readonly number[] = [0, 0, 0],
		own = 0
	): number {
		const id = this.mesh.addInstance(this.ids.get(name)![0]!);
		this.kinds[id] = name;
		this.cards.put(id, colour, no, second, own);
		return id;
	}

	/** Puts a thing into the city, `far` metres from the eye. */
	put(id: number, matrix: Matrix4, far: number): void {
		const name = this.kinds[id]!;
		const [near, seen, shaded] = NEAR[name];
		if (far >= seen) {
			this.hide(id);
			return;
		}
		this.mesh.setVisibleAt(id, true);
		if (far < shaded) this.unshaded.delete(id);
		else this.unshaded.add(id);
		const models = this.ids.get(name)!;
		this.mesh.setGeometryIdAt(id, models[far < near ? 0 : models.length - 1]!);
		this.mesh.setMatrixAt(id, matrix);
	}

	hide(id: number): void {
		this.mesh.setVisibleAt(id, false);
		this.unshaded.delete(id);
	}

	/** Keeps the lake out of an open hull this frame. */
	cover(matrix: Matrix4): void {
		if (this.open < this.lids.instanceMatrix.count) this.lids.setMatrixAt(this.open++, matrix);
	}

	/** All things are in their place: hands the lids over and starts anew. */
	done(): void {
		this.lids.count = this.bellies.count = this.open;
		this.lids.instanceMatrix.needsUpdate = true;
		this.open = 0;
	}

	dispose(): void {
		this.mesh.material.dispose();
		this.mesh.dispose();
		this.cards.texture.dispose();
		for (const it of [this.lids, this.bellies]) {
			it.geometry.dispose();
			it.material.dispose();
			it.dispose();
		}
	}
}

/** A level sheet inside an outline that runs up the left side and back down the right. */
function sheet(ring: readonly (readonly number[])[]): BufferGeometry {
	const n = ring.length / 2;
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(new Float32Array(ring.flat()), 3));
	const index: number[] = [];
	for (let i = 0; i + 1 < n; i++) {
		const [a, b] = [ring.length - 1 - i, ring.length - 2 - i];
		index.push(i, i + 1, a, i + 1, b, a);
	}
	g.setIndex(index);
	return g;
}
