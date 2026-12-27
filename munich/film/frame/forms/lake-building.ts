// The lake, scenes 5 to 8: a draft. The boat without light, the garden cut in two, the shore that
// was there all along, and the sun that does not wait.
import type { SceneForm } from '../types';

const theBlackBoat: SceneForm = {
	...{ id: 'the-black-boat', part: 'wrong', joined: 'but' },
	title: 'Her Boat Turned Into a Hole',
	place: 'Beside the boat',
	light: 'gold on the water, none on the boat',
	fresh: {
		what: 'Boats that know the sun: red, brown, varnished.',
		evidence: 'lake-boats-bow-1798324612.jpg, then lake-boats-hire-1798325126.jpg'
	},
	question: { text: 'Is she still in there?', opens: 'hole', closes: 'still-there' },
	turn: 'forgot',
	answer: 'We hear her rowing in the dark, then the colour comes back to the boat and to her.',
	short: {
		first: { text: 'A hole is rowing across this lake.' },
		last: { text: 'She never knew. And she is closer now.' }
	},
	shots: [
		{
			...{ id: 'hole', lasts: 18 },
			picture: 'Gold water, and on it a hole in the shape of a boat. It is moving.',
			shows: ['mishap'],
			keys: [
				{ eye: [1624, 0.9, -2496], look: [1616, 0.7, -2492] },
				{ eye: [1624, 0.9, -2499], look: [1616.6, 0.7, -2496] }
			],
			lines: [
				[4, 'That is not her shadow. That is her boat.', 'hole'],
				[8, 'Every bit of light went out of it at once.']
			],
			sound: 'oars',
			missing: 'The black boats as a kept version one can switch to.'
		},
		{
			...{ id: 'oars', lasts: 15 },
			picture: 'So close that the picture is nearly black. A gold drop runs over the black.',
			keys: [{ eye: [1619, 0.3, -2499.5], look: [1617.6, 0.2, -2500.6] }],
			lines: [
				[2.5, 'I cannot see her. I can only listen.'],
				[8, 'One stroke. Two.'],
				[10, 'Somebody in there is still rowing.', 'still-there']
			],
			sound: 'the oar in its lock, very near; breath'
		},
		{
			...{ id: 'sun', lasts: 17 },
			picture: 'Round the boat, against the sun: along the edge a first thin line of light.',
			keys: [
				{ eye: [1627, 2, -2500], look: [1617, 0.8, -2505] },
				{ eye: [1628, 1.6, -2503], look: [1617, 0.8, -2506] }
			],
			lines: [
				[1, 'I had told the trees about the sun, and the water.', 'forgot'],
				[5.4, 'I had forgotten to tell the boats.'],
				[10, 'So I told them, plank by plank.']
			],
			sound: 'the leaves come back'
		},
		{
			...{ id: 'red', lasts: 15 },
			picture: 'Red first, the suitcase. Then the wood. Then two hands on two oars.',
			keys: [{ eye: [1618.6, 1.1, -2506.5], look: [1616, 1, -2509.5] }],
			lines: [
				[1, 'Red comes first. Then brown. Then two hands.'],
				[5.6, 'She had not missed a single stroke.']
			],
			sound: 'the oar, the drops'
		}
	]
};

