// Scenes of streets, squares, churches and stations.
import type { Tower } from '../clock';
import { TOWERS } from '../clock';
import type { Score } from '../render';
import type { Under } from '../rows';
import type { Source } from '../sources';
import { between, passing, score, still, together, walker } from './play';

const REAL = 1 / 3600;
const setts = (): Under => 'setts';
const slabs = (): Under => 'stone';

/** People at the far side of a square, who go home one by one. */
const late = (time: number): Source[] => {
	const people = 7 * (1 - between(14, 34, time));
	return people < 0.5
		? []
		: [{ kind: 'murmur', id: 2, x: 24, y: 1.5, z: -38, a: people, b: 0.35, louder: -2 }];
};
/** Water that still falls from the eaves when the rain is long over. */
const eaves: Source[] = [
	{ kind: 'drip', id: 11, x: -3.4, y: 0.1, z: -2.6, a: 1.15, b: 1 },
	{ kind: 'drip', id: 12, x: 4.6, y: 0.1, z: -4.4, a: 1.9, b: 0 },
	{ kind: 'drip', id: 13, x: 7.5, y: 0.8, z: 2.2, a: 2.7, b: 2 },
	{ kind: 'drip', id: 14, x: -8, y: 0.1, z: -7, a: 0.85, b: 1, louder: -3 }
];

const square = score({
	about:
		'One minute: a wet square at half past ten, a trolley case, a tram, far bells, then silence',
	lasts: 60,
	room: 'square',
	air: { wet: 1, metal: 0.8, wind: 2 },
	change: (time) => ({
		rain: 0.34 * (1 - between(24, 43, time)),
		hum: 38 - 8 * between(38, 52, time),
		wind: 2.6 - 1.3 * between(30, 50, time)
	}),
	// Only the two farthest towers, so that the last ten seconds stay empty.
	bells: { clock: { hour: 22.5, at: 29, pace: REAL }, towers: [TOWERS[3]!, TOWERS[4]!] },
	cast: together(
		walker(7, {
			...{ from: [-21, -9], to: [30, -1.6], at: 1.5, pace: 1.34, wet: 1, case: true },
			on: (x) => (x > -9 && x < -3.5 ? 'setts' : 'stone')
		}),
		walker(9, {
			from: [30, -26],
			to: [-40, -30],
			at: 8,
			pace: 1.5,
			shoe: 'heel',
			on: slabs,
			wet: 1
		}),
		passing('tram', 3, { at: 31, away: 34, speed: 9.4, way: -1 }),
		late,
		still(...eaves)
	)
});

const near: Tower[] = TOWERS.map((t) => ({ ...t }));

