// The dogs people walk. They stand on the same bones as people, with their front legs for arms.
import { lookOf } from '../../engine/people/wardrobe';
import type { Family } from '../families';
import { ask, read } from './alone';
import { people } from './folk';
import { far, guest } from './people';

export type Dog = {
	doing: string;
	/** Shoulder height as a share of 55 cm, and breadth; the seed varies both by a tenth. */
	size: number;
	girth: number;
	/** 'own' lets the seed choose one of six coats. */
	coat: string;
	collar: string;
};

const row = (more: Partial<Dog>): Dog => ({
	...{ doing: 'dogStand', size: 0.85, girth: 1, coat: '#8a6a45', collar: '#7a2320' },
	...more
});

export const dogs: Family<Dog> = {
	name: 'people.dog',
	version: 1,
	about: {
		family: 'animals',
		grown: 'all',
		from: 'a walk and a stand on the common skeleton (engine/people/motion/dog.ts), size, breadth and coat by the seed',
		lacks: 'one body for all breeds, no fur beyond a rough shader; no cats and no squirrels yet'
	},
	says: 'In: size, breadth, colours. Out: one row in the crowd’s table, drawn like everybody else.',
	own: {
		small: row({ size: 0.52, girth: 0.9, coat: '#d8d0c2' }),
		middle: row({}),
		large: row({ size: 1.08, girth: 1.1, coat: '#2a211b' })
	},
	limits: {
		doing: { words: ['dogStand', 'dogWalk'] },
		...{ size: [0.35, 1.4], girth: [0.6, 1.5] },
		...{ coat: 'colour', collar: 'colour' }
	},
	most: { calls: 2, triangles: 8_000, mb: 2 },
	cost: (dog, key) => ask(dogs.show!(dog, 1, key)),
	show(dog, seed) {
		const person = guest(
			{ kind: 'dog', doing: dog.doing, arms: 'none', seat: 0, rain: 0 },
			far(seed),
			0,
			0,
			// From the side one sees that it is a dog.
			Math.PI + 1
		);
		const own = lookOf(person, 'summer');
		// The seed's own size runs from 0.5 to 1.1: here it is a tenth around the row's.
		const near = (v: number) => 0.9 + ((v - 0.5) / 0.6) * 0.2;
		const coat = read(dog.coat);
		return people([person], () => [
			{
				...own,
				scale: dog.size * near(own.scale),
				girth: dog.girth,
				colours: [...Array(7).fill(coat), read(dog.collar)]
			}
		]);
	}
};
