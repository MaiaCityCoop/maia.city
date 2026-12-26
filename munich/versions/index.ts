// Every kept version of every part. A shot names the ones it wants and mixes them freely with each
// other and with the newest city; nothing is checked out or built for that.
import type { Layer } from '../film/types';
import type { Kept, Lamp, Picture, Shown } from './version';

type Of<T> = Record<string, Kept<T>>;

export const KEPT: { light: Of<Lamp>; picture: Of<Picture> } & Partial<Record<Layer, Of<Shown>>> = {
	map: {
		first: {
			at: '19:52',
			says: 'The first ground: every street, square and river as a flat puzzle.',
			broke: 'Lies double on 49,209 square metres.',
			data: ['ground-b3b0c9ff'],
			load: () => import('./map/first/make')
		},
		whole: {
			at: '19:59',
			says: 'The same puzzle with every square metre covered exactly once.',
			data: ['ground-3309fe29'],
			load: () => import('./map/whole/make')
		}
	},
	blocks: {
		torn: {
			at: '19:52',
			says: 'The first houses, in the raw colours of the map.',
			broke: 'Three roofs in four of the old town have a flat scar.',
			data: ['buildings-182ed88d'],
			load: () => import('./blocks/torn/make')
		},
		plain: {
			at: '19:59',
			says: 'Closed roofs, plaster and tile colours.',
			broke: '107 roofs of the old town are still badly wrong.',
			data: ['buildings-65703b55'],
			load: () => import('./blocks/plain/make')
		}
	},
	trees: {
		heavy: {
			at: '19:52',
			says: 'The first trees: balls on sticks, all of them in full.',
			broke: '39,459 trees cost most of 9.5 million triangles.',
			data: ['props-c0c61668'],
			load: () => import('./trees/heavy/make')
		},
		balls: {
			at: '20:09',
			says: 'The same balls, far ones much cheaper.',
			data: ['props-c0c61668'],
			load: () => import('./trees/balls/make')
		}
	},
	light: {
		washed: {
			at: '19:52',
			says: 'The first sun and sky.',
			broke: 'The sky is washed out and flat roofs shade themselves in stripes.',
			data: [],
			load: () => import('./light/washed/make')
		},
		simple: {
			at: '20:09',
			says: 'The same sun with a stronger sky, haze and wet weather.',
			data: [],
			load: () => import('./light/simple/make')
		}
	},
	picture: {
		direct: {
			at: '19:52',
			says: 'Straight to the screen, with nothing done to the picture.',
			data: [],
			load: () => import('./picture/direct/make')
		}
	}
};

/** The names of all map data the kept versions use. */
export const DATA = [
	...new Set(Object.values(KEPT).flatMap((of) => Object.values(of).flatMap((k) => k.data)))
];
