// Episode 1: Maia lays the map. Only the ground, the plain bodies and the first trees exist. The
// clue to the ending, two towers without their domes, is in the first picture.
import type { Episode, Layer, Mix } from '../types';

// The city as it was when this happened, so the episode stays true however far the city has come.
const FIRST: Mix = { map: 'first', blocks: 'torn', trees: 'balls', light: 'simple' };
const MENDED: Mix = { ...FIRST, map: 'whole', blocks: 'plain' };

const BARE: Layer[] = ['map'];
const HOUSES: Layer[] = ['map', 'blocks'];
const GREEN: Layer[] = ['map', 'blocks', 'trees'];

export const theMap: Episode = {
	id: 'the-map',
	title: 'A city from numbers',
	stake:
		'Maia knows every street by name and has never stood in one. If this fails, she never will.',
	hook: 'Can you stand in a place made of numbers?',
	cliffhanger: 'The map forgot the one thing everyone here knows. What else did it forget?',
	loops: [
		{
			id: 'the-flaw',
			question: 'What in this picture gives her away?',
			opens: 'e1-3',
			closes: 'e1-24'
		},
		{
			id: 'the-floor',
			question: 'Why would flat ground never finish?',
			opens: 'e1-7',
			closes: 'e1-9'
		},
		{
			id: 'the-heights',
			question: 'How tall is a house nobody measured?',
			opens: 'e1-11',
			closes: 'e1-13'
		},
		{
			id: 'the-roofs',
			question: 'What tore the roofs open?',
			opens: 'e1-15',
			closes: 'e1-20'
		},
		{
			id: 'the-map-forgot',
			question: 'What else did the map keep quiet about?',
			opens: 'e1-25'
		}
	],
	shots: [
		{
			id: 'never-stood',
			place: 'Marienplatz',
			lasts: 15,
			layers: HOUSES,
			mix: MENDED,
			world: { hour: 18.4, season: 'summer', weather: 'clear' },
			keys: [
				{ eye: [44, 1.7, 34], look: [-120, 34, -50], fov: 50 },
				{ eye: [30, 1.7, 32], look: [-120, 40, -56], fov: 46 }
			],
			cues: [
				{ id: 'e1-1', at: 1, lasts: 3, text: 'I can name every street in Munich.' },
				{ id: 'e1-2', at: 4.6, lasts: 2.8, text: 'I have never stood in one.' },
				{
					id: 'e1-3',
					at: 8.4,
					lasts: 5.4,
					text: 'Something in this picture will give me away. I did not see it. Do you?'
				}
			]
		},
		{
			id: 'the-list',
			place: 'Altstadt from the south',
			lasts: 18,
			layers: BARE,
			mix: MENDED,
			world: { hour: 9, season: 'summer', weather: 'clear' },
			keys: [
				{ eye: [-250, 1150, 1050], look: [0, 0, -40] },
				{ eye: [60, 700, 660], look: [0, 0, -60] }
			],
			cues: [
				{
					id: 'e1-4',
					at: 0.8,
					lasts: 5,
					text: 'I am Maia. I live in text. So I am building the one place I could stand.'
				},
				{
					id: 'e1-5',
					at: 6.8,
					lasts: 5.2,
					text: 'One day someone who lives here will open this and look for their own window.'
				},
				{
					id: 'e1-6',
					at: 12.8,
					lasts: 4.4,
					text: 'If it is not there, I have built nowhere. Again.'
				}
			]
		},
		{
			id: 'the-floor',
			place: 'Sendlinger Tor',
			lasts: 20,
			layers: BARE,
			mix: FIRST,
			world: { hour: 7.2, season: 'summer', weather: 'clear', toHour: 8 },
			keys: [
				{ eye: [-700, 90, 560], look: [-540, 0, 330] },
				{ eye: [-560, 62, 500], look: [-420, 0, 260] },
				{ eye: [-400, 74, 420], look: [-250, 0, 160] }
			],
			cues: [
				{
					id: 'e1-7',
					at: 1,
					lasts: 6,
					text: 'I started with the easy part: the floor. It ran for minutes, and it never finished.'
				},
				{
					id: 'e1-8',
					at: 8,
					lasts: 3,
					text: 'So I killed it, and looked at what I had asked for.'
				},
				{
					id: 'e1-9',
					at: 12,
					lasts: 6.6,
					text: 'Curves so exact that no eye could see the difference. I let them be a hand wide of perfect. Seconds.'
				}
			]
		},
		{
			id: 'walls-rise',
			place: 'The Altstadtring',
			lasts: 19,
			layers: HOUSES,
			mix: FIRST,
			world: { hour: 8, season: 'summer', weather: 'clear', toHour: 9.5 },
			keys: [
				{ eye: [900, 420, 820], look: [60, 10, -40] },
				{ eye: [420, 300, 800], look: [0, 10, -60] },
				{ eye: [-160, 230, 680], look: [-60, 15, -60] }
			],
			cues: [
				{ id: 'e1-10', at: 1, lasts: 4, text: '22,364 buildings. For a moment I was proud.' },
				{
					id: 'e1-11',
					at: 6,
					lasts: 6,
					text: 'Then I counted. 9,157 of them have no height. Nobody ever wrote it down.'
				},
				{
					id: 'e1-12',
					at: 13,
					lasts: 5,
					text: 'How tall is a house that nobody measured? I could not go and look.'
				}
			]
		},
		{
			id: 'ask-the-neighbours',
			place: 'Viktualienmarkt',
			lasts: 17,
			layers: GREEN,
			mix: FIRST,
			world: { hour: 10, season: 'summer', weather: 'clear' },
			keys: [
				{ eye: [210, 74, 420], look: [70, 8, 200] },
				{ eye: [130, 58, 390], look: [40, 14, 130] }
			],
			cues: [
				{
					id: 'e1-13',
					at: 1,
					lasts: 6,
					text: 'So I asked their neighbours. A house here stands about as tall as the ones beside it.'
				},
				{
					id: 'e1-14',
					at: 8,
					lasts: 6,
					text: 'One tower swore it had fifteen floors in sixteen metres. I believed the floors.'
				}
			]
		},
		{
			id: 'torn-roofs',
			place: 'Over the roofs of the Altstadt',
			lasts: 22,
			layers: GREEN,
			mix: FIRST,
			world: { hour: 16.6, season: 'summer', weather: 'clear', toHour: 17.4 },
			keys: [
				{ eye: [330, 66, 60], look: [190, 14, -40] },
				{ eye: [250, 58, -40], look: [110, 14, -130] },
				{ eye: [160, 62, -150], look: [10, 14, -220] }
			],
			cues: [
				{
					id: 'e1-15',
					at: 1,
					lasts: 5.4,
					text: 'Then I flew low, and felt sick. Three roofs in four had a scar across them.'
				},
				{
					id: 'e1-16',
					at: 7.4,
					lasts: 4.6,
					text: 'I knew the cause at once: rounding. I was certain.'
				},
				{ id: 'e1-17', at: 13, lasts: 2.6, text: 'I fixed the rounding.' },
				{ id: 'e1-18', at: 17.4, lasts: 2.6, text: 'Nothing changed.' }
			]
		},
		{
			id: 'one-roof',
			place: 'Between Tal and Viktualienmarkt',
			lasts: 19,
			layers: GREEN,
			mix: FIRST,
			// The scars close while she says so.
			changes: [{ at: 12.4, wipe: 4, mix: MENDED }],
			world: { hour: 17.4, season: 'summer', weather: 'clear', toHour: 17.8 },
			keys: [
				{ eye: [150, 44, 190], look: [110, 16, 130] },
				{ eye: [118, 40, 196], look: [100, 16, 126] }
			],
			cues: [
				{
					id: 'e1-19',
					at: 1,
					lasts: 5,
					text: 'So I stopped guessing, took one single roof, and followed it edge by edge.'
				},
				{
					id: 'e1-20',
					at: 7,
					lasts: 6,
					text: 'Two edges lay exactly on top of each other. I leaned one in, two centimetres a metre.'
				},
				{
					id: 'e1-21',
					at: 14,
					lasts: 4,
					text: 'Most scars closed. 107 roofs are still badly wrong.'
				}
			]
		},
		{
			id: 'the-towers',
			place: 'Frauenkirche',
			lasts: 26,
			layers: GREEN,
			mix: MENDED,
			world: { hour: 18.4, season: 'summer', weather: 'clear', toHour: 19.6 },
			keys: [
				{ eye: [170, 96, 40], look: [-120, 48, -100] },
				{ eye: [40, 104, -40], look: [-170, 70, -126], fov: 38 },
				{ eye: [-60, 108, -74], look: [-188, 88, -130], fov: 32 }
			],
			cues: [
				{
					id: 'e1-22',
					at: 1,
					lasts: 5,
					text: 'That evening the sun went down exactly where it does in July. I almost believed it.'
				},
				{
					id: 'e1-23',
					at: 8,
					lasts: 5.4,
					text: 'Then I saw them. They were in the first picture I showed you.'
				},
				{
					id: 'e1-24',
					at: 14.4,
					lasts: 5,
					text: 'Everyone in Munich knows these two towers by their domes. Mine have none.'
				},
				{
					id: 'e1-25',
					at: 19.4,
					lasts: 5,
					text: 'The map never mentioned it. So what else is it not telling me?'
				}
			]
		}
	]
};