const theGarden: SceneForm = {
	...{ id: 'the-garden', part: 'worse', joined: 'but' },
	title: 'I Cut a Beer Garden in Half',
	place: 'The beer garden by the lake',
	light: 'lamps under the chestnuts',
	fresh: {
		what: 'Tables, lamps and guests under the chestnuts.',
		evidence: 'engine/lake/place.ts: GARDEN lies on both sides of z -2560'
	},
	question: {
		text: 'What do people do at the end of the world?',
		opens: 'sitting',
		closes: 'half'
	},
	turn: 'asks',
	answer: 'They order. And one of them asks for the other half.',
	short: {
		first: { text: 'These people sit at the end of the world.', instead: 'sitting' },
		last: { text: 'Somebody out there is rowing towards it.' }
	},
	shots: [
		{
			...{ id: 'tables', lasts: 19 },
			picture:
				'Along a table at the height of a plate: glasses, elbows, lamps, and then a clean cut.',
			keys: [
				{ eye: [1672, 1.1, -2538], look: [1676, 1.3, -2556] },
				{ eye: [1672.6, 1.1, -2541], look: [1676, 1.3, -2556] }
			],
			lines: [
				[0.8, 'My line also goes through a beer garden.', 'sitting'],
				[4.8, 'On this side they order. On that side there is no side.'],
				[9.8, 'They do not mind. They have their backs to it, too.']
			],
			sound: 'beer-garden'
		},
		{
			...{ id: 'half-table', lasts: 15 },
			picture: 'Half a table. A glass stands a finger from the cut; its foam catches the lamp.',
			keys: [{ eye: [1669, 1.05, -2557.5], look: [1670.2, 0.95, -2558.4] }],
			lines: [
				[1.2, 'Half a table. Half a bench. Half a joke.'],
				[9, 'One of them puts down the glass and looks.']
			],
			sound: 'the voices thin out on one side'
		},
		{
			...{ id: 'asks-shot', lasts: 18 },
			picture: 'A woman at the last bench, from behind, leans over the edge as over a railing.',
			keys: [{ eye: [1674, 1.5, -2552], look: [1670.5, 1.2, -2557.5] }],
			lines: [
				[0.8, 'I was waiting for her to ask who did this.'],
				[5, 'She asked something else.', 'asks'],
				[7.6, 'She asked where the other half of the lake is.', 'half'],
				[12, 'As if it were somewhere.']
			],
			sound: 'one voice, no words we can make out'
		},
		{
			...{ id: 'closer', lasts: 16 },
			picture: 'Between two dark trunks: the boat, larger than before, and still nobody looks up.',
			keys: [{ eye: [1648, 1.4, -2532], look: [1628, 1, -2538] }],
			lines: [
				[1.4, 'I had been thinking about what I could make.'],
				[5.6, 'Not about what might already be there.'],
				[9, 'Outside, the oars got louder.']
			],
			sound: 'oars, nearer than ever'
		}
	]
};

const thePoints: SceneForm = {
	...{ id: 'the-points', part: 'worse', joined: 'therefore', beat: 'finds' },
	title: 'Strangers Drew This Lake, One Point at a Time',
	place: 'The map of the lake, straight down',
	light: 'points like small lamps in the dark',
	fresh: {
		what: 'The whole outline of the lake, read to its end.',
		evidence: 'engine/lake/shore/map.json, from the free map; MAPPED in engine/lake/place.ts'
	},
	question: {
		text: 'Who knows where the missing shore is?',
		opens: 'open-map',
		closes: 'strangers'
	},
	turn: 'goes-on',
	answer: 'Everybody who ever set a point of it. It lies there, finished, behind the line.',
	short: {
		first: { text: 'Somebody knew where this shore is.', instead: 'open-map' },
		last: { text: 'It only has to get here before her boat.' }
	},
	shots: [
		{
			...{ id: 'map', lasts: 20 },
			picture: 'Straight down on black: half a lake drawn in points of light. Then the other half.',
			keys: [
				{ eye: [1560, 420, -2460], look: [1560, 0, -2461] },
				{ eye: [1575, 460, -2470], look: [1575, 0, -2471] }
			],
			lines: [
				[1.2, 'So I opened the map again.', 'open-map'],
				[4, 'I had always stopped reading at my own line.'],
				[8.4, 'This time I kept my finger on the paper.'],
				[15, 'It goes on.', 'goes-on']
			],
			sound: 'paper; then for each point a small clear tick',
			missing: 'The points of the shore as lights.'
		},
		{
			...{ id: 'points', lasts: 21 },
			picture: 'Low over the points: they run out into the dark ahead, round a bay, and back.',
			keys: [
				{ eye: [1600, 60, -2600], look: [1640, 0, -2690] },
				{ eye: [1620, 40, -2610], look: [1645, 0, -2690] }
			],
			lines: [
				[0.8, '98 points make the bank of this lake. 47 are behind my line.', 'points'],
				[6.2, 'People set them, one after the other.'],
				[9.6, 'They did not sell them. They gave them to everybody.', 'strangers'],
				[14.4, 'Without a name on it.']
			],
			sound: 'the ticks run on, away from us',
			missing: 'The points of the shore as lights.'
		},
		{
			...{ id: 'one-point', lasts: 15 },
			picture: 'One single point, at the foot of a reed, close enough to warm a hand.',
			keys: [{ eye: [1648.5, 0.5, -2640.5], look: [1650, 0.1, -2642] }],
			lines: [
				[1.5, 'Perhaps somebody once stood here, with wet feet.'],
				[7, 'I have never thanked them.', 'thanked']
			],
			sound: 'water at a bank that is not there yet'
		},
		{
			...{ id: 'let-in', lasts: 15 },
			picture: 'Behind the line the points burn on, a whole shore of them, waiting.',
			keys: [{ eye: [1610, 12, -2575], look: [1640, 2, -2640] }],
			lines: [
				[0.8, 'I do not have to invent a shore.'],
				[4.4, 'I only have to stop leaving it out.']
			],
			sound: 'oars'
		}
	]
};

