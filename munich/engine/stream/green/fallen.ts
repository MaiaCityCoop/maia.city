// The leaves and the blossom on the ground of a city that keeps its trees as a few bytes each. The
// whole city works out what lies under every tree when the season turns; here it is done for the
// trees around the eye, again whenever it has moved a few steps.
import type { HeightAt } from '../../../city/height';
import type { Season } from '../../../film/types';
import type { Frame } from '../../part';
import { dropped, Fallen, LITTER_REACH, litterOf, ROOM, WORDS } from '../../plants/litter';
import { SPECIES } from '../../plants/species';
import type { Grove } from './grove';

/** Metres the eye moves before it is looked at anew; so much farther than it is seen it reaches. */
const STEP = 6;

export class Underfoot {
	private readonly fallen = new Fallen();
	readonly group = this.fallen.group;
	private readonly hits = new Uint32Array(4000);
	private worn: Season = 'summer';
	private any = false;
	private at?: { x: number; z: number };

	constructor(
		private readonly grove: Grove,
		private readonly height: HeightAt
	) {}

	season(season: Season): void {
		this.worn = season;
		this.any = SPECIES.some((kind) => dropped(kind, season) > 0);
		this.again();
	}

	/** Other trees stand here now. */
	again(): void {
		this.at = undefined;
	}

	update({ camera, above }: Pick<Frame, 'camera' | 'above'>): void {
		const { x, z } = camera.position;
		const on = this.any && above < LITTER_REACH;
		if (!on) {
			this.at = undefined;
			for (const mesh of this.group.children) mesh.visible = false;
			return;
		}
		if (this.at && Math.hypot(this.at.x - x, this.at.z - z) < STEP) return;
		this.at = { x, z };
		this.fallen.send(this.lay(x, z));
	}

	/** Writes the nearest trees that have dropped something, and says how many. */
	private lay(x: number, z: number): number {
		const { grove, worn: season } = this;
		const reach = LITTER_REACH + STEP;
		const near: { i: number; far: number; much: number }[] = [];
		const found = grove.around(x, z, reach, this.hits);
		for (let k = 0; k < found; k++) {
			const i = this.hits[k]!;
			const much = dropped(grove.species(i), season);
			if (!much) continue;
			const tree = grove.tree(i);
			const far = Math.hypot(tree.x - x, tree.z - z);
			if (far < reach) near.push({ i, far, much });
		}
		if (near.length > ROOM) near.sort((a, b) => a.far - b.far).splice(ROOM);
		near.forEach(({ i, much }, k) => {
			const own = { species: grove.species(i), season, much };
			this.fallen.list.set(litterOf(grove.tree(i), own, this.height), k * WORDS);
		});
		return near.length;
	}

	dispose(): void {
		this.fallen.dispose();
	}
}
