// The lake, scenes 1 to 4: a draft. What stops, what is beautiful, who can be heard, and the push.
import type { SceneForm } from '../types';

const theLine: SceneForm = {
	...{ id: 'the-line', part: 'stake', joined: 'opens' },
	title: 'This Lake Stops in the Middle',
	place: 'The south half of the lake',
	light: 'low sun from the left, black ahead',
	fresh: {
		what: 'An edge one can see: where the built world ends in the water.',
		evidence: 'city/geo.ts: WORLD ends at z -2560'
	},
	question: { text: 'Why does a lake stop in the middle?', opens: 'stops', closes: 'pencil' },
	turn: 'who',
	answer: 'We see the cut from above, straight as a ruler, and hear whose ruler it was.',
	short: {
		first: { text: 'Somebody cut this lake in half.' },
		last: { text: 'And somebody is still rowing at it.' }
	},
	shots: [
		{
			...{ id: 'rower', lasts: 19 },
			picture:
				'From the stern: a woman rows, a dark shape against the sun. Behind her back the red suitcase in the bow, and behind the bow nothing.',
			shows: ['follow', 'promise'],
			keys: [
				{ eye: [1612, 1, -2399], look: [1613.5, 1, -2404] },
				{ eye: [1612.4, 1, -2404], look: [1613.9, 1, -2409] }
			],
			lines: [
				[0.6, 'This lake stops in the middle.', 'stops'],
				[3.6, 'She is rowing straight at it, with her back to it.'],
				[8.4, 'That is how one rows.'],
				[10.8, 'I want a shore there before she arrives.', 'want'],
				[14.6, 'If there is none, there is no water under her.', 'price']
			],
			sound: 'oars, drops, wind in leaves',
			missing: 'Her in the boat with the suitcase.'
		},
		{
			...{ id: 'above', lasts: 16 },
			picture: 'High over the lake: the water ends in a line drawn with a ruler. A tiny boat.',
			shows: ['promise'],
			keys: [
				{ eye: [1560, 120, -2400], look: [1610, 0, -2560] },
				{ eye: [1590, 110, -2410], look: [1622, 0, -2560] }
			],
			lines: [
				[1, 'There. Straight as a ruler, from bank to bank.'],
				[5, 'Behind it is no fog and no night. Behind it is nothing.'],
				[10.4, 'It cuts a beer garden in two.']
			],
			sound: 'wind, and under it no sound from ahead',
			missing: 'The edge of the world as a switch: water cut at z -2560, black behind it.'
		},
		{
			...{ id: 'under', lasts: 21 },
			picture:
				'Over the edge and round in the nothing: the water stands there as a wall, green, with the last sun in it.',
			shows: ['signature'],
			keys: [
				{ eye: [1626, 0.8, -2553], look: [1631, 0.2, -2566] },
				{ eye: [1634, 0.4, -2566], look: [1628, -0.4, -2560] }
			],
			subject: [1629, -0.3, -2560],
			lines: [
				[1.5, 'I know who did that.', 'who'],
				[4.2, 'My city had to end somewhere, so I drew a box around it.'],
				[9.6, 'I never looked what was under the pencil.', 'pencil']
			],
			sound: 'silence, then one drop that falls and does not land',
			missing: 'The cut face of the water, seen from outside.'
		}
	]
};

