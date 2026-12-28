// Draws street furniture, however whoever has it keeps it: the whole city as things with names
// (things.ts), a phone as a few bytes each (engine/stream/street). One draw call for all of it. The
// library holds each model near and far; this decides every frame which things are in view and close
// enough to be worth their triangles.
import { type Camera, type DataTexture, DoubleSide, Group, type IUniform } from 'three';
import { MeshStandardMaterial, Vector3 } from 'three';
import type { Frame } from '../part';
import { weathered } from '../surface';
import { CATALOG, KINDS } from './catalog';
import { ChunkMesh } from './chunks';
import { graft, shadowOf } from './graft';
import type { Library, Piece } from './library';
import {
	THING_BODY,
	THING_COLOUR,
	THING_GLOW,
	THING_HEAD,
	THING_ROUGH,
	THING_SKIN
} from './thing-glsl';

/** Side of the squares things are sorted by. */
export const CELL = 40;
/** Half a cell's diagonal and a bit, for what reaches over its edge. */
const ROUND = CELL * 0.8;
/** Metres up to which a thing throws a shadow of its own, and the farthest one is seen. */
const SHADOWS = 50;
const SEEN = 900;

/** The middle of a square, and the first and the last of the things in it. */
export type Cell = { x: number; z: number; from: number; to: number };
/** What the choice asks of a thing: its place, and how much longer than its model it is. */
export type Spot = { x: number; y: number; z: number; long: number };
export type Stock = {
	cells: readonly Cell[];
	/** The number of each thing's kind in the catalogue. */
	kinds: Uint8Array;
	/** Writes where a thing stands; false if it is not there now. */
	stands(i: number, winter: boolean, to: Spot): boolean;
};

/** The models of each kind that is about, by its number: as near, a little off, and far away. */
export type Moulded = { fine: Piece[]; plain: Piece[]; specks: Piece[] };
/** Moulds them into a library, a model at a step. */
export function* moulding(kinds: Uint8Array, library: Library): Generator<void, Moulded> {
	const out: Moulded = { fine: [], plain: [], specks: [] };
	for (const k of new Set(kinds)) {
		const { make, speck } = CATALOG[KINDS[k]!];
		out.fine[k] = library.pieces[library.add(make(true))]!;
		yield;
		out.plain[k] = library.pieces[library.add(make(false))]!;
		out.specks[k] = speck ? library.pieces[library.add(speck())]! : out.plain[k];
		yield;
	}
	return out;
}

export class Furnishing {
	readonly object = new Group();
	readonly drawn: ChunkMesh;
	readonly shadows: ChunkMesh;
	private readonly ahead = new Vector3();
	private readonly right = new Vector3();
	private readonly up = new Vector3();
	private readonly spot: Spot = { x: 0, y: 0, z: 0, long: 1 };

	/** `texture` holds the rows the shader reads (thing-glsl.ts). */
	constructor(
		private readonly stock: Stock,
		private readonly models: Moulded,
		texture: DataTexture,
		uniforms: Record<string, IUniform>
	) {
		const lit = this.material({ ...uniforms, uThings: { value: texture } });
		this.drawn = new ChunkMesh(lit.surface, 9000);
		this.drawn.receiveShadow = true;
		this.shadows = new ChunkMesh(lit.surface, 3500).castOnly(lit.shadow, 170);
		// film/solid.ts looks at what stands, and finds it by this name.
		this.object.name = 'furniture of the streets';
		this.object.add(this.drawn, this.shadows);
	}

	private material(uniforms: Record<string, IUniform>) {
		const g = { name: 'things', uniforms, head: THING_HEAD, body: THING_BODY };
		const plain = new MeshStandardMaterial({
			metalness: 1,
			side: DoubleSide,
			alphaToCoverage: true
		});
		const surface = weathered(plain, {
			soak: 0.18,
			film: 0.12,
			head: THING_SKIN,
			colour: THING_COLOUR,
			rough: THING_ROUGH,
			glow: THING_GLOW
		});
		return { surface: graft(surface, g), shadow: shadowOf(g) };
	}

	update(frame: Frame): void {
		this.drawn.begin();
		this.shadows.begin();
		this.choose(frame.camera, frame.air.season === 'winter');
		this.drawn.end();
		this.shadows.end();
	}

	private choose(camera: Camera, winter: boolean): void {
		const e = camera.matrixWorld.elements;
		this.right.set(e[0]!, e[1]!, e[2]!);
		this.up.set(e[4]!, e[5]!, e[6]!);
		this.ahead.set(-e[8]!, -e[9]!, -e[10]!);
		const lens = camera.projectionMatrix.elements;
		// A long lens brings things nearer than they are.
		const zoom = Math.max(lens[5]! / 2.6, 0.7);
		for (const cell of this.stock.cells) {
			const far = Math.hypot(cell.x - e[12]!, cell.z - e[14]!);
			if (far - ROUND > SEEN * zoom) continue;
			// From above, a cell's own depth is not known yet, so only level views skip whole cells.
			if (
				far > ROUND + SHADOWS &&
				this.ahead.y > -0.3 &&
				!this.inView(cell.x, e[13]!, cell.z, e, lens, ROUND, true)
			)
				continue;
			for (let i = cell.from; i < cell.to; i++) this.consider(i, e, lens, zoom, winter);
		}
	}

	private consider(i: number, e: number[], lens: number[], zoom: number, winter: boolean): void {
		const { stock, spot } = this;
		const { fine, plain, specks } = this.models;
		if (!stock.stands(i, winter, spot)) return;
		const { x, y, z } = spot;
		const kind = stock.kinds[i]!;
		const rule = CATALOG[KINDS[kind]!];
		const far = Math.hypot(x - e[12]!, y - e[13]!, z - e[14]!) / zoom;
		if (far > rule.seen) return;
		if (far < SHADOWS && rule.room > 0) this.shadows.put(i, plain[kind]!);
		const reach = Math.max(rule.reach, spot.long / 2);
		if (!this.inView(x, y + rule.reach / 2, z, e, lens, reach, false)) return;
		const model = far < rule.fine ? fine : far < rule.fine * 2.6 ? plain : specks;
		this.drawn.put(i, model[kind]!);
	}

	/** Whether a ball around a point shows in the picture; `flat` ignores how high it is. */
	private inView(
		x: number,
		y: number,
		z: number,
		e: number[],
		lens: number[],
		r: number,
		flat: boolean
	): boolean {
		const dx = x - e[12]!;
		const dy = y - e[13]!;
		const dz = z - e[14]!;
		const deep = dx * this.ahead.x + dy * this.ahead.y + dz * this.ahead.z;
		if (deep < -r) return false;
		const across = Math.abs(dx * this.right.x + dy * this.right.y + dz * this.right.z);
		if (across * lens[0]! > deep + r * (lens[0]! + 1)) return false;
		if (flat) return true;
		const high = Math.abs(dx * this.up.x + dy * this.up.y + dz * this.up.z);
		return high * lens[5]! <= deep + r * (lens[5]! + 1);
	}

	dispose(): void {
		for (const mesh of [this.drawn, this.shadows]) {
			mesh.geometry.dispose();
			mesh.material.dispose();
			mesh.customDepthMaterial?.dispose();
		}
	}
}
