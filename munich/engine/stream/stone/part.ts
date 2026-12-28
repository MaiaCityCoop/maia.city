// The stone of a small city as a part that streams (contract.ts): all buildings of a set stand from
// the first frame on as they look from afar, and whoever comes near one gets its small parts, with
// the bodies that were cut out of them. The rules of when are those of the whole city
// (landmarks/detail.ts); what comes is what the whole city moulds, for the bake has moulded it.
import { Group, type Material, type Mesh, type Object3D } from 'three';
import type { TileId } from '../../../city/tile';
import { nearby, toEdge, within } from '../../landmarks/detail';
import { newTouch, type Solids, type Touch } from '../../move/solids';
import type { Indoors } from '../../move/space';
import type { Frame, Quality } from '../../part';
import type { Kind, Part, Sheet, TileNote, Weight } from '../contract';
import { sheetMesh } from '../ground/sheet';
import type { Asked } from '../../parcel';
import type { Carved, Carver, Opened } from './carver';
import type { Piece, Place } from './data';
import { revived } from './revived';

type Stone = { place: Place; far: Object3D; near?: Object3D };
/** The bodies of one building, and the square it stands in. */
type Body = { box: TileNote['box']; solids: Solids; names: string[] };

/** Metres before the small parts are seen at which they are fetched, for whoever stands still: a wish
 * looks along the way one moves by itself (wishes.ts). */
const AHEAD = 40;
/** Metres within which somebody could touch what stands in a square. */
const TOUCH = 3;
/** Metres the land by the river lies under Marienplatz at most, from where heights are counted. */
const LOW = 20;
const kindOf = ({ near }: Place): string => `near ${near ?? ''}`.trim();

export class StonePart implements Part {
	readonly tiles: readonly TileNote[];
	readonly kinds: readonly Kind[];
	/** Every building of the set. */
	readonly places: readonly Place[];
	/** All that is seen of it. */
	readonly object = new Group();
	/** For whoever walks: what stands around him in its own shape. */
	readonly indoors: Indoors;
	private quality: Quality = 'low';
	private readonly stones = new Map<TileId, Stone>();
	private readonly came = new WeakMap<Sheet[], Carved>();
	private readonly dressed = new Map<Object3D, Carved>();
	private readonly bodies = new Map<TileId, Body>();

	/** `name` is the set's: the worker finds its files by it. */
	constructor(
		readonly name: string,
		opened: Opened,
		private readonly ask: Pick<Asked<Carver>, 'build'>,
		private readonly material: Material,
		readonly most?: Weight
	) {
		this.object.name = name;
		const { places } = opened;
		this.places = places;
		const wide = Math.max(...places.map(({ reach }) => reach));
		const kinds = new Map(places.map((it) => [kindOf(it), it]));
		this.kinds = [...kinds].map(([kind, it]) => ({
			name: kind,
			reach: ({ above }) => this.reach(it, above, wide)
		}));
		this.tiles = places.map((it) => ({
			id: it.file,
			box: squareOf(it),
			bytes: { [kindOf(it)]: it.bytes }
		}));
		this.raise(opened);
		this.indoors = this.standing();
	}

	/** Every building as it looks from afar. Not among the lines above: the reach of a kind,
	 * which is handed out there, would hold the sheets for as long as the city stands. */
	private raise({ places, pieces, each, sheets }: Opened): void {
		let first = 0;
		places.forEach((place, k) => {
			const until = first + each[k]!;
			const far = this.stand(sheets.slice(first, until), pieces.slice(first, until));
			first = until;
			far.name = `${place.name} far`;
			this.stones.set(place.file, { place, far });
			this.object.add(far);
		});
	}

	/** Whoever hovers right over a wide bridge sees its small parts from higher up than somebody beside
	 * it sees them from afar (detail.ts counts from the middle, a wish from the edge). */
	private reach(place: Place, above: number, wide: number): number {
		const ready = within(place, this.quality) + AHEAD;
		const over = toEdge({ x: 0, y: above - LOW, z: 0 }, { at: [0, 0], reach: wide });
		return over < ready ? Math.max(ready, above * 0.6) : ready;
	}