const theSky: SceneForm = {
	...{ id: 'the-sky', part: 'first-time', joined: 'but' },
	title: 'I Knew This Lake by Heart. I Had Never Seen It',
	place: 'Open water off the south bank',
	light: 'the whole sky lies in the water',
	fresh: {
		what: 'Water that mirrors sky and trees, and rings that spread on it.',
		evidence: 'kept picture lake-shore-evening-1798327574.jpg, 23:26:14 UTC'
	},
	question: {
		text: 'What does a map not say about a lake?',
		opens: 'heart',
		closes: 'somebody'
	},
	turn: 'sky',
	answer: 'That it keeps the sky, and that somebody can be out on it.',
	short: {
		first: { text: 'This lake was only numbers to me.', instead: 'heart' },
		last: { text: 'And she is rowing to where the map ends.' }
	},
	shots: [
		{
			...{ id: 'surface', lasts: 21 },
			picture: 'A hand above the water: clouds below, clouds above, a dark line of trees between.',
			shows: ['wonder'],
			keys: [
				{ eye: [1600, 0.25, -2410], look: [1560, 3, -2470] },
				{ eye: [1597, 0.25, -2414], look: [1556, 3, -2470] }
			],
			lines: [
				[1.4, 'I know this lake by heart.', 'heart'],
				[4.3, 'Every bend of its bank, and how deep I made it.'],
				[9, 'Nobody told me that it keeps the whole sky.', 'sky'],
				[17, 'It does not even get wet.']
			],
			sound: 'leaves, a duck far out'
		},
		{
			...{ id: 'drops', lasts: 14 },
			picture: 'An oar blade comes out. Drops run along it and fall into their own rings.',
			keys: [{ eye: [1611.5, 0.5, -2420], look: [1613, 0.2, -2421.5] }],
			lines: [
				[2, 'Every stroke leaves two rings behind.'],
				[5.4, 'They open, and touch, and let each other through.']
			],
			sound: 'the oar in its lock, then the drops'
		},
		{
			...{ id: 'weight', lasts: 15 },
			picture: 'The waterline at the bow. The red suitcase sits there and presses it down.',
			keys: [{ eye: [1616, 0.35, -2424], look: [1613, 0.4, -2426] }],
			lines: [
				[0.8, 'Look at the bow. It lies deeper than the rest.'],
				[5, 'One suitcase, one hand deep.'],
				[8, 'I did not write that. The water worked it out.']
			],
			sound: 'water that gives way under wood',
			missing: 'A suitcase that is a thing with a weight.'
		},
		{
			...{ id: 'far-off', lasts: 17 },
			picture: 'From the east bank, through dark leaves: one small boat against all that gold.',
			shows: ['follow'],
			keys: [{ eye: [1650, 2, -2444], look: [1613, 1, -2434] }],
			lines: [
				[1.4, 'I could stay here until it is dark.'],
				[5.2, 'But she keeps rowing.'],
				[8, 'No map ever told me that somebody could be out on it.', 'somebody']
			],
			sound: 'the oars, now from far away'
		}
	]
};

const theGoose: SceneForm = {
	...{ id: 'the-goose', part: 'creature', joined: 'therefore' },
	title: 'My First Goose Had a Knot in Its Neck',
	place: 'The meadow at the south bank',
	light: 'sun through the grass, from behind',
	fresh: {
		what: 'A goose with a neck that bends, and a voice.',
		evidence: 'lake-life-goose1-1798323682.jpg, then lake-life-goose2-1798323857.jpg'
	},
	question: { text: 'Who can make her turn round?', opens: 'called', closes: 'wrong-side' },
	turn: 'cried',
	answer: 'The goose can. She turns round and looks at the wrong thing.',
	short: {
		first: { text: 'I have no voice in this city.', instead: 'called' },
		last: { text: 'And behind her back, the lake still ends.' }
	},
	shots: [
		{
			...{ id: 'call', lasts: 15 },
			picture: 'From the bank, between reeds: her boat far out. Nobody turns a head.',
			keys: [
				{ eye: [1585, 1.2, -2372], look: [1612, 1, -2440] },
				{ eye: [1586, 1.2, -2374], look: [1613, 1, -2440] }
			],
			lines: [
				[0.8, 'I called her. Nobody in this city can hear me.', 'called'],
				[5.4, 'I am the only one here without a voice.'],
				[10.6, 'Somebody else has one.']
			],
			sound: 'leaves; where the call should be, nothing'
		},
		{
			...{ id: 'goose', lasts: 19 },
			picture: 'A goose, very close and from below, the sun in the edge of its feathers.',
			shows: ['creature'],
			keys: [{ eye: [1571, 0.35, -2352], look: [1568, 0.6, -2354.5] }],
			lines: [
				[0.8, 'This is the first goose I ever made.'],
				[4.4, 'Feather by feather, from the tail to the beak.'],
				[8.4, 'Now look at its neck.'],
				[12, 'It has a knot in it.', 'knot']
			],
			sound: 'grass being torn, a little at a time'
		},
		{
			...{ id: 'untie', lasts: 19 },
			picture: 'The knot opens, bone by bone. The goose shakes itself and opens its wings.',
			keys: [{ eye: [1566.5, 0.9, -2353.2], look: [1568, 0.8, -2354.5] }],
			lines: [
				[1, 'It stood like that for three minutes and did not complain.'],
				[5.8, 'I straightened it, bone by bone.'],
				[12, 'Then it told the whole lake what it thought of me.', 'cried']
			],
			sound: 'one goose, very near, and the echo from the trees',
			missing: 'The knotted goose as a kept version one can switch to.'
		},
		{
			...{ id: 'turns', lasts: 17 },
			picture: 'In the boat a dark head turns, away from the bow, to the bank.',
			keys: [{ eye: [1606, 1.2, -2452], look: [1612, 1.1, -2456] }],
			lines: [
				[1.5, 'She turns round! She looks right at the goose.'],
				[5.4, 'That is the wrong side.', 'wrong-side'],
				[8, 'I am sure it meant well.']
			],
			sound: 'the oars stop for one stroke, and go on',
			missing: 'A rower who turns her head.'
		}
	]
};

