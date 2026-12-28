// The houses as a part that streams (contract.ts): what each kind of a tile looks like on the page,
// how far it is worth having, and what makes room for it.
import {
	type BufferGeometry,
	Color,
	Group,
	InstancedBufferAttribute,
	InstancedMesh,
	MathUtils,
	Matrix4,
	type Mesh,
	type MeshStandardMaterial,
	type Object3D,
	Sphere,
	Vector3
} from 'three';
import type { TileId } from '../../../city/tile';
import { HOUSES } from '../budget';
import type { Around, Eye, Kind, Part, Sheet, TileNote } from '../contract';
import { weightOf } from '../contract';
import type { Asked } from '../../parcel';
import { farMesh, nearMesh } from './look';
import type { HouseKind, Mason, Opened } from './mason';
import type { Skins } from './skins';

/** From the first row of houses up to the roofs the view opens; so far does each kind reach there. */
const opens = ({ above }: Eye) => MathUtils.smoothstep(above, 25, 90);
/** Down in the street the next houses hide the roofs behind them (facades/index.ts). */
const REACH: Record<HouseKind, (eye: Eye) => number> = {
	body: (eye) => 900 + 700 * opens(eye),
	gate: () => 420,
	things: (eye) => 900 + 700 * opens(eye),
	trim: () => 420,
	crown: (eye) => 620 + 980 * opens(eye)
};
/** Metres each kind is ranked nearer than it lies: walls first, what stands on them after. */
const FIRST: Record<HouseKind, number> = { body: 200, gate: 40, trim: 30, crown: 20, things: 0 };
export const HOUSE_KINDS: readonly Kind[] = (Object.keys(REACH) as HouseKind[]).map((name) => ({
	...{ name, reach: REACH[name], first: FIRST[name] },
	...(name !== 'body' && { on: 'body' })
}));

/** From higher up a sill is thinner than a pixel; and the most its relief may weigh: the heaviest
 * places in the city need a little less (gates/stream-lid.test.ts). */
const RELIEF = { above: 45, step: 14, most: 4e6 } as const;

export type Stuff = {
	skins: Skins;
	near: MeshStandardMaterial;
	far: MeshStandardMaterial;
	things: MeshStandardMaterial;
	/** The box every chimney and shed is a copy of. */
	box: BufferGeometry;
};

export class HousePart implements Part {
	readonly name = 'houses';
	readonly kinds = HOUSE_KINDS;
	readonly most = HOUSES;
	readonly tiles: readonly TileNote[];
	private readonly notes: ReadonlyMap<TileId, TileNote>;
	/** All that is seen: far houses, near ones, the relief. */
	readonly object = new Group();
	readonly around: Around;
	private readonly far = new Map<TileId, Mesh>();
	/** Tiles whose near houses are seen, and the parts that stand in the place of some houses. */
	private readonly near = new Map<TileId, Set<Object3D>>();
	private readonly there = new Set<string>();
	/** Rows of the skins' picture each thing on the card reads. */
	private readonly rows = new Map<Object3D, NonNullable<Sheet['skins']>[]>();

	constructor(
		{ tiles, sheets }: Opened,
		private readonly ask: Pick<Asked<Mason>, 'build' | 'relief' | 'free'>,
		private readonly stuff: Stuff
	) {
		this.tiles = tiles;
		this.notes = new Map(tiles.map((note) => [note.id, note]));
		this.spread(sheets);
		this.around = {
			...RELIEF,
			build: (x, z) => ask.relief(x, z, RELIEF.most, [...this.there]),
			dress: (sheets) => {
				const object = this.dress('relief', sheets);
				// The shader draws the shadow under every ledge already, and finer than a map can.
				object.traverse((o) => void (o.castShadow = false));
				return object;
			},
			weight: (object) => object.userData.bytes as number,
			shown: (object) => void this.object.add(object),
			gone: (object) => this.leave(object),
			refused: (sheets) => this.refused(sheets)
		};
	}

	/** Lays out the far houses. Not in the constructor: what lives on from there would keep the sheets
	 * with it, 7 MB that are on the card already. */
	private spread(sheets: Opened['sheets']): void {
		for (const [k, { id }] of this.tiles.entries()) {
			const sheet = sheets[k];
			if (!sheet) continue;
			const mesh = farMesh(sheet, this.stuff.far);
			mesh.name = `far ${id}`;
			this.far.set(id, mesh);
			this.object.add(mesh);
		}
	}

	/** The far houses, tile by tile. */
	distant(): Iterable<Mesh> {
		return this.far.values();
	}

	build(tile: TileId, kind: string): Promise<Sheet[]> {
		return this.ask.build(tile, kind as HouseKind);
	}

