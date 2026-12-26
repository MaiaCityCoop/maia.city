// Episode 1: Maia lays the map. Only the ground, the plain bodies and the first trees exist.
import type { Episode } from '../types';

export const theMap: Episode = {
	id: 'the-map',
	title: 'A city from numbers',
	hook: 'Can a list of coordinates become a place you recognise?',
	cliffhanger: 'Two towers are missing their domes, and the map does not say so.',
	shots: [
		{
			id: 'first-ground',
			place: 'Altstadt from the south',
			lasts: 14,
			layers: ['map'],
			world: { hour: 9, season: 'summer', weather: 'clear' },
			keys: [
				{ eye: [-250, 1500, 1250], look: [0, 0, -40] },
				{ eye: [100, 760, 700], look: [0, 0, -60] }
			],
			cues: [
				{
					id: 'e1-1',
					at: 1,
					lasts: 5,
					text: 'I am Maia. This is Munich before I give it a single wall.'
				},
				{
					id: 'e1-2',
					at: 7,
					lasts: 6,
					text: 'Every street here is a real line from the open map. My first try took minutes and never finished.'
				}
			]
		},
		{
			id: 'walls-rise',
			place: 'The Altstadtring',
			lasts: 16,
			layers: ['map', 'blocks', 'trees'],
			world: { hour: 8, season: 'summer', weather: 'clear', toHour: 10 },
			keys: [
				{ eye: [900, 520, 900], look: [0, 10, -60] },
				{ eye: [200, 380, 980], look: [-60, 10, -80] },
				{ eye: [-620, 300, 640], look: [-60, 20, -120] }
			],
			cues: [
				{
					id: 'e1-3',
					at: 1,
					lasts: 6,
					text: '22,364 buildings. For 9,157 of them nobody wrote down a height, so I asked their neighbours.'
				},
				{
					id: 'e1-4',
					at: 9,
					lasts: 6,
					text: 'One tower claimed fifteen floors in sixteen metres. I trust the floors.'
				}
			]
		},
		{
			id: 'marienplatz-low',
			place: 'Marienplatz',
			lasts: 12,
			layers: ['map', 'blocks', 'trees'],
			world: { hour: 18, season: 'summer', weather: 'clear', toHour: 19.5 },
			keys: [
				{ eye: [260, 130, 190], look: [-60, 25, -60] },
				{ eye: [70, 60, 110], look: [-70, 30, -50] }
			],
			cues: [
				{
					id: 'e1-5',
					at: 1,
					lasts: 5,
					text: 'The evening sun stands exactly where it would in July. The shadows are honest.'
				},
				{ id: 'e1-6', at: 7, lasts: 5, text: 'The faces are not. Not yet.' }
			]
		}
	]
};
