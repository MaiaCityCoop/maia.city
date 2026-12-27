// The lake, scenes 9 to 11: a draft. Lanterns, trees, and the shore; the frame adds the final scene.
import type { SceneForm } from '../types';

const theLanterns: SceneForm = {
	...{ id: 'the-lanterns', part: 'repair', joined: 'but' },
	title: 'They Had Heard the Goose',
	place: 'Dark water behind the line',
	light: 'lanterns, one after another',
	fresh: {
		what: 'A bank with reeds, roots and a willow, where a lantern has passed.',
		evidence: 'engine/lake/shore: reeds.ts, bank.ts, willow.ts; lake-hire-all-1798325525.jpg'
	},
	question: {
		text: 'Who goes out at night for somebody they do not know?',
		opens: 'light',
		closes: 'heard'
	},
	turn: 'heard',
	answer: 'The people from the half garden, because a goose had shouted.',
	short: {
		first: { text: 'Somebody is missing on this lake, at night.' },
		last: { text: 'Somewhere ahead, two oars were still going.' }
	},
	world: { hour: 21.5 },
	shots: [
		{
			...{ id: 'one-light', lasts: 17 },
			picture: 'Back over black water: one light. Then four. Then nine.',
			keys: [
				{ eye: [1612, 1.4, -2545], look: [1608, 1.2, -2470] },
				{ eye: [1612, 1.4, -2549], look: [1608, 1.2, -2470] }
			],
			lines: [
				[4.4, 'A light. I did not put it there.', 'light'],
				[8, 'Another one. I did not put that there either.'],
				[12.6, 'Four. Nine.']
			],
			sound: 'far oars, many, out of time',
			missing: 'Lanterns on boats, and boats that set out.'
		},
		{
			...{ id: 'neighbours', lasts: 15 },
			picture: 'A lantern on a bow, a sleeve, half a face. Behind it more bows.',
			keys: [{ eye: [1611, 0.7, -2560], look: [1614, 0.9, -2556.5] }],
			lines: [
				[0.8, 'People from the beer garden, in borrowed boats.'],
				[4.6, 'Nobody had sent them. I would have known.'],
				[9.4, 'They had heard the goose.', 'heard']
			],
			sound: 'jetty; somebody laughs quietly'
		},
		{
			...{ id: 'shore-comes', lasts: 21 },
			picture: 'The lantern slides along the dark, and where its light falls there is a bank.',
			shows: ['repair'],
			keys: [
				{ eye: [1636, 0.6, -2622], look: [1644, 0.9, -2634] },
				{ eye: [1642, 0.6, -2628], look: [1651, 0.9, -2640] }
			],
			lines: [
				[1.2, 'So we did it together. They held up the light.'],
				[5.6, 'And wherever it fell, I let the shore in.'],
				[10.4, 'Reeds.'],
				[13, 'Roots.'],
				[16, 'A willow, with its hair in the water.']
			],
			sound: 'reeds, then frogs that were not there a second ago',
			missing: 'A bank that grows along the light.'
		},
		{
			...{ id: 'hold', lasts: 18 },
			picture: 'From the reeds: nine lanterns in a bow, and between them the dark still open.',
			keys: [{ eye: [1650, 1.2, -2590], look: [1636, 1, -2600] }],
			lines: [
				[1, 'I can make a bank. I cannot make somebody who looks for you.'],
				[6.6, 'I had not known that this was missing.']
			],
			sound: 'boats that knock against each other'
		}
	]
};

