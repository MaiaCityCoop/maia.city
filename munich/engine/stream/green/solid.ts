// Trunks and hedges as bodies, around whoever moves and wherever somebody asks (nearby.ts). All
// trunks are known from the start; a hedge comes with its tile, and until then one walks through it.
// Crowns are bodies for whoever flies.
import { awayFrom, type TileId } from '../../../city/tile';
import { type Block, isPost, post } from '../../body';
import { Aloft } from '../../mould/aloft';
import { Solids } from '../../move/solids';
import type { Indoors } from '../../move/space';
import { trunkOf, YARD_TRUNK } from '../../people/plan/sizes';
import { crownOf } from '../../plants/crowns';
import type { TileNote } from '../contract';
import { Nearby } from '../nearby';
import type { Grove } from './grove';
import type { Hedge } from './plots';

/** Metres around the eye in which everything has its body ahead, and how far it goes before they
 * are looked up anew. */
const ROUND = 70;
const STEP = 24;
/** Metres from a tile at which its hedges are fetched, and let go again. */
const NEAR = 160;
const FAR = 320;
/** Milliseconds before a tile that did not come is asked for again. */
const AGAIN = 4000;

/** The hedges of a tile as blocks. */
const blocksOf = (hedges: readonly Hedge[]): Block[] => hedges.map((it) => ({ ...it }));
const near = ({ rings: [ring] }: Hedge, x: number, z: number, r: number): boolean => {
	const [xs, zs] = [ring!.map(([a]) => a), ring!.map(([, b]) => b)];
	const [minX, maxX, minZ] = [Math.min(...xs), Math.max(...xs), Math.min(...zs)];
	return awayFrom({ minX, maxX, minZ, maxZ: Math.max(...zs) }, x, z) < r;
};

export class NearGreen implements Indoors {
	private readonly held = new Map<TileId, { note: TileNote; hedges: Hedge[] }>();
	private readonly asked = new Map<TileId, number>();
	private readonly hits = new Uint32Array(4000);
	private readonly bodies = new Nearby((x, z, r) => this.around(x, z, r), ROUND, STEP);
	private crowns: Aloft | null = null;
	private at?: { x: number; z: number };

	constructor(
		private readonly grove: Grove,
		private readonly tiles: readonly TileNote[],
		private readonly ask: (tile: TileId) => Promise<Hedge[]>
	) {}

	floor = (): null => null;
	free = (): null => null;
	solids = (): Nearby => this.bodies;
	/** Made when somebody first asks: nobody on foot does. */
	aloft = (): Aloft | null => (this.crowns ??= this.at ? this.above(this.at) : null);

	/** Other trees stand here now. */
	again(): void {
		this.bodies.again();
	}

	update(x: number, z: number, now = performance.now()): void {
		for (const { note } of this.held.values())
			if (awayFrom(note.box, x, z) > FAR) this.held.delete(note.id);
		for (const note of this.tiles) {
			if (awayFrom(note.box, x, z) > NEAR || this.held.has(note.id)) continue;
			if ((this.asked.get(note.id) ?? 0) > now) continue;
			this.asked.set(note.id, Infinity);
			this.ask(note.id).then(
				(hedges) => {
					this.asked.delete(note.id);
					this.held.set(note.id, { note, hedges });
					this.again();
				},
				() => this.asked.set(note.id, now + AGAIN)
			);
		}
		if (!this.bodies.follow(x, z)) return;
		this.at = { x, z };
		this.crowns = null;
	}

	private around(x: number, z: number, r: number): Solids {
		const hedges = [...this.held.values()].flatMap(({ hedges }) => hedges);
		return new Solids(blocksOf(hedges.filter((it) => near(it, x, z, r))), this.trunks(x, z, r));
	}

	private *trees(x: number, z: number, r: number) {
		const found = this.grove.around(x, z, r, this.hits);
		for (let k = 0; k < found; k++) {
			const [i, tree] = [this.hits[k]!, this.grove.tree(this.hits[k]!)];
			if (Math.hypot(tree.x - x, tree.z - z) < r) yield { i, tree };
		}
	}

	private trunks(x: number, z: number, round: number) {
		const { grove } = this;
		const all = [...this.trees(x, z, round)].flatMap(({ i, tree: { x, y, z, tall } }) => {
			// A shrub has no trunk.
			if (grove.species(i) === 'bush') return [];
			const [r, up] = grove.behind(i)
				? [YARD_TRUNK, 2.2]
				: [trunkOf(tall), Math.max(tall * 0.22, 1.5)];
			return post('trunk', x, y + SUNK, z, r, up);
		});
		return all.filter(isPost);
	}

	private above({ x, z }: { x: number; z: number }): Aloft {
		return new Aloft(
			[...this.trees(x, z, ROUND)].map(({ i, tree }) => crownOf(this.grove.species(i), tree))
		);
	}
}
/** A trunk stands a hand deep in the ground (plants/index.ts). */
const SUNK = 0.12;
