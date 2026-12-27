// Scenes at the water and under trees.
import type { Score } from '../render';
import { score, still, together, walker } from './play';

export const BY_WATER: Record<string, Score> = {
	jetty: score({
		about: 'The end of a wooden jetty: water under the planks, boats that knock, a rower comes by',
		lasts: 24,
		room: 'lake',
		air: { hum: 34, wind: 3, leaves: 0.35 },
		cast: together(
			still(
				{ kind: 'lap', id: 1, x: -1.2, y: -0.4, z: -1, a: 0.55, b: 0 },
				{ kind: 'lap', id: 2, x: 2.2, y: -0.4, z: -1.6, a: 0.45, b: 2 },
				{ kind: 'wood', id: 4, x: 3, y: -0.1, z: -1.8, a: 0.6 },
				{ kind: 'wood', id: 9, x: -4.5, y: -0.1, z: -2.6, a: 0.5 },
				{ kind: 'duck', id: 8, x: -22, y: 0, z: -30, a: 3 },
				{ kind: 'goose', id: 8, x: 60, y: 0, z: -90, a: 5 }
			),
			(time) => [
				{ kind: 'oar', id: 5, x: -16 + 1.1 * time, y: 0, z: -7, a: 1 / 2.7, b: time / 2.7 }
			],
			walker(41, {
				from: [0.5, 9],
				to: [0.4, 0.8],
				at: 2,
				pace: 1.2,
				shoe: 'rubber',
				on: () => 'wood'
			})
		)
	}),
	'beer-garden': score({
		about: 'Under the chestnuts: three hundred people, mugs, plates, sparrows at the tables',
		lasts: 18,
		room: 'field',
		air: { hum: 36, wind: 2.4, leaves: 0.9 },
		cast: together(
			still(
				{ kind: 'murmur', id: 1, x: -5, y: 1.2, z: -4, a: 14, b: 0.75 },
				{ kind: 'murmur', id: 2, x: 7, y: 1.2, z: -9, a: 60, b: 0.7 },
				{ kind: 'murmur', id: 3, x: 0, y: 1.2, z: -24, a: 240, b: 0.7 },
				{ kind: 'table', id: 1, x: -3, y: 0.8, z: -3, a: 3 },
				{ kind: 'table', id: 2, x: 5, y: 0.8, z: -6, a: 8 },
				{ kind: 'table', id: 3, x: 1, y: 0.8, z: -17, a: 14 },
				{ kind: 'sparrow', id: 6, x: 2.5, y: 0.4, z: -2, a: 4 }
			),
			walker(42, { from: [-9, 1.5], to: [9, 1], at: 3, shoe: 'rubber', on: () => 'gravel' })
		)
	}),
	wave: score({
		about: 'The standing wave of the Eisbach from the bridge, five metres away',
		lasts: 10,
		air: { hum: 48, leaves: 0.5, wind: 3 },
		cast: still({ kind: 'fall', id: 1, x: 0.5, y: -3, z: -4, a: 1 })
	}),
	leaves: score({
		about: 'Wind in full crowns, a gust that walks from left to right',
		lasts: 16,
		room: 'field',
		air: { hum: 32, wind: 5.5, leaves: 1 }
	}),
	autumn: score({
		about: 'Dry leaves that the wind pushes over the stones',
		lasts: 14,
		air: { hum: 34, wind: 6.5, leaves: 0.3, dry: 1 }
	}),
	snow: score({
		about: 'Boots in fresh snow at night, a bell far off, and nothing else',
		lasts: 16,
		room: 'field',
		air: { hum: 26, wind: 0.8, snow: 1 },
		bells: { clock: { hour: 23.25, at: 5, pace: 1 / 3600 } },
		cast: walker(43, {
			from: [-6, -2],
			to: [8, -5],
			at: 0.4,
			pace: 1.1,
			shoe: 'boot',
			on: () => 'snow'
		})
	})
};
