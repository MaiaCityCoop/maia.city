// Builds the pieces of a place (engine/parcel.ts) and lets them go, each as a site (sites.ts).
import type { Object3D } from 'three';
import type { Meadow } from '../meadow';
import type { Kit, Listed } from '../parts';
import type { Parcel } from '../parcel';
import type { Kind, TileNote } from './contract';
import { Site, type Stage } from './sites';

/** What it finds in the city besides: the meadow, for whoever brings ground of its own. */
export type Around = Stage & { meadow?(): Meadow | undefined };

/** The stage as the parcel sees it: only the one that `gives` takes something of the city's place. */
const stageOf = (stage: Around, { gives, only, there }: Parcel): Stage => ({
	...stage,
	replace: (_, is) => {
		there?.(is);
		if (gives) stage.replace(gives, is, only);
	},
	bodies: () => (gives && only !== 'houses' ? stage.bodies(gives) : undefined)
});

/** The one kind of thing a parcel is. */
const PLACE = 'place';

export class ParcelSite extends Site {
	override readonly kinds: readonly Kind[];
	override readonly tiles: readonly TileNote[];

	constructor(
		private readonly parcel: Parcel,
		private readonly all: Kit,
		private readonly city: Around
	) {
		const { name, layer, build, box, spots, reach, first, weight } = parcel;
		const at = [(box.minX + box.maxX) / 2, (box.minZ + box.maxZ) / 2] as const;
		super({ name, layer, build, at } as unknown as Listed, all, stageOf(city, parcel));
		this.kinds = [{ name: PLACE, reach, first }];
		this.tiles = [{ id: name, box, spots, bytes: { [PLACE]: weight } }];
	}

	override async build(id: string, kind: string, still: () => boolean): Promise<Object3D> {
		const { city } = this;
		const frame = city.frame();
		const season = frame?.air.season ?? 'summer';
		const now = { season, eye: frame?.camera.position, meadow: city.meadow?.() } as const;
		await this.parcel.fetch?.(this.all, now);
		return super.build(id, kind, still);
	}
}
