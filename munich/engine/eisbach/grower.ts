// Grows the Eisbach wave beside the page of a small city: its wood and its walls, its people and the
// grain of its water, a second or two of work. It lives in the stream's worker (stream/builders.ts)
// and does a little at a time, so that a house somebody walks up to need not wait for a beech.
import type { Season } from '../../film/types';
import { bodies, bodyOf } from '../play/surf/scene/bodies';
import { type Store, stored } from '../play/surf/look/store';
import { grits } from './place/grit';
import { growing as gorge } from './place/grow';
import { type Leaves, leavesOf } from './place/leaves';
import { type Shape, short } from './place/shape';
import { type Grain, growing as grain } from './water/grown';

/** The gorge as it goes to the page: the leaves of one season, and what stands there in all. */
export type Grove = { leaves: Leaves; wood: Shape; solid: Shape; earth: Shape };

function* grove(lid: readonly number[], season: Season): Generator<void, Grove> {
	const { cards, wood, solid, earth } = yield* gorge(lid);
	const leaves = leavesOf(cards.list, season);
	return { leaves, wood: short(wood), solid: short(solid), earth: short(earth) };
}

export class Grower {
	private readonly works = new Map<string, Generator<void, unknown>>();

	/** Each of these does a piece of its work and answers nothing until all of it is done. */
	grove(lid: readonly number[], season: Season): Grove | null {
		return this.goes(`grove ${season}`, () => grove(lid, season));
	}
	/** Everybody without the finest of their three models. */
	folk(): Store | null {
		return this.goes('folk', function* () {
			return stored(yield* bodies(), 1);
		});
	}
	/** One of them with every finger, for whoever stands before them. */
	close(row: number): Store {
		return stored([bodyOf(row)], 0, row);
	}
	grain(): Grain | null {
		return this.goes('grain', () => grain());
	}
	grit(): Uint8Array | null {
		return this.goes('grit', grits);
	}

	private goes<T>(name: string, begin: () => Generator<void, T>): T | null {
		const work = (this.works.get(name) ?? begin()) as Generator<void, T>;
		const { done, value } = work.next();
		if (done) this.works.delete(name);
		else this.works.set(name, work);
		return done ? (value as T) : null;
	}
}
