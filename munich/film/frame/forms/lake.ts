// A filled form, as proof and as a pattern to copy: the lake. A DRAFT. It is not in the series, no
// shot of it was filmed; its cameras were laid over the map, and `missing` says what the city
// cannot do yet. Numbers were counted in the code on 27 December 2026; count them again.
import type { Form } from '../types';
import { WORLDS } from '../../worldof';
import { building } from './lake-building';
import { ending } from './lake-ending';
import { opening } from './lake-opening';

const water = WORLDS['leaves-by-water'];

export const lake: Form = {
	id: 'lake',
	draft: true,
	frame: 'scenes@1',
	title: 'She Is Rowing Off the Edge of the World',
	promises: [
		{ words: 'Rowing', shot: 'rower' },
		{ words: 'the Edge of the World', shot: 'above' },
		{ words: 'Off', shot: 'lifts' }
	],
	place: { name: 'Kleinhesseloher See', at: [1620, -2560] },
	// From the stern seat, north over the bow. The final scene comes back to a stern seat too.
	fixed: { eye: [1623, 1.1, -2532], look: [1640, 1.6, -2600] },
	world: {
		name: 'evening-from-the-stern',
		senses: 'Oars knock, drops run off the blade, the boat gives way under every weight.',
		world: { hour: 20, season: 'summer', weather: 'clear' },
		rules: 'low sun',
		take: { ...water.take, lens: { mm: 32, stop: 2.8, focus: 'look', shutter: 180 } }
	},
	senses: {
		colours: ['honey', 'bottle green', 'black'],
		once: 'the white of a goose that opens its wings',
		sense: 'weight',
		sounds: {
			ground: 'leaves',
			near: 'the oar in its lock, then the drops',
			far: 'wood on wood, out of the black ahead',
			silence: 'She lifts the oars, and the boat glides over the line by itself.'
		},
		signature: {
			says: 'Over the edge and round in the nothing: the lake is cut like a cake, and she rows at us with her back to us.',
			shot: 'under'
		}
	},
	before: {
		says: 'The bow of a boat in evening gold, and a few strokes ahead of it no world.',
		evidence:
			'city/geo.ts: WORLD ends at z -2560. engine/lake/place.ts: the lake goes on to z -2742.',
		layers: ['map', 'weather'],
		missing: 'The edge of the world as a switch: water cut at z -2560, black behind it.'
	},
	after: {
		says: 'The same bow, and before it a shore: a jetty, a willow, trees, lanterns in the water.',
		evidence: 'kept picture lake-hire-all-1798325525.jpg, 22:52:05 UTC',
		layers: ['map', 'trees', 'weather', 'people'],
		world: { hour: 21.4 },
		missing: 'City and lake in one world.'
	},
	mishaps: [
		{
			what: 'The built world stopped halfway through the lake and through its beer garden.',
			evidence: 'city/geo.ts WORLD; engine/lake/place.ts SHORE and GARDEN'
		},
		{
			what: 'The first goose had a knot in its neck. The next picture of it came 175 seconds later.',
			evidence: 'lake-life-goose1-1798323682.jpg and lake-life-goose2-1798323857.jpg'
		},
		{
			what: 'The first boats came out pitch black.',
			evidence: 'lake-boats-bow-1798324612.jpg, 22:36:52 UTC'
		}
	],
	creature: 'A goose that can be heard in a city where Maia cannot.',
	follow: 'The one with the red suitcase. She rows, so she sits with her back to what is coming.',
	want: { says: 'Maia wants a shore there before the boat arrives.', line: 'want' },
	price: { says: 'Without one there is no water under her.', line: 'price' },
	whose: {
		first: 'Nobody’s: a shore nobody finished.',
		cares: 'Strangers, who set it point by point long ago, and strangers with lanterns tonight.',
		last: 'Ours, because many drew it and gave it to all.',
		seed: {
			says: 'A boat at the jetty, not tied up, its oars laid in for whoever comes next.',
			shot: 'final'
		},
		floors:
			'Maia can move the end of the world, but a shore is there only because people drew it and people light it.'
	},
	questions: [
		{
			...{ id: 'shore', kind: 'film', opens: 'stops', closes: 'there-is' },
			text: 'Is there a shore before her boat gets there?'
		},
		{
			...{ id: 'half', kind: 'small', opens: 'half', closes: 'strangers' },
			text: 'Where is the other half of the lake?'
		},
		{
			...{ id: 'next', kind: 'next', opens: 'next' },
			text: 'How does she get away from the hour?'
		},
		{
			...{ id: 'series', kind: 'series', opens: 'price' },
			text: 'Will she ever arrive anywhere that is hers?'
		},
		{
			...{ id: 'life', kind: 'life', opens: 'thanked' },
			text: 'Where in your city did somebody stop drawing?'
		}
	],
	facts: [
		{ what: '98 points of the shore', evidence: 'engine/lake/place.ts: MAPPED[0], from the map' },
		{ what: '47 of them north of z -2560', evidence: 'the same list, counted' },
		{ what: '256 metres', evidence: 'city/geo.ts: WORLD is laid out in steps of 256 m' },
		{ what: '10,002 trees around the lake', evidence: 'engine/lake/place.ts: TREES, counted' }
	],
	pins: { map: 'newest', trees: 'newest', weather: 'newest', people: 'newest' },
	scenes: [...opening, ...building, ...ending],
	final: {
		lasts: 32,
		picture:
			'From the stern seat up over lanterns, geese, boats and trees that stand on their heads in the water, round over the whole lake, and down again to the seat. The boat is empty and rocks.',
		shows: ['seed'],
		keys: [
			{ eye: [1655, 1.4, -2640], look: [1662, 1.6, -2650] },
			{ eye: [1640, 26, -2610], look: [1660, 2, -2680] },
			{ eye: [1600, 58, -2560], look: [1640, 0, -2650] },
			{ eye: [1655, 1.4, -2640], look: [1662, 1.6, -2650] }
		],
		world: { hour: 21.7, toHour: 22.2 },
		sound: 'jetty; then very far away a bell',
		lines: [[19, 'There is a shore.', 'there-is']],
		missing: 'Lanterns on boats, the lamps of the old town going out one by one, a cut to black.'
	},
	next: {
		place: 'Marienplatz and the four floors under it',
		wrong: 'Far away the lights of the old town go out, one by one, and she goes out with them.',
		question: 'How does she get away from the hour?',
		lasts: 7,
		line: 'At fourteen minutes past midnight she goes out too, wherever she is.'
	}
};
