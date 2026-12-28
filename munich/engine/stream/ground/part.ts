// The ground as a part that streams (contract.ts). Whole tiles without kerbs reach far; quarters of
// them with kerbs lie around the eye and take the place of the same quarter of the plain ground, in
// the frame in which they come. Under both lies the ground of the whole city (far.ts).
import { Group, type Material, MathUtils, type Mesh, type Object3D } from 'three';
import type { Box } from '../../../city/geo';
import type { TileId } from '../../../city/tile';
import { GROUND } from '../budget';
import type { Eye, Kind, Part, Sheet, TileNote } from '../contract';
import type { Asked } from '../../parcel';
import { WHOLE } from './data';
import { around, type Lawns } from './lawns';
import type { There } from './look';
import type { GroundKind, Laid, Paver } from './paver';
import type { Rolling } from './rolling';
import { groundMesh } from './sheet';

/** From the first row of houses up to the roofs the view opens. */
const opens = ({ above }: Eye) => MathUtils.smoothstep(above, 25, 90);
/** Metres up to which each kind is worth its bytes. Farther off than `fine` a kerb is a third of a
 * dot on a phone; and four metres, the dots of the far ground, are two dots of the screen where the
 * plain ground ends for whoever looks over the roofs. Down in a street nobody sees that far. */
const REACH: Record<GroundKind, (eye: Eye) => number> = {
	plain: (eye) => 1000 + 500 * opens(eye),
	fine: () => 340
};
/** Metres each is ranked nearer than it lies: what one stands on comes before the houses. */
const FIRST: Record<GroundKind, number> = { plain: 300, fine: 120 };
export const GROUND_KINDS: readonly Kind[] = (Object.keys(REACH) as GroundKind[]).map((name) => ({
	...{ name, reach: REACH[name], first: FIRST[name] }
}));
type Plain = { mesh: Mesh; quarters: Map<TileId, { first: number; many: number }> };

/** What somebody asks for all the time of the tiles that are there. */
export type Known = { lawns: Lawns; field: Rolling; changed(box: Box): void };

export class GroundPart implements Part {
	readonly name = 'ground';
	readonly kinds = GROUND_KINDS;
	readonly most = GROUND;
	readonly tiles: readonly TileNote[];
	/** All that lies around the eye. */
	readonly object = new Group();
	private readonly notes: ReadonlyMap<TileId, TileNote>;
	private readonly plain = new Map<TileId, Plain>();
	private readonly fine = new Map<TileId, Object3D>();
	/** What came with the sheets of a tile, until it is seen, and from then on. */
	private readonly came = new WeakMap<Sheet[], Laid>();
	private readonly laid = new Map<Object3D, Laid>();

	constructor(
		tiles: readonly TileNote[],
		private readonly ask: Pick<Asked<Paver>, 'build'>,
		private readonly material: Material,
		private readonly there: There,
		private readonly known: Known
	) {
		this.tiles = tiles;
		this.notes = new Map(tiles.map((note) => [note.id, note]));
		this.object.name = 'ground';
	}

	async build(tile: TileId): Promise<Sheet[]> {
		const laid = await this.ask.build(tile);
		this.came.set(laid.sheets, laid);
		return laid.sheets;
	}

	dress(kind: string, sheets: Sheet[]): Object3D {
		const laid = this.came.get(sheets)!;
		const object = new Group();
		object.name = kind;
		object.matrixAutoUpdate = false;
		for (const sheet of sheets) object.add(groundMesh(sheet, laid.from, this.material));
		// The sheets are on their way to the card; only the lists that are asked for stay.
		this.laid.set(object, { ...laid, sheets: [] });
		return object;
	}

	shown(tile: TileId, kind: string, object: Object3D): void {
		const laid = this.laid.get(object)!;
		this.object.add(object);
		const [mesh] = object.children as Mesh[];
		if (kind === 'fine') {
			if (mesh) this.fine.set(tile, object);
		} else {
			const own = laid.quarters.map((id, k) => [id, laid.stretches[k]!] as const);
			this.plain.set(tile, { mesh: mesh!, quarters: new Map(own) });
		}
		this.arrange(tile.slice(0, WHOLE));
		this.tell(tile, laid, true);
	}

	gone(tile: TileId, kind: string, object: Object3D, seen: boolean): void {
		const laid = this.laid.get(object)!;
		this.laid.delete(object);
		if (seen) {
			(kind === 'fine' ? this.fine : this.plain).delete(tile);
			this.arrange(tile.slice(0, WHOLE));
			this.tell(tile, laid, false);
		}
		object.removeFromParent();
		for (const mesh of object.children) (mesh as Mesh).geometry.dispose();
	}

	/** Shows every place of a tile once: with kerbs where those are there, else plain, else from afar. */
	private arrange(tile: TileId): void {
		const plain = this.plain.get(tile);
		this.there.set(tile, !!plain);
		// Kerbs that came first wait for the rest, or they would lie in the far ground.
		for (const [id, object] of this.fine) if (id.startsWith(tile)) object.visible = !!plain;
		if (!plain) return;
		const { geometry } = plain.mesh;
		geometry.clearGroups();
		let last: { start: number; count: number } | undefined;
		for (const [id, { first, many }] of plain.quarters) {
			if (this.fine.has(id) || !many) continue;
			if (last && last.start + last.count === first) last.count += many;
			else {
				geometry.addGroup(first, many, 0);
				last = geometry.groups.at(-1);
			}
		}
		plain.mesh.visible = geometry.groups.length > 0;
		plain.mesh.material = [this.material];
	}

	/** Lawns and field come with their tile and go with it. */
	private tell(tile: TileId, { lawns, gaps, field }: Laid, there: boolean): void {
		const { known } = this;
		if (lawns) known.lawns.patch(lawns.at, lawns.bits, there);
		if (gaps) known.lawns.block(gaps.at, gaps.mm, there);
		if (field && there) known.field.add(tile, field);
		else if (field) known.field.delete(tile);
		if (there && (lawns || gaps)) known.changed(around(this.notes.get(tile)!.box));
	}

	/** For the gates: which tile a thing belongs to, where a quarter lies in a plain tile, and whether
	 * a quarter has any ground at all. */
	nameOf = (object: Object3D): TileId | undefined =>
		[...this.fine, ...this.plainObjects()].find(([, it]) => it === object)?.[0];
	private *plainObjects(): Generator<[TileId, Object3D]> {
		for (const [id, { mesh }] of this.plain) yield [id, mesh.parent!];
	}
	stretchOf(object: Object3D, quarter: TileId): { first: number; many: number } | undefined {
		const id = this.nameOf(object);
		return id ? this.plain.get(id)?.quarters.get(quarter) : undefined;
	}
	has = (quarter: TileId): boolean =>
		!!this.plain.get(quarter.slice(0, WHOLE))?.quarters.get(quarter)?.many;

	dispose(): void {
		this.material.dispose();
	}
}