	dress(kind: string, sheets: Sheet[]): Object3D {
		const object = new Group();
		object.name = kind;
		object.matrixAutoUpdate = false;
		object.userData.bytes = sheets.reduce((n, s) => n + weightOf({ ...s, skins: undefined }), 0);
		for (const sheet of sheets) {
			if (sheet.skins) this.stuff.skins.write(sheet.skins);
			object.add(sheet.copies ? this.copies(sheet) : nearMesh(sheet, this.stuff.near));
		}
		const skins = sheets.flatMap((s) => (s.skins ? [{ ...s.skins, words: NONE }] : []));
		this.rows.set(object, skins);
		return object;
	}

	private copies({ rows, copies, ball: [x, y, z, r] }: Sheet): InstancedMesh {
		const mesh = new InstancedMesh(this.stuff.box, this.stuff.things, 0);
		const [place, tint] = rows.map(({ array, size }) => new InstancedBufferAttribute(array, size));
		mesh.count = copies!;
		mesh.instanceMatrix = place!;
		mesh.instanceColor = tint!;
		mesh.boundingSphere = new Sphere(new Vector3(x, y, z), r);
		mesh.receiveShadow = true;
		mesh.matrixAutoUpdate = false;
		return mesh;
	}

	shown(tile: TileId, _: string, object: Object3D): void {
		this.object.add(object);
		const near = this.near.get(tile) ?? new Set();
		this.near.set(tile, near.add(object));
		this.swap(tile);
	}

	gone(tile: TileId, _: string, object: Object3D): void {
		const near = this.near.get(tile);
		if (near?.delete(object) && !near.size) this.near.delete(tile);
		this.swap(tile);
		this.leave(object);
	}

	/** Whether something else stands in the place of a tile's houses. */
	rests = ({ instead }: TileNote): boolean => !!instead && this.there.has(instead);

	/** A part has come to stand in the place of its houses, or has gone: they give way in this frame,
	 * and what they held goes as soon as somebody looks at what is wanted. */
	replace(name: string, there: boolean): void {
		if (there) this.there.add(name);
		else this.there.delete(name);
		for (const { id, instead } of this.tiles) if (instead === name) this.swap(id);
	}

	/** Either the far houses of a tile are seen or the near ones, or neither where they rest. */
	private swap(tile: TileId): void {
		const rests = this.rests(this.notes.get(tile)!);
		const near = this.near.get(tile);
		for (const object of near ?? []) object.visible = !rests;
		const mesh = this.far.get(tile);
		if (mesh) mesh.visible = !rests && !near;
	}

	private leave(object: Object3D): void {
		object.removeFromParent();
		for (const child of object.children) {
			if ((child as InstancedMesh).isInstancedMesh) (child as InstancedMesh).dispose();
			else (child as Mesh).geometry.dispose();
		}
		// The worker may give these rows to others from now on; nothing on the card reads them.
		for (const { first, many } of this.rows.get(object) ?? []) void this.ask.free(first, many);
		this.rows.delete(object);
	}

	refused(sheets: Sheet[]): void {
		for (const { skins } of sheets) if (skins) void this.ask.free(skins.first, skins.many);
	}

	/** Shadows of cornices and chimneys are thinner than a dot of the shadow map from here on. */
	shades(x: number, z: number, above: number): void {
		for (const child of this.object.children) {
			const reach = SHADE[child.name];
			if (!reach) continue;
			for (const mesh of child.children) {
				const { center, radius } = (mesh as Mesh).geometry.boundingSphere!;
				const far = Math.hypot(center.x - x, center.z - z, above * 0.6) - radius;
				mesh.castShadow = far < reach;
			}
		}
	}

	/** One of each kind of thing that will come, so that its shaders are there before it. */
	samples(): Object3D {
		const row = new Group();
		row.name = 'samples';
		const list = (
			name: string,
			array: Sheet['rows'][number]['array'],
			size: number,
			unit = false
		) => ({ name, array, size, unit }) as Sheet['rows'][number];
		const sheet: Sheet = {
			rows: [
				list('position', new Float32Array(9), 3),
				list('normal', new Int8Array(12), 4, true),
				list('aAt', new Uint16Array(6), 2),
				list('aSkin', new Uint32Array(3), 1)
			],
			index: new Uint16Array(3),
			ball: [0, 0, 0, 1]
		};
		const one = new InstancedMesh(this.stuff.box, this.stuff.things, 1);
		one.setMatrixAt(0, new Matrix4().makeScale(0, 0, 0));
		one.setColorAt(0, new Color());
		one.receiveShadow = true;
		row.add(nearMesh(sheet, this.stuff.near), one);
		row.visible = false;
		return row;
	}

	dispose(): void {
		for (const mesh of this.far.values()) mesh.geometry.dispose();
		for (const it of Object.values(this.stuff)) it.dispose();
	}
}
const SHADE: Record<string, number> = { trim: 260, crown: 650 };
const NONE = new Uint32Array(0);