const theDark: SceneForm = {
	...{ id: 'the-dark', part: 'worse', joined: 'but', beat: 'worst' },
	title: 'She Lifted the Oars, and the Boat Kept Going',
	place: 'On the line',
	light: 'after sunset, almost none',
	fresh: {
		what: 'The night over the lake, at the minute the sun really sets there.',
		evidence: 'engine/sun.ts: in the middle of July it is down by ten past nine'
	},
	question: { text: 'Does she stop at the line?', opens: 'sunset', closes: 'over' },
	turn: 'lifts',
	answer: 'She lifts the oars, and the boat glides over it by itself.',
	short: {
		first: { text: 'The sun went down while she was out there.', instead: 'sunset' },
		last: { text: 'I had nothing left that could shine.' }
	},
	world: { hour: 21.2 },
	shots: [
		{
			...{ id: 'sunset-shot', lasts: 17 },
			picture: 'The last red bead of the sun between two trunks. It goes.',
			keys: [{ eye: [1626, 0.8, -2548], look: [1596, 2, -2567] }],
			world: { hour: 21, toHour: 21.25 },
			lines: [
				[1.2, 'But the sun does not wait for anybody’s map.', 'sunset'],
				[5.6, 'A little after nine, and it was gone.'],
				[9.6, 'I had taken too long over my thank you.']
			],
			sound: 'a blackbird, then none'
		},
		{
			...{ id: 'no-light', lasts: 16 },
			picture: 'The points go out, from the far end to us, one after another.',
			shows: ['loss'],
			keys: [{ eye: [1626, 30, -2550], look: [1645, 0, -2650] }],
			lines: [
				[1.2, 'And a point is not a lamp.'],
				[5, 'Now I had a whole shore, and nobody could see it.'],
				[9.6, 'Not even me.']
			],
			sound: 'the ticks again, backwards'
		},
		{
			...{ id: 'lifts', lasts: 18 },
			picture: 'Two oars come up and stay up. The bow slides over a line one can only hear.',
			shows: ['promise', 'follow'],
			keys: [
				{ eye: [1624.5, 1, -2554], look: [1626.3, 0.9, -2557.6] },
				{ eye: [1625, 1, -2557], look: [1626.8, 0.9, -2560.6] }
			],
			lines: [
				[1.6, 'She lifts the oars.'],
				[4, 'She is tired. She only wants to... No. She only stops.'],
				[11.4, 'The boat glides over the line by itself.', 'over']
			],
			sound: 'drops from the oars; then the drops stop landing',
			missing: 'Her in the boat with the suitcase.'
		},
		{
			...{ id: 'gone', lasts: 15 },
			picture: 'The camera of the first second. Black. One listens, and there is nothing.',
			keys: [{ eye: [1623, 1.1, -2532], look: [1640, 1.6, -2600] }],
			sound: 'nothing at all'
		}
	]
};

export const building: SceneForm[] = [theBlackBoat, theGarden, thePoints, theDark];
