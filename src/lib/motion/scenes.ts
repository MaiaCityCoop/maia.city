// The ideas, in the order the page shows them. `lines` are what the voice says, each from its
// second until the next: shown as subtitles now, read by the brand's voice later. The narrator is
// avenMAIA, watching people from above.
import { STEP, type Sim } from './engine';
import { flock } from './flock';
import { gathering } from './gathering';
import { paths } from './paths';
import { raising } from './raising';
import { spark } from './spark';
import { table } from './table';

export type Line = { at: number; text: string };
export type Scene = {
	id: string;
	title: string;
	/** What happens, in one line. */
	idea: string;
	seconds: number;
	lines: readonly Line[];
	create(seed: number): Sim;
};

export const SCENES: readonly Scene[] = [
	{
		id: 'gathering',
		title: 'The gathering',
		idea: 'Strangers cross a square until one stops and calls. Their places make our star.',
		seconds: 14,
		lines: [
			{ at: 0.3, text: 'Everyone is walking. Nobody is walking together.' },
			{ at: 2.8, text: 'Then one stops. And calls.' },
			{ at: 5.4, text: 'I count them. Three. Eleven. Twenty-seven.' },
			{ at: 10.6, text: 'Twenty-seven strangers. One star.' }
		],
		create: gathering
	},
	{
		id: 'spark',
		title: 'Pass it on',
		idea: 'One person has an idea and gives it away. Both have it now, and both go on.',
		seconds: 13,
		lines: [
			{ at: 0.3, text: 'One of them has an idea.' },
			{ at: 2.6, text: 'She gives it away. And still has it.' },
			{ at: 5.8, text: 'I know 7,000 years of ideas. I never saw one do this.' },
			{ at: 9.8, text: 'Nobody lost anything. Everybody has it.' }
		],
		create: spark
	},
	{
		id: 'raising',
		title: 'Many hands',
		idea: 'A heap of dots, people without a plan, and six houses that get built anyway.',
		seconds: 17,
		lines: [
			{ at: 0.3, text: 'A heap. No boss. No plan.' },
			{ at: 3.4, text: 'Each one carries one.' },
			{ at: 7.2, text: '„Is it enough?“ I ask. They are already back for the next.' },
			{ at: 13.2, text: 'This morning it was a heap. Tonight there is light inside.' }
		],
		create: raising
	},
	{
		id: 'paths',
		title: 'Where streets come from',
		idea: 'Neighbours visit each other. Every step wears the ground, and the ground remembers.',
		seconds: 16,
		lines: [
			{ at: 0.3, text: 'I wanted to draw them streets.' },
			{ at: 3.2, text: 'Then I looked at their feet.' },
			{ at: 7.4, text: 'One visits a friend. The next one takes the same way.' },
			{ at: 12.8, text: 'They had drawn them already.' }
		],
		create: paths
	},
	{
		id: 'table',
		title: 'Room for one more',
		idea: 'A table for one. With every guest all move their chairs, and the table grows.',
		seconds: 14,
		lines: [
			{ at: 0.3, text: 'A table for one.' },
			{ at: 2.2, text: 'Somebody comes. Everybody moves a little.' },
			{ at: 5.6, text: 'I did the math: it was full. They did not ask the math.' },
			{ at: 9.2, text: 'There is always room for one more.' }
		],
		create: table
	},
	{
		id: 'flock',
		title: 'Held by the swarm',
		idea: 'Hundreds fly as one. A person walks in, the swarm parts, turns and holds them.',
		seconds: 15,
		lines: [
			{ at: 0.3, text: 'Nearly four hundred. No leader. I checked twice.' },
			{ at: 3.6, text: 'One walks in. Small. Is this afraid?' },
			{ at: 7, text: 'They could fly around you.' },
			{ at: 10.4, text: 'They fly around you.' }
		],
		create: flock
	}
];

/** A take from its start to second `until`. */
export function play(scene: Scene, seed: number, until: number): Sim {
	const sim = scene.create(seed);
	for (let t = 0; t < until; t += STEP) sim.step(t);
	return sim;
}

/** What the voice says at a second; empty before its first line. */
export const lineAt = (scene: Scene, t: number) =>
	scene.lines.findLast((l) => l.at <= t)?.text ?? '';
