// The hedges and flower beds as a part that streams (contract.ts). The trees are none of it: all of
// them stand for good (cards.ts). `hedges` and `beds` are the solid bodies of a tile, and twigs and
// flowers stand on those around the eye.
import { Group, type Mesh, type MeshStandardMaterial, type Object3D } from 'three';
import type { TileId } from '../../../city/tile';
import { bodyMaterial, REACH, tuftMaterial } from '../../plants/bedding';
import { GREEN } from '../budget';
import type { Around, Kind, Part, Sheet, TileNote } from '../contract';
import { weightOf } from '../contract';
import type { Asked } from '../../parcel';
import { type Gardener, type GreenKind, TUFT, TUFTS } from './gardener';
import { bodyMesh, tuftMesh } from './look';

/** Metres from the eye at which a hedge is a dot wide on a phone, and a large bed ten. */
const SEEN: Record<GreenKind, number> = { hedges: 1100, beds: 1600 };
export const GREEN_KINDS: readonly Kind[] = (Object.keys(SEEN) as GreenKind[]).map((name) => ({
	name,
	reach: () => SEEN[name]
}));
/** Metres the eye moves before other tufts are fetched (gardener.ts, AROUND, reaches so much
 * farther than they are seen). */
const STEP = 12;

export class GreenPart implements Part {
	readonly name = 'green';
	readonly kinds = GREEN_KINDS;
	readonly most = GREEN;
	readonly object = new Group();
	readonly around: Around;
	private readonly body: MeshStandardMaterial = bodyMaterial();
	private readonly tuft: MeshStandardMaterial = tuftMaterial();

	constructor(
		readonly tiles: readonly TileNote[],
		private readonly ask: Pick<Asked<Gardener>, 'build' | 'around'>
	) {
		this.object.name = 'beds';
		this.around = {
			...{ above: REACH, step: STEP, most: TUFTS * TUFT * 4 },
			build: (x, z) => ask.around(x, z),
			dress: (sheets) => {
				const object = new Group();
				object.userData.bytes = sheets.reduce((n, sheet) => n + weightOf(sheet), 0);
				for (const sheet of sheets) object.add(tuftMesh(sheet, this.tuft));
				return object;
			},
			weight: (object) => object.userData.bytes as number,
			shown: (object) => void this.object.add(object),
			gone: (object) => leave(object),
			refused: () => {}
		};
	}

	build(tile: TileId, kind: string): Promise<Sheet[]> {
		return this.ask.build(tile, kind as GreenKind);
	}

	dress(kind: string, sheets: Sheet[]): Object3D {
		const object = new Group();
		object.name = kind;
		for (const sheet of sheets) {
			const mesh = bodyMesh(sheet, this.body);
			// A bed is too low to throw a shadow a map could hold.
			mesh.castShadow = kind === 'hedges';
			object.add(mesh);
		}
		return object;
	}

	shown(_: TileId, __: string, object: Object3D): void {
		this.object.add(object);
	}

	gone(_: TileId, __: string, object: Object3D): void {
		leave(object);
	}

	dispose(): void {
		this.body.dispose();
		this.tuft.dispose();
	}
}

function leave(object: Object3D): void {
	object.removeFromParent();
	for (const child of object.children) (child as Mesh).geometry.dispose();
}
