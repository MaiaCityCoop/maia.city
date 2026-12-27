// The first frame: ten minutes or more, nine to twelve scenes, each of them a short of its own.
// It never changes once an episode uses it. A better one is a new file with the next version.
import type { Frame } from '../types';

export const scenes1: Frame = {
	name: 'scenes',
	version: 1,
	sections: [
		{
			id: 'before-after',
			name: 'Before and after',
			must: 'One spot from one camera that does not move: broken, whole for a breath, broken. It shows that it is possible, never how, nor what it cost.',
			seconds: [6, 10],
			begins: [0, 0],
			holds: ['before', 'after']
		},
		{
			id: 'stake',
			name: 'What is at stake',
			must: 'The one we follow, what Maia wants for them and what is lost if she fails.',
			seconds: [25, 75],
			holds: ['follow'],
			opens: 'film'
		},
		{
			id: 'first-time',
			name: 'First time here',
			must: 'Maia knows this place by heart and sees it for the first time. We come to love it.',
			seconds: [45, 150],
			holds: ['wonder']
		},
		{
			id: 'creature',
			name: 'The one nobody notices',
			must: 'A small creature or gesture, watched as a nature film would. It turns out to matter.',
			seconds: [45, 90],
			holds: ['creature']
		},
		{
			id: 'wrong',
			name: 'What went wrong',
			must: 'The first try, really made, and what really broke while this place was built.',
			seconds: [90, 235],
			begins: [0.15, 0.35],
			holds: ['mishap']
		},
		{
			id: 'worse',
			name: 'It gets worse',
			must: 'The question itself turns, then what was won is lost, and it is quiet.',
			seconds: [90, 310],
			holds: ['loss']
		},
		{
			id: 'repair',
			name: 'The repair',
			must: 'The climax: we see it being mended, as it happens.',
			seconds: [60, 235],
			begins: [0.62, 0.85],
			holds: ['repair']
		},
		{
			id: 'final',
			name: 'The final scene',
			must: 'The finished place in one long unbroken shot with its full light and sound and hardly a word. All that was set up is alive in it. The camera ends where it began.',
			seconds: [25, 35],
			holds: ['all'],
			closes: 'film'
		},
		{
			id: 'cliffhanger',
			name: 'The cliffhanger',
			must: 'One thing in the beautiful picture is not right, somebody notices, one sentence or none, black. It belongs to the one we follow and leads to the next place.',
			seconds: [5, 8],
			holds: [],
			opens: 'next',
			inside: 'final'
		}
	],
	also: ['promise', 'signature', 'seed'],
	opening: { before: 4, after: 1.6, again: 2.4 },
	film: {
		seconds: [600, 780],
		scenes: [9, 12],
		words: [900, 1300],
		pace: 2.6,
		talks: 0.5,
		silences: { count: 8, seconds: 4 },
		asked: 10,
		wanted: 30,
		still: 60,
		alike: { size: 1.5, turn: 30 },
		flat: 40,
		final: { words: 25, back: 1 }
	},
	beats: [
		{ id: 'breaks', says: 'the first plan breaks', within: [0.18, 0.36] },
		{ id: 'finds', says: 'something is found out that turns the question', within: [0.4, 0.62] },
		{ id: 'worst', says: 'it is worst, and quiet', within: [0.63, 0.85] }
	],
	joins: ['but', 'therefore'],
	scene: { seconds: [45, 80] },
	short: {
		shape: [9, 16],
		first: 0.6,
		// Assumed from how the apps look today, not measured: title above, texts below, buttons right.
		covered: { top: 0.14, bottom: 0.34, left: 0.06, right: 0.17 },
		letters: 90,
		widest: 95
	},
	words: {
		never: ['economy', 'solarpunk', 'subscribe', 'next time', 'in this episode', 'welcome'],
		leansFirst: [
			...['and', 'but', 'so', 'then', 'therefore', 'because', 'instead', 'again', 'also', 'still'],
			...['meanwhile', 'now', 'it', 'that', 'those', 'afterwards', 'finally', 'later']
		],
		leans: ['as we saw', 'remember', 'as i said', 'earlier', 'last time', 'as before', 'by now']
	},
	stays: ['next', 'series', 'life']
};