const theTrees: SceneForm = {
	...{ id: 'the-trees', part: 'repair', joined: 'therefore' },
	title: 'How Many Trees Does a Shore Need?',
	place: 'The north shore',
	light: 'lanterns below, first stars above',
	fresh: {
		what: 'All the trees around the lake.',
		evidence: 'engine/lake/place.ts: TREES, 2,320 of them north of the line'
	},
	question: {
		text: 'How many trees does a shore need?',
		opens: 'plate',
		closes: 'all-trees'
	},
	turn: 'then-all',
	answer: 'We see them rise, all of them, round the whole lake.',
	short: {
		first: { text: 'This shore had not one tree on it.', instead: 'plate' },
		last: { text: 'And a small boat was coming towards it.' }
	},
	world: { hour: 21.6 },
	shots: [
		{
			...{ id: 'plate', lasts: 15 },
			picture: 'The new bank by lantern light, flat and bare under a large sky.',
			layers: ['map', 'weather', 'people'],
			keys: [{ eye: [1630, 2, -2600], look: [1668, 6, -2660] }],
			lines: [
				[0.8, 'But a shore without trees is a plate.', 'plate'],
				[4.6, 'Nobody can be at home on a plate.'],
				[8.4, 'How many does it need? I tried one.']
			],
			sound: 'wind with nothing to play on'
		},
		{
			...{ id: 'one-tree', lasts: 14 },
			picture: 'From the roots up one single trunk into its crown, and beside it only stars.',
			layers: ['map', 'weather', 'people'],
			keys: [{ eye: [1660, 0.8, -2664], look: [1664, 5, -2670] }],
			lines: [
				[1.4, 'It looked so lonely that I had to look away.'],
				[9.5, 'Ten.']
			],
			sound: 'one crown in the wind',
			missing: 'A single tree while all others are hidden.'
		},
		{
			...{ id: 'grow', lasts: 19 },
			picture: 'From above: the dark round the lake gets a skin, then a pelt, then it is a wood.',
			shows: ['repair'],
			layers: ['map', 'weather', 'people'],
			changes: [{ at: 3.5, wipe: 6, layers: ['map', 'trees', 'weather', 'people'] }],
			keys: [
				{ eye: [1590, 45, -2560], look: [1650, 5, -2680] },
				{ eye: [1580, 60, -2550], look: [1640, 5, -2680] }
			],
			lines: [
				[1.4, 'Then all of them.', 'then-all'],
				[11, '10,002 trees around one lake.', 'all-trees'],
				[14, 'It needs every single one of them.']
			],
			sound: 'leaves: one tree, a row, a whole wood'
		},
		{
			...{ id: 'knock', lasts: 17 },
			picture: 'At the water, under planks: dark posts, a rope, a light that sways.',
			keys: [{ eye: [1646, 0.5, -2638], look: [1655, 0.6, -2649] }],
			lines: [
				[1.6, 'Listen.'],
				[7, 'Wood on wood. That is the jetty.']
			],
			sound: 'jetty'
		}
	]
};

const theShore: SceneForm = {
	...{ id: 'the-shore', part: 'repair', joined: 'therefore' },
	title: 'She Turned Round for the First Time',
	place: 'The jetty',
	light: 'lamps and lanterns lie in the water',
	fresh: {
		what: 'A jetty one can arrive at.',
		evidence: 'engine/lake/place.ts: PIERS and HIRE; lake-hire-all-1798325525.jpg'
	},
	question: { text: 'Will she see it?', opens: 'knocks', closes: 'there-is' },
	turn: 'round',
	answer: 'She turns round. We see what she sees, the whole shore, in one long look.',
	short: {
		first: { text: 'A small boat arrives in the dark.', instead: 'knocks' },
		last: { text: 'Far behind her, the lights of the old town go out.', instead: 'next' }
	},
	world: { hour: 21.7 },
	shots: [
		{
			...{ id: 'touch', lasts: 14 },
			picture: 'The bow, the red suitcase, a hand’s breadth of black water. It touches.',
			shows: ['repair'],
			keys: [{ eye: [1653, 0.4, -2643.5], look: [1655, 0.5, -2646.5] }],
			lines: [
				[1.2, 'The bow knocks. Once.', 'knocks'],
				[5, 'All this way she sat with her back to it.'],
				[9.4, 'She thinks it is only the end of the lake.']
			],
			sound: 'wood on wood, once'
		},
		{
			...{ id: 'turns-round', lasts: 17 },
			picture: 'From the jetty, low: a dark figure in a boat turns, and the light finds her cheek.',
			shows: ['follow'],
			keys: [{ eye: [1660, 1.3, -2650], look: [1655.5, 1.1, -2645.5] }],
			lines: [
				[2, 'Then she turns round.', 'round'],
				[9, 'I had practised a sentence for this. I let it go.']
			],
			sound: 'nothing but leaves',
			missing: 'A rower who stands up and turns; faces do not hold this close, keep her dark.'
		}
	]
};

export const ending: SceneForm[] = [theLanterns, theTrees, theShore];
