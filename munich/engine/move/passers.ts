// Whoever walks the streets as somebody one cannot run through. People keep to a plan that is a plain
// function of time and step aside for the one in the street (people/plan/courtesy.ts); what is left
// to do is to stop whoever comes from behind or from the side, at the place where they are drawn.
import type { Space } from './space';
import type { Yard } from './yard';

type Spot = { x: number; y: number; z: number; heading: number };
/** What is asked about the people; the table they are drawn from answers (people/table.ts). */
export type Table = {
	readonly list: readonly { kind: string }[];
	readonly blocks: readonly {
		from: number;
		to: number;
		minX: number;
		minZ: number;
		maxX: number;
		maxZ: number;
	}[];
	readonly scene: Uint8Array;
	walks(i: number): boolean;
	rank(i: number): number;
	whereIs(i: number, time: number, out: Spot): Spot;
};

/** Half of somebody across. The box stands on its corner, so whoever meets it slides off to one
 * side and is never pushed along before a pram. */
const HALF = 0.19;
/** Metres round a walker or a car in which somebody can be met before the next step. */
const REACH = 4;
const [TALL, LOW] = [1.75, 0.6];
const CORNER = Math.SQRT1_2;

/** What a part with people brings: their table, and the share of each scene that is out now. */
export type Walkers = { people: Table; out: Float32Array };

export class Passers implements Pick<Yard, 'crowd' | 'parked'> {
	private readonly at: Spot = { x: 0, y: 0, z: 0, heading: 0 };
	private time = 0;

	constructor(private readonly who: Walkers) {}

	/** The second everybody is met at. */
	to(time: number): void {
		this.time = time;
	}

	/** Puts everybody who walks near a place into `space`, as yard.ts does with cars. */
	crowd(space: Space, x: number, z: number): void {
		const { at } = this;
		const { people, out } = this.who;
		for (let b = 0; b < people.blocks.length; b++) {
			const { from, to, minX, maxX, minZ, maxZ } = people.blocks[b]!;
			if (x < minX - REACH || x > maxX + REACH || z < minZ - REACH || z > maxZ + REACH) continue;
			for (let i = from; i < to; i++) {
				if (!people.walks(i) || people.rank(i) >= out[people.scene[i]!]!) continue;
				people.whereIs(i, this.time, at);
				if (Math.abs(at.x - x) > REACH || Math.abs(at.z - z) > REACH) continue;
				const [sin, cos] = [Math.sin(at.heading) * CORNER, Math.cos(at.heading) * CORNER];
				const box = (space.boxes[space.crowded++] ??= {
					...{ x: 0, y: 0, z: 0, fx: 0, fz: 0, half: 0, wide: 0, tall: 0 }
				});
				[box.x, box.y, box.z] = [at.x, at.y, at.z];
				[box.fx, box.fz] = [sin + cos, sin - cos];
				box.half = box.wide = HALF;
				box.tall = people.list[i]!.kind === 'dog' ? LOW : TALL;
				box.drives = false;
			}
		}
	}

	/** Nobody here can be driven away. */
	parked(): number {
		return -1;
	}
}