export const IN_TOWN: Record<string, Score> = {
	'square-at-night': square,
	'ten-o-clock': score({
		about: 'Ten in the morning on Marienplatz: the towers strike one after the other',
		lasts: 45,
		room: 'square',
		air: { hum: 46, wind: 2 },
		bells: { clock: { hour: 10, at: 7, pace: REAL }, towers: near },
		cast: together(
			still({ kind: 'murmur', id: 4, x: 9, y: 1.5, z: -14, a: 60, b: 0.5 }),
			still({ kind: 'fountain', id: 1, x: 26, y: 0.8, z: -8, a: 0.6 }),
			still({ kind: 'pigeon', id: 5, x: -6, y: 1, z: -5, a: 4 })
		)
	}),
	tram: score({
		about: 'A tram stands at a stop, shuts its doors, rings, pulls away and is gone',
		lasts: 26,
		air: { hum: 42 },
		cast: (time) => {
			// Off at 6 s with one metre a second squared, up to 40 km/h.
			const gone = Math.max(time - 6, 0);
			const speed = Math.min(gone, 11);
			const run = gone < 11 ? (gone * gone) / 2 : 60.5 + (gone - 11) * 11;
			const x = run < 12 ? 0 : run - 12;
			const doors = Math.min(Math.max((6 - time) / 1.6, 0), 1);
			const pull = gone > 0 && gone < 11 ? 1 : 0;
			return [{ kind: 'tram', id: 6, x, y: 0.5, z: -5, a: speed, b: pull, c: doors, e: run + 100 }];
		}
	}),
	'wet-road': score({
		about: 'Cars on a wet ring road, a bus, a bicycle that rings',
		lasts: 16,
		air: { wet: 1, hum: 46, rain: 0.05 },
		cast: together(
			passing('car', 1, { at: 2.4, away: 8, speed: 13, wet: 1, fuel: 1 }),
			passing('car', 2, { at: 4.1, away: 11.5, speed: 12, wet: 1, way: -1, fuel: 0 }),
			passing('car', 3, { at: 7.2, away: 8, speed: 13.6, wet: 1, fuel: 2 }),
			passing('bus', 4, { at: 10.6, away: 11.5, speed: 10.5, wet: 1, way: -1, fuel: 3 }),
			passing('car', 5, { at: 13.4, away: 8, speed: 12.2, wet: 1, fuel: 1 }),
			passing('bike', 8, { at: 6, away: 2.6, speed: 5.2, wet: 1, way: -1, fuel: 1 })
		)
	}),
	steps: score({
		about: 'Four pairs of shoes: heels on stone, leather on wood, rubber on gravel, boots in snow',
		lasts: 20,
		air: { hum: 30, wind: 1 },
		change: (time) => ({ snow: time > 15 ? 1 : 0, room: 'street' }),
		cast: together(
			walker(21, { from: [-4, -1.6], to: [3.4, -1.6], at: 0, shoe: 'heel', on: slabs }),
			walker(22, { from: [-3.4, -1.6], to: [3, -1.6], at: 5.4, on: () => 'wood' }),
			walker(23, {
				from: [-3.4, -1.6],
				to: [2.8, -1.6],
				at: 10.3,
				shoe: 'rubber',
				on: () => 'gravel'
			}),
			walker(24, {
				from: [-3, -1.6],
				to: [3.4, -1.6],
				at: 15.2,
				pace: 1.2,
				shoe: 'boot',
				on: () => 'snow'
			})
		)
	}),
	underground: score({
		about: 'On a platform: the ground trembles, the train comes in, stands and opens its doors',
		lasts: 30,
		room: 'station',
		air: { open: 0, hum: 30, wind: 0.5 },
		cast: (time) => {
			// It comes to a stand at 20 s, braking from 54 km/h with one metre a second squared.
			const left = 20 - time;
			const speed = left <= 0 ? 0 : Math.min(left, 15);
			const way = left <= 0 ? 0 : left < 15 ? (left * left) / 2 : 112.5 + (left - 15) * 15;
			const x = -Math.max(way - 55, 0);
			const brake = left > 0 && left < 15 ? -1 : 0;
			const doors = between(21.9, 24, time);
			const train = { a: speed, b: brake, c: doors, e: 4000 - way };
			// Through the tunnel's bend one hears little of it, through the ground all the more.
			const hidden = between(60, 190, way);
			return [
				{ kind: 'train', id: 1, x, y: 0.4, z: -3.2, ...train, behind: hidden },
				{ kind: 'murmur', id: 3, x: 12, y: 1.5, z: 3, a: 25, b: 0.4 }
			];
		}
	}),
	cathedral: score({
		about: 'Heels on the stone floor of a great empty church, a door ajar to the rain',
		lasts: 16,
		room: 'cathedral',
		air: { open: 0.2, hum: 42, wind: 2, rain: 0.8, wet: 1 },
		cast: walker(31, { from: [-9, -3], to: [6, -2], at: 0.5, pace: 1.1, shoe: 'heel', on: slabs })
	}),
	passage: score({
		about: 'Out of a quiet yard through a vaulted passage: the same steps in three rooms',
		lasts: 15,
		air: { hum: 38 },
		change: (time) => ({ room: time < 5 ? 'yard' : time < 10 ? 'passage' : 'street' }),
		cast: walker(33, { from: [-9, -1.4], to: [11, -1.4], at: 0, on: setts, pace: 1.35 })
	}),
	thunder: score({
		about: 'A storm: rain in gusts, one stroke near, one far away',
		lasts: 22,
		room: 'square',
		air: { rain: 0.9, wet: 1, wind: 12, leaves: 0.4, hum: 40 },
		cast: (time) => [
			{ kind: 'thunder', id: 4, x: -140, y: 60, z: -160, a: time - 1.5, b: 0.9, louder: 26 },
			{ kind: 'thunder', id: 9, x: 200, y: 60, z: -20, a: time - 12, b: 3.4, louder: 24 }
		]
	}),
	'sparrows-and-swifts': score({
		about: 'A yard on a summer evening: sparrows in the hedge, swifts over the roofs, a dog',
		lasts: 16,
		room: 'yard',
		air: { hum: 40, leaves: 0.6, wind: 3 },
		cast: (time) => [
			{ kind: 'sparrow', id: 3, x: -4, y: 2.2, z: -4, a: 5 },
			{
				kind: 'swift',
				id: 4,
				x: 28 * Math.sin(time * 0.6),
				y: 22,
				z: -20 * Math.cos(time * 0.6),
				a: 5
			},
			{ kind: 'dog', id: 8, x: 120, y: 1, z: -90, a: 2, behind: 0.6 }
		]
	})
};
