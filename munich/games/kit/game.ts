// Everything the kit has, on one floor: each piece in a few materials, and one person for each
// thing people can do. It is no game, it is what a builder looks at before writing one.
import type { ClipName } from '../../modules/door/contract';
import { city, type Person, type Piece, play, type Thing } from '../../modules/door/script';

const CLIPS: ClipName[] = ['stand', 'walk', 'run', 'sit', 'think', 'ready', 'talk'];
const ONCE: ClipName[] = [
	'kick',
	'throw',
	'strike',
	'backhand',
	'serve',
	'cheer',
	'shake',
	'pick',
	'catch',
	'jump'
];
const people: Person[] = [];
let ball: Thing;
let paddle: Thing;
/** How high the middle of a piece lies, so that it stands on the floor. */
const LOW: Partial<Record<Piece['kind'], number>> = {
	box: 0.25,
	cylinder: 0.3,
	ball: 0.25,
	ring: 0.04
};

const pieces = () => {
	const row: [Piece['kind'], Piece['size'], Piece['material'], Partial<Piece>][] = [
		['box', [0.5, 0.5, 0.5], 'oak', { round: 0.03 }],
		['cylinder', [0.4, 0.6, 0.4], 'steel', { round: 0.02 }],
		['ball', [0.5, 0.5, 0.5], 'rubber', {}],
		['ring', [0.5, 0.08, 0.5], 'paint', { colour: '#c2402b' }],
		[
			'lathe',
			[0, 0, 0],
			'lacquer',
			{ list: [0.2, 0, 0.2, 0.05, 0.1, 0.1, 0.07, 0.35, 0.13, 0.4, 0, 0.55] }
		],
		[
			'tube',
			[0.05, 0, 0],
			'chrome',
			{ list: [-0.25, 0, 0, -0.25, 0.6, 0, 0.25, 0.6, 0, 0.25, 0, 0] }
		],
		['net', [1, 0.6, 0], 'rope', { list: [0.06, 0.005] }],
		['board', [0.8, 0, 0.8], 'marbleGrey', { list: [8, 8, 0] }]
	];
	row.forEach(([kind, size, material, more], i) => {
		city.shape(kind, [{ kind, size, material, at: [0, kind === 'net' ? 0.3 : 0, 0], ...more }]);
		city.thing(kind, { x: i * 1.2 - 4.2, y: LOW[kind] ?? 0.01, z: 3 });
	});
};

play({
	start() {
		pieces();
		city.shape('paddle', [
			{
				kind: 'cylinder',
				size: [0.155, 0.014, 0.155],
				turn: [0, Math.PI / 2, 0],
				at: [0, 0.14, 0],
				material: 'rubber',
				colour: '#b3261e'
			},
			{ kind: 'box', size: [0.028, 0.1, 0.022], round: 0.006, at: [0, 0.03, 0], material: 'oak' }
		]);
		city.shape('stool', [
			{
				kind: 'cylinder',
				size: [0.36, 0.45, 0.36],
				at: [0, 0.225, 0],
				material: 'oak',
				round: 0.02
			}
		]);
		city.shape('small', [
			{ kind: 'ball', size: [0.22, 0.22, 0.22], material: 'leather', colour: '#f2efe6' }
		]);
		CLIPS.forEach((clip, i) => {
			const one = city.person({ looks: i, x: i * 1.2 - 4.2, z: 0, yaw: Math.PI });
			if (clip === 'sit') city.thing('stool', { x: i * 1.2 - 4.2, z: 0 });
			one.act(clip);
			people.push(one);
		});
		ONCE.forEach((clip, i) => {
			const one = city.person({ looks: 20 + i, x: i * 1.1 - 6, z: -3, yaw: Math.PI });
			people.push(one);
			if (clip === 'strike' || clip === 'backhand' || clip === 'serve')
				city.thing('paddle').hold(one);
		});
		ball = city.thing('small', { x: 5.5, y: 1, z: 1.5 });
		paddle = city.thing('paddle');
	},
	step(players) {
		if (city.step % 120 === 0) ONCE.forEach((clip, i) => people[CLIPS.length + i].act(clip));
		ball.move({ y: 0.11 + Math.abs(Math.sin(city.time * 3)) });
		for (const one of players) {
			if (one.joined) paddle.hold(one);
			if (one.joined) city.score(3, 2);
			if (one.joined) city.say('Every piece and every movement');
			if (one.plays && one.key) city.sound('tock', { x: one.x, y: 1, z: one.z });
			if (one.plays) one.offer('Strike');
		}
	}
});
