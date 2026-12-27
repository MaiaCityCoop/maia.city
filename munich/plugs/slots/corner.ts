// The corner of a street on which weather, seasons and hours are shown: always the same handful of
// things, so that nothing changes from one to the next but what is being looked at.
import { Group } from 'three';
import type { Frame } from '../../engine/part';
import { sunAt } from '../../engine/sun';
import { share } from '../../engine/surface';
import { thing } from '../../engine/people/catalog';
import { lookOf } from '../../engine/people/wardrobe';
import type { Season } from '../../film/types';
import type { Shown, Under } from '../families';
import { alone } from './alone';
import { people } from './folk';
import { grove } from './grove';
import { home, plotOf } from './house';
import { paved, type Slab } from './patch';
import { far, guest } from './people';
import { put } from './street';

/** The pavement lies this much over the zero of the stage, the street a kerb below it. */
const UP = 0.12;
const ROAD = 0.02;
const SLABS: readonly Slab[] = [
	[-3.2, -14, 3.2, 9, ROAD, 'road'],
	[-3.36, -14, -3.2, 9, UP, 'kerb'],
	[3.2, -14, 3.36, 9, UP, 'kerb'],
	[-8.5, -14, -3.36, 9, UP, 'pavement'],
	[3.36, -14, 9, 9, UP, 'pavement']
];
const STANDING = { kind: 'adult', doing: 'talk', arms: 'none', seat: 0, rain: 0 };

/** A house on the left, a lamp, a bench and a lime on the right, and two who talk. */
export function corner(under: Under, seed: number): Shown {
	const plot = { ...plotOf('rich', seed), front: 16, deep: 12, storeys: 3, row: true };
	const house = home(plot, seed);
	const side = new Group();
	side.add(house);
	side.rotation.y = Math.PI / 2;
	side.position.set(-8.5 - plot.deep / 2, UP, -5);
	const furniture = put([
		thing('candelabra', 3.9, 1.5, { y: UP, heading: Math.PI / 2, extra: 0.1 }),
		thing('bench', 6.6, -0.6, { y: UP, heading: Math.PI / 2 }),
		thing('bin', 6.7, 1.1, { y: UP, heading: Math.PI / 2 })
	]);
	const green = grove(
		[
			{ kind: 'lime', x: 6.2, z: -4.6, tall: 11, wide: 7 },
			{ kind: 'maple', x: 6.4, z: -11.6, tall: 12.5, wide: 8 }
		],
		seed,
		undefined,
		UP
	);
	const talking = [0, 1].map((i) =>
		guest(STANDING, far(seed) + i, 4.5 + i * 0.8, 0.4 + i * 0.35, i ? -1.2 : 2, UP)
	);
	const crowd = people(talking, (season: Season) => talking.map((p) => lookOf(p, season)));
	const ground = paved(SLABS);
	const parts = [house, furniture, green, crowd];
	return alone(
		[ground, side, furniture, green, crowd],
		{
			under,
			update(frame: Frame, renderer) {
				const { air, day } = under;
				const mine = { ...frame, air, sun: sunAt(day, air.hour) };
				// Whoever shows it may not know its air yet; wet stones and snow are right even so.
				share(mine);
				for (const part of parts) part.update?.(mine, renderer);
			},
			dispose() {
				for (const part of parts) part.dispose?.();
				ground.geometry.dispose();
			}
		},
		under
	);
}
