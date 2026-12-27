// Small scenes to listen to without the city: what a tool renders and a gate measures. Each is a
// place, some air and a few sources with ways of their own, all of it a function of the second.
import type { Score } from '../render';
import { BY_WATER } from './lake';
import { score, walker } from './play';
import { IN_TOWN } from './town';
import type { Scene } from '../scene';

const wet: Partial<Scene> = { rain: 0.45, wet: 1, wind: 3.5, hum: 38, metal: 0.8 };

export const SCENES: Record<string, Score> = {
	'rain-with-suitcase': score({
		about: 'A wet street at night; somebody pulls a trolley case past, over slabs, setts and slabs',
		lasts: 10,
		air: wet,
		cast: walker(7, {
			from: [-11.6, -2.3],
			to: [14, -2],
			at: -3,
			on: (x) => (x > -0.6 && x < 2.6 ? 'setts' : 'stone'),
			wet: 1,
			case: true
		})
	}),
	rain: score({
		about: 'Steady rain on a paved square',
		lasts: 10,
		room: 'square',
		air: { ...wet, rain: 0.6 }
	}),
	'storm-rain': score({
		about: 'A cloudburst with gusts',
		lasts: 10,
		room: 'square',
		air: { ...wet, rain: 1, wind: 15 }
	}),
	umbrella: score({
		about: 'The same rain from under an umbrella',
		lasts: 10,
		room: 'square',
		air: { ...wet, rain: 0.6, cloth: 1 }
	}),
	...IN_TOWN,
	...BY_WATER
};
