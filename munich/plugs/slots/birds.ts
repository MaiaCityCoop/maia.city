// The birds of the lakes. A kind is a plain object of measures and feathers in engine/lake/life;
// the row holds those measures that tell one bird from the next, and what it is doing.
import type { WebGLRenderer } from 'three';
import { Aviary } from '../../engine/lake/life/birds/aviary';
import type { Kind } from '../../engine/lake/life/birds/kinds';
import { KINDS } from '../../engine/lake/life/birds/list';
import { Plumage } from '../../engine/lake/life/birds/painter';
import { POSES } from '../../engine/lake/life/birds/show';
import { newPose } from '../../engine/lake/life/birds/skeleton';
import type { Frame } from '../../engine/part';
import { chance } from '../../engine/plants/species';
import type { Family } from '../families';
import { alone, ask, read, room, written } from './alone';

export type Bird = {
	doing: string;
	size: number;
	/** Metres from the shoulder to the skull, and how high the trunk stands. */
	neck: number;
	stand: number;
	bill: string;
	leg: string;
	/** Under the feathers, seen between them. */
	base: string;
	/** Seconds into what it is doing. */
	at: number;
};

const rowOf = ({ shape, coat, gait }: Kind): Bird => ({
	...{ doing: 'stand', size: 1, neck: shape.neck.long, stand: gait.stand, at: 1.2 },
	...{ bill: written(coat.bill.colour), leg: written(coat.leg), base: written(coat.base) }
});

const kindOf = ({ shape, coat, gait, name }: Kind, b: Bird): Kind => ({
	name,
	shape: { ...shape, neck: { ...shape.neck, long: b.neck } },
	coat: {
		...coat,
		bill: { ...coat.bill, colour: read(b.bill) },
		...{ leg: read(b.leg), base: read(b.base) }
	},
	gait: { ...gait, stand: b.stand }
});

/** Half its length from tail to bill, and its height: small birds are long, large ones are tall. */
function spanOf({ shape, gait }: Kind): { half: number; high: number } {
	const { trunk, tail, neck, head } = shape;
	const front = trunk.at(-1)![0] + neck.long + head.at(-1)![0] * 2;
	const crown = Math.max(...head.map((cut) => cut[2])) * 2;
	return {
		half: Math.max(front, tail.long - tail.at[0]),
		high: gait.stand + neck.long * 1.1 + crown
	};
}

export const birds: Family<Bird> = {
	name: 'lake.bird',
	version: 1,
	about: {
		family: 'animals',
		grown: 'all',
		from: 'cuts through the body, neck, bill, wings and legs in metres, feathers laid row by row from tail to bill, gait and acts (engine/lake/life/birds/)',
		lacks:
			'the row reaches neck, height, bill, legs and the ground colour; the cuts and the patches of feathers are data too, but too many for a menu'
	},
	says: 'In: metres, colours, and what the bird is doing. Out: a row of bones and a run of the table that draws all birds in one call. Feathers are painted once on the graphics card.',
	own: Object.fromEntries(KINDS.map((kind) => [kind.name, rowOf(kind)])),
	limits: {
		doing: { words: Object.keys(POSES) },
		...{ size: [0.3, 2], neck: [0.005, 0.9], stand: [0.01, 0.9], at: [0, 6] },
		...{ bill: 'colour', leg: 'colour', base: 'colour' }
	},
	most: { calls: 2, triangles: 40_000, mb: 8 },
	cost: (row, key) => ask(birds.show!(row, 1, key)),
	show(row, seed, key) {
		const kind = kindOf(KINDS.find((k) => k.name === key) ?? KINDS[0]!, row);
		const plumage: { value: unknown; made?: Plumage } = { value: null };
		const aviary = new Aviary([kind], plumage);
		const pose = newPose();
		// No two are of one size, and none looks straight at the camera.
		const size = row.size * (0.94 + 0.12 * chance(seed, 1));
		const heading = Math.PI + 0.7 + (chance(seed, 2) - 0.5) * 0.8;
		const second = row.at + chance(seed, 3) * 1.5;
		const { half, high } = spanOf(kind);
		for (const mesh of [aviary.drawn, aviary.shadows]) room(mesh, [half * size], high * size);
		return alone(
			[aviary.object],
			{
				update({ time }: Frame, renderer?: WebGLRenderer) {
					if (renderer && !plumage.made) {
						plumage.made = new Plumage(renderer, [kind]);
						plumage.value = plumage.made.texture;
					}
					aviary.begin();
					POSES[row.doing]!(pose, kind, second + time);
					aviary.put(0, pose, { x: 0, y: 0, z: 0, heading, size }, 0, true);
					aviary.end();
				},
				dispose() {
					aviary.dispose();
					plumage.made?.dispose();
				}
			},
			{ row, size, heading, second }
		);
	}
};
