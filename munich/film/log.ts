// The story log: every step, upgrade and failure of the build, whether an episode tells it yet or
// not. gates/log.test.ts holds it honest: no kept version may be missing here, and a step counts as
// told only when its episode really shows the versions it names.

export type Entry = {
	id: string;
	/** When it happened, in UTC. */
	at: string;
	/** What was tried or built. */
	step: string;
	/** What went wrong, and what it looked like. */
	broke?: string;
	/** What worked in the end. */
	worked?: string;
	/** The kept versions that show it, as part/name. */
	versions?: string[];
	/** The episode that tells it; without one, it still has to be told. */
	episode?: string;
};

export const LOG: Entry[] = [
	{
		id: 'floor-never-finished',
		at: '2026-12-26T19:51Z',
		step: 'The first ground, from every street, square and river on the map.',
		broke: 'It ran for minutes without an end, because its curves were finer than any eye can see.',
		worked: 'Curves within twelve centimetres of the truth. The whole city bakes in seconds.',
		versions: ['map/first'],
		episode: 'the-map'
	},
	{
		id: 'houses-without-height',
		at: '2026-12-26T19:52Z',
		step: 'The first houses.',
		broke: '9,157 of 22,364 have no height on the map.',
		worked: 'They take the middle height of their neighbours.',
		versions: ['blocks/torn'],
		episode: 'the-map'
	},
	{
		id: 'torn-roofs',
		at: '2026-12-26T19:55Z',
		step: 'Pitched roofs for the old town.',
		broke:
			'Three in four had a flat scar. The first guess, rounding, was wrong and changed nothing.',
		worked: 'Edges that lay on top of each other now lean two centimetres a metre.',
		versions: ['blocks/torn', 'blocks/plain'],
		episode: 'the-map'
	},
	{
		id: 'raw-colours',
		at: '2026-12-26T19:55Z',
		step: 'Colours from the map.',
		broke: 'The map says red and means brick. The city was pure red, yellow and green.',
		worked: 'Each named colour becomes the plaster, tile or copper it stands for.',
		versions: ['blocks/torn', 'blocks/plain']
	},
	{
		id: 'washed-sky',
		at: '2026-12-26T19:56Z',
		step: 'The first sun, sky and shadows.',
		broke: 'The sky was washed out, and flat roofs shaded themselves in stripes.',
		worked: 'A stronger sky, and shadows that step off their surface by their own pixel size.',
		versions: ['light/washed', 'light/simple']
	},
	{
		id: 'heavy-trees',
		at: '2026-12-26T19:55Z',
		step: '39,459 trees as balls on sticks.',
		broke: 'With all of them drawn in full, one picture took 9.5 million triangles.',
		worked: 'Far trees became much cheaper. The same view takes two million.',
		versions: ['trees/heavy', 'trees/balls']
	},
	{
		id: 'ground-twice',
		at: '2026-12-26T19:59Z',
		step: 'A check that every square metre belongs to exactly one surface.',
		broke: '49,209 square metres were covered twice, where outlines touch themselves.',
		worked: 'Now every square metre is covered once.',
		versions: ['map/first', 'map/whole']
	},
	{
		id: 'one-zoom',
		at: '2026-12-26T20:00Z',
		step: 'One camera from the whole city down to eye level, where walls stop you.',
		worked: 'At a hundred places it never ended up inside a house.'
	},
	{
		id: 'lying-meter',
		at: '2026-12-26T20:03Z',
		step: 'A meter for the frame rate.',
		broke: 'It claimed 60 frames a second at two, because it threw the slow frames away.',
		worked: 'It counts slow frames, and says nothing until it has measured.'
	},
	{
		id: 'dull-story',
		at: '2026-12-26T20:12Z',
		step: 'The first cut of episode 1.',
		broke: 'Forty-two seconds of statistics, with nobody who could lose anything.',
		worked: 'A stake, and questions that open and close. A check fails any moment without one.'
	},
	{
		id: 'first-city-again',
		at: '2026-12-26T20:24Z',
		step: 'The very first city, brought back from the log of the work.',
		worked: 'Its three pictures came out identical to the originals, to the byte.',
		versions: ['picture/direct']
	},
	{
		id: 'every-version-lives',
		at: '2026-12-26T20:33Z',
		step: 'Every version of every part, mixed live in one city.',
		broke: 'An exception for the old code broke a rule of the project, and the push failed.',
		worked: 'No exception. A shot can now close torn roofs while you watch.',
		versions: ['blocks/torn', 'blocks/plain']
	}
];