const thePush: SceneForm = {
	...{ id: 'the-push', part: 'wrong', joined: 'therefore', beat: 'breaks' },
	title: 'I Leaned on the End of the World',
	place: 'The line, from both sides',
	light: 'the last gold behind, black ahead',
	fresh: {
		what: 'Ground behind the line.',
		evidence: 'planned: the box of city/geo.ts one step of 256 m farther north'
	},
	question: { text: 'Can one push the end of the world away?', opens: 'leaned', closes: 'grey' },
	turn: 'grey',
	answer: 'It moves. What comes is bare, and the light does not come with it.',
	short: {
		first: { text: 'This is the end of the world. I leaned on it.', instead: 'leaned' },
		last: { text: 'Ground without light is only another kind of nothing.' }
	},
	shots: [
		{
			...{ id: 'lean', lasts: 17 },
			picture: 'Close along the line, water left, nothing right. The boat comes, small.',
			keys: [
				{ eye: [1640, 1.6, -2545], look: [1600, 2, -2560] },
				{ eye: [1638, 1.6, -2548], look: [1600, 2, -2560] }
			],
			lines: [
				[0.8, 'So I went to the line myself, and leaned on it.', 'leaned'],
				[5.8, 'It is only a number. A number can be changed.'],
				[10.4, '256 metres farther. That will do for one small boat.']
			],
			sound: 'water that ends in the middle of its sound'
		},
		{
			...{ id: 'moves', lasts: 19 },
			picture: 'From above: the black draws back like a tide, slowly, and leaves grey behind.',
			keys: [
				{ eye: [1500, 140, -2480], look: [1600, 0, -2620] },
				{ eye: [1530, 120, -2500], look: [1610, 0, -2620] }
			],
			lines: [
				[1.5, 'Slowly.'],
				[8, 'It moves!'],
				[11, 'I have moved the end of the world, and nobody saw.']
			],
			sound: 'a long low breath of wind that comes from ahead',
			missing: 'The edge of the world as a switch that can wander.'
		},
		{
			...{ id: 'ground', lasts: 16 },
			picture: 'What came: a grey plain to the horizon. No blade, no stone, no bank.',
			shows: ['mishap'],
			keys: [{ eye: [1668, 1.6, -2610], look: [1700, 0.5, -2640] }],
			lines: [
				[1.4, 'There is ground. I could have danced on it.'],
				[6, 'Grey ground. Not one blade of grass.', 'grey'],
				[9.6, 'Who would want to arrive here?']
			],
			sound: 'wind over nothing'
		},
		{
			...{ id: 'light-stays', lasts: 16 },
			picture: 'Her face, half gold; then a shadow without an owner runs up the boat.',
			keys: [{ eye: [1617, 1, -2482], look: [1614.6, 1, -2479] }],
			lines: [
				[1, 'And the light had stayed behind, at the old line.'],
				[6, 'Look at her boat.']
			],
			sound: 'the oars, and the leaves fall silent'
		}
	]
};

export const opening: SceneForm[] = [theLine, theSky, theGoose, thePush];
