// The rivers as a part that streams (contract.ts): quarters of a tile, each with the pictures of its
// squares, the walls along them and what lies on their gravel; and near by the numbers of its cells.
// Where none is, the ground goes on painting the river of the map, as it does all over the city from
// afar.
import { Group, type Material, type Mesh, type Object3D } from 'three';
import type { TileId } from '../../../city/tile';
import type { Thing } from '../../water/strewn';
import { WATER } from '../budget';
import type { Kind, Part, Sheet, TileNote } from '../contract';
import { sheetMesh } from '../ground/sheet';
import type { Asked } from '../../parcel';
import type { Basin } from './basin';
import { GRAIN } from './data';
import type { Lists } from './lists';
import type { Drawn, Pourer, Told } from './pour';
import { thingsIn } from './things';

/** Metres up to which a river is drawn. From the street it ends at its next bend or bridge; over the
 * roofs a wave of half a metre is less than a dot where the painted river begins. */
const DRAWN = 420;
/** Metres up to which the page knows each of its cells: as far as somebody rows, swims or throws. */
const KNOWN = 240;
/** Metres each is ranked nearer than it lies: whoever stands at the shore needs the river at once. */
const FIRST = 120;
export const WATER_KINDS: readonly Kind[] = [
	{ name: 'drawn', reach: () => DRAWN, first: FIRST },
	{ name: 'told', reach: () => KNOWN, first: FIRST }
];

type Tile = { object: Object3D; things: Thing[] };
/** The Eisbach wave draws its own water and walls where it stands. */
export type Wave = { stands: boolean; holds(x: number, z: number): boolean };

export class WaterTiles implements Part {
	readonly name = 'water';
	readonly kinds = WATER_KINDS;
	readonly most = WATER;
	/** The walls that stand around the eye. */
	readonly object = new Group();
	private readonly came = new WeakMap<Sheet[], Drawn | Told>();
	private readonly dressed = new Map<Object3D, Drawn | Told>();
	private readonly there = new Map<TileId, Tile>();

	constructor(
		readonly tiles: readonly TileNote[],
		private readonly ask: Pick<Asked<Pourer>, 'drawn' | 'told'>,
		private readonly material: Material,
		private readonly basin: Basin,
		private readonly lists: Lists,
		private readonly wave: Wave,
		private readonly lies: (things: readonly Thing[]) => void
	) {
		this.object.name = 'walls of the water';
	}

	async build(tile: TileId, kind: string): Promise<Sheet[]> {
		const it = kind === 'told' ? await this.ask.told(tile) : await this.ask.drawn(tile);
		const sheets = 'sheets' in it ? it.sheets : [];
		this.came.set(sheets, it);
		return sheets;
	}

	dress(_: string, sheets: Sheet[]): Object3D {
		const it = this.came.get(sheets)!;
		const object = new Group();
		object.matrixAutoUpdate = false;
		this.dressed.set(object, 'sheets' in it ? { ...it, sheets: [] } : it);
		if (!('from' in it)) return object;
		for (const sheet of sheets) {
			const mesh = sheetMesh(sheet, this.material);
			// Its corners are told in steps from the middle of the tile.
			mesh.position.set(...it.from);
			mesh.scale.setScalar(GRAIN);
			mesh.updateMatrix();
			if (this.wave.stands) mesh.geometry.setDrawRange(0, it.always);
			object.add(mesh);
		}
		return object;
	}

	shown(tile: TileId, _: string, object: Object3D): void {
		const it = this.dressed.get(object)!;
		if ('layers' in it) {
			this.lists.add(tile, it);
			return;
		}
		const { wave } = this;
		const all = thingsIn(it.things);
		const things = wave.stands ? all.filter(({ x, z }) => !wave.holds(x, z)) : all;
		this.there.set(tile, { object, things });
		// Walls wait for their water, or they would stand in the river the ground paints.
		object.visible = false;
		this.object.add(object);
		this.basin.add(tile, it);
	}

	/** One frame's share of the squares; what is whole is seen. */
	pour(): void {
		if (!this.basin.pour()) return;
		for (const [id, { object }] of this.there) object.visible = this.basin.has(id);
		this.tell();
	}

	gone(tile: TileId, kind: string, object: Object3D, seen: boolean): void {
		this.dressed.delete(object);
		if (seen && kind === 'told') this.lists.delete(tile);
		else if (seen) {
			this.there.delete(tile);
			this.basin.delete(tile);
			this.tell();
		}
		object.removeFromParent();
		for (const mesh of object.children) (mesh as Mesh).geometry.dispose();
	}

	private tell(): void {
		const all = [...this.there].filter(([id]) => this.basin.has(id));
		this.lies(all.flatMap(([, { things }]) => things));
	}

	/** Tiles that are drawn or wait for their last squares. */
	get size(): number {
		return this.there.size;
	}
}
