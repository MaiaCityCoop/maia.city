// The river along the southern walk, for whoever builds that walk (engine/isar): it lays its paths,
// its stones and its people along three kilometres at once and asks the river's bed everywhere. So
// that much of the river is told to the page when somebody comes near, without any picture of it, and
// forgotten again when he is gone.
import type { Box } from '../../../city/geo';
import type { HeightAt } from '../../../city/height';
import type { Arrays } from '../../../city/pack';
import { awayFrom } from '../../../city/tile';
import { Folded } from '../../folded';
import { away, COURSE } from '../../isar/course';
import { ASIDE, EAST, NORTH } from '../../isar/floor';
import { type Shore, shoreIs } from '../../isar/shore';
import { Cells, type Known } from '../../water/cells';
import { type LayerName, NAMES, type WaterMeta } from '../../water/file';
import { AGAIN } from '../around';
import type { Eye, TileNote } from '../contract';
import type { Asked } from '../../parcel';
import { BY } from './lists';
import type { Along, Opened, Pourer } from './pour';

/** Metres to the middle of the river from which on the walk is built (isar/index.ts), and a little
 * more, so that the river is known by then; and from where it is let go. */
const [COMES, GOES] = [960, 1100];
/** Metres over the ground from which on nothing is seen of the walk (isar/index.ts). */
const HIGH = 700;
/** Metres from the middle of the river up to which somebody asks (isar/floor.ts), and a square's
 * half. */
export const WITHIN = ASIDE + 60;
/** Whether something lies beside the walk. The river crosses the map aslant: a box around all of it
 * holds twice as many tiles as anybody asks about. */
const beside = (box: Box): boolean =>
	box.maxZ > NORTH && box.minX < EAST && COURSE.some(({ x, z }) => awayFrom(box, x, z) < WITHIN);

/** Folded squares as the river everybody knows how to ask. */
export function riverOf(
	{ at, base, layers }: Along,
	meta: WaterMeta,
	rings: Arrays,
	height: HeightAt
): Cells {
	const known = NAMES.map((name) => {
		const own = (layers as Partial<Record<LayerName, Folded>>)[name];
		const [all, by] = [own && Folded.again(own), BY[name]];
		const up = name === 'level' ? base : undefined;
		// Which way it runs, how rough and how stony it is nobody asks who builds on land.
		const of = (i: number) => (all ? all.at(i) * by + (up?.[i >> 10] ?? 0) : 0);
		return [name, { steps: { at: of }, by: 1 }];
	});
	const river = new Cells(meta, rings, height, at, Object.fromEntries(known) as Known);
	at.forEach((t, slot) => {
		river.slots[t] = slot;
	});
	return river;
}

export class Walk {
	private state: 'none' | 'asked' | 'there' = 'none';
	private wanted = false;
	/** Kept when what was asked for last has come, or did not. */
	private asked: Promise<void> = Promise.resolve();
	/** When it is asked for again, if it did not come. */
	private until = 0;
	/** Whoever has built the walk goes on asking the river he was given: no second one for him. */
	private last?: WeakRef<Shore>;
	private readonly near: readonly TileNote[];

	constructor(
		private readonly said: Opened,
		private readonly height: HeightAt,
		private readonly ask: Pick<Asked<Pourer>, 'along'>,
		private readonly map?: (near: (box: Box) => boolean) => Promise<Arrays>
	) {
		this.near = said.tiles.filter(({ box }) => beside(box));
	}

	/** For whoever opens the page beside the river: the city stands when this is kept, and then the walk
	 * can be built. Without a net it is kept too, and the walk comes later. */
	begin(at: { x: number; z: number }): Promise<void> {
		this.update({ ...at, above: 0 });
		return this.asked;
	}

	update({ x, z, above }: Pick<Eye, 'x' | 'z' | 'above'>, now = performance.now()): void {
		this.wanted = above < HIGH && away(x, z) < (this.wanted ? GOES : COMES);
		if (this.wanted && this.state === 'none' && now >= this.until) this.asked = this.come(now);
		if (this.wanted || this.state !== 'there') return;
		this.state = 'none';
		shoreIs(undefined);
	}

	private async come(now: number): Promise<void> {
		this.state = 'asked';
		try {
			const last = this.last?.deref();
			const shore = last?.laid ? last : await this.read();
			this.last = new WeakRef(shore);
			if (this.wanted) shoreIs(shore);
			this.state = this.wanted ? 'there' : 'none';
		} catch {
			// The net is gone for a moment. It is dozens of files: nobody asks for them at every frame.
			this.until = now + AGAIN;
			this.state = 'none';
		}
	}

	private async read(): Promise<Shore> {
		const ids = this.near.map(({ id }) => id);
		const [along, ground] = await Promise.all([this.ask.along(ids, WITHIN), this.map?.(beside)]);
		const { frame, rings, rims } = this.said;
		return { sheet: riverOf(along, frame, rings, this.height), rims, ground };
	}

	dispose(): void {
		this.wanted = false;
		if (this.state === 'there') shoreIs(undefined);
	}
}