	private stand(sheets: readonly Sheet[], pieces: readonly Piece[]): Object3D {
		const object = new Group();
		object.matrixAutoUpdate = false;
		sheets.forEach((sheet, i) => {
			const mesh = sheetMesh(sheet, this.material);
			mesh.castShadow = true;
			mesh.position.set(...pieces[i]!.from);
			mesh.scale.setScalar(pieces[i]!.grain);
			mesh.updateMatrix();
			object.add(mesh);
		});
		return object;
	}

	/** What is seen from afar, for whoever sends it to the card. */
	distant(): Object3D[] {
		return [...this.stones.values()].map(({ far }) => far);
	}

	async build(tile: TileId): Promise<Sheet[]> {
		const carved = await this.ask.build(this.name, tile);
		this.came.set(carved.sheets, carved);
		return carved.sheets;
	}

	dress(_: string, sheets: Sheet[], tile: TileId): Object3D {
		const carved = this.came.get(sheets)!;
		const object = this.stand(sheets, carved.pieces);
		object.name = `${this.stones.get(tile)!.place.name} near`;
		// The sheets are on their way to the card; only the bodies stay.
		this.dressed.set(object, { ...carved, sheets: [] });
		return object;
	}

	shown(tile: TileId, _: string, object: Object3D): void {
		const { lots, solids } = this.dressed.get(object)!;
		const stone = this.stones.get(tile)!;
		stone.near = object;
		// Seen from the next look on, which is in this very frame.
		object.visible = false;
		this.object.add(object);
		if (!solids) return;
		const { box } = this.tiles.find(({ id }) => id === tile)!;
		const names = lots.map(({ name }) => name);
		this.bodies.set(tile, { box, solids: revived(solids), names });
		this.told();
	}

	gone(tile: TileId, _: string, object: Object3D, seen: boolean): void {
		this.dressed.delete(object);
		if (seen) {
			const stone = this.stones.get(tile)!;
			stone.near = undefined;
			stone.far.visible = true;
			this.bodies.delete(tile);
			this.told();
		}
		object.removeFromParent();
		for (const mesh of object.children) (mesh as Mesh).geometry.dispose();
	}

	/** Once a frame, after the stream: either the small parts of a building are seen or its far shape,
	 * as near as in the whole city. */
	look({ camera, quality }: Pick<Frame, 'camera' | 'quality'>): void {
		this.quality = quality;
		for (const { place, near, far } of this.stones.values()) {
			if (near) near.visible = nearby(camera.position, place, quality);
			far.visible = !near?.visible;
		}
	}

	private names: string[] = [];
	private changes = 0;
	private told(): void {
		this.names = [...this.bodies.values()].flatMap(({ names }) => names);
		this.changes++;
	}

	private standing(): Indoors {
		const other = newTouch();
		const deepest = (x: number, z: number, out: Touch, ask: (it: Solids) => boolean) => {
			out.depth = 0;
			for (const { box, solids } of this.bodies.values()) {
				if (x < box.minX - TOUCH || x > box.maxX + TOUCH) continue;
				if (z < box.minZ - TOUCH || z > box.maxZ + TOUCH) continue;
				if (ask(solids) && other.depth > out.depth) Object.assign(out, other);
			}
			return out.depth > 0;
		};
		const all: Pick<Solids, 'stands' | 'holds'> = {
			stands: (x, z, r, low, high, out) =>
				deepest(x, z, out, (it) => it.stands(x, z, r, low, high, other)),
			holds: (x, y, z, r, out) => deepest(x, z, out, (it) => it.holds(x, y, z, r, other))
		};
		const told = () => this.names;
		const changed = () => this.changes;
		return {
			...{ floor: () => null, free: () => null, solids: () => all, changed },
			get moulded() {
				return told();
			}
		};
	}

	dispose(): void {
		for (const { far } of this.stones.values())
			for (const mesh of far.children) (mesh as Mesh).geometry.dispose();
	}
}

/** The square around a building's circle: never farther from anybody than the circle is. */
const squareOf = ({ at: [x, z], reach }: Place): TileNote['box'] => ({
	...{ minX: x - reach, maxX: x + reach, minZ: z - reach, maxZ: z + reach }
});
