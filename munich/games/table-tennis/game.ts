// What there is at the beginning: a few shapes, five friends and one who waits.
import { BENCH, juggles, seats, match, me, round6, visits } from './parts/visitor';
import { Game } from './parts/table';
import { PI, RUN, TWO, findServes, floorAt, land } from './parts/ball';
import type { Material } from '../../modules/door/contract';
import { city, type Colour, type Piece, play } from '../../modules/door/script';
import { mate, mates, walks } from './parts/people';

/** Name, body, shirt, trousers, and how far off their strokes go. */
const FRIENDS: [string, number, Colour, Colour, number][] = [
	['Lena', 4, '#b8452f', '#2c3444', 0.11],
	['Toni', 11, '#e6e2d6', '#5b5a4c', 0.13],
	['Mira', 22, '#3f6d63', '#22252b', 0.09],
	['Jakob', 7, '#28324a', '#8a7a5f', 0.14],
	['Samira', 30, '#d9a441', '#39465c', 0.12]
];

function shapes() {
	const disc = (size: number, y: number, z: number, material: Material, colour: Colour): Piece => ({
		...{ kind: 'cylinder', size: [size, y, size * 1.03], turn: [0, PI / 2, 0] },
		...{ at: [0, 0.135, z], material, colour }
	});
	city.shape('bat', [
		disc(0.152, 0.006, 0, 'oak', '#d9b98a'),
		disc(0.149, 0.003, 0.0045, 'rubber', '#b0281f'),
		disc(0.149, 0.003, -0.0045, 'rubber', '#1d1d1f'),
		{
			...{ kind: 'box', size: [0.027, 0.1, 0.022], at: [0, 0.015, 0], round: 0.007 },
			...{ material: 'oak', colour: '#c79a63' }
		}
	]);
	city.shape('ball', [
		{ kind: 'ball', size: [0.04, 0.04, 0.04], material: 'plastic', colour: '#f6f4ea' }
	]);
	city.shape('bag', [
		{ kind: 'box', size: [0.34, 0.4, 0.2], at: [0, 0.2, 0], round: 0.08, material: 'cloth' },
		{ kind: 'box', size: [0.24, 0.2, 0.07], at: [0, 0.14, 0.11], round: 0.03, material: 'cloth' },
		{
			...{ kind: 'tube', size: [0.025, 1, 1], material: 'rope', colour: '#2a2d33' },
			list: [-0.06, 0.38, -0.02, -0.05, 0.46, -0.02, 0.05, 0.46, -0.02, 0.06, 0.38, -0.02]
		}
	]);
	city.shape('bottle', [
		{
			...{ kind: 'lathe', material: 'steel', colour: '#5f7f86' },
			list: [0.001, 0, 0.035, 0.002, 0.036, 0.17, 0.02, 0.2, 0.02, 0.23, 0.001, 0.232]
		}
	]);
}

play({
	start() {
		const f = city.floor;
		land.x = (f(9, 0) - f(-9, 0)) / 18;
		land.z = (f(0, 10) - f(0, -10)) / 20;
		land.y = (f(9, 0) + f(-9, 0) + f(0, 10) + f(0, -10)) / 4;
		shapes();
		findServes();
		const five = FRIENDS.map(([name, looks, shirt, legs, skill], i) =>
			mate(name, looks, i % 2 ? 2.6 + i * 0.3 : -2.6 - i * 0.3, i - 2, skill, shirt, legs)
		);
		const one = mate('Vroni', 17, -2.35, TWO, 0.1, '#7d9a6a', '#3d3a36');
		const you = mate('You', -1, BENCH.x, BENCH.z, 0);
		[you.x, you.z] = [99, 99];
		seats(you, new Game(RUN, five), new Game(TWO, [one]));
		const y = floorAt(BENCH.x, BENCH.z);
		me.bat.move({ x: BENCH.x, y: y + BENCH.seat, z: BENCH.z, pitch: PI / 2, yaw: 0.6 });
		city.thing('bag', { x: 4.35, y, z: 5.2, yaw: 1.3, colour: '#7a3b2e' });
		city.thing('bag', { x: 4.5, y, z: 1.7, yaw: 1.9, size: 0.9, colour: '#39424d' });
		city.thing('bottle', { x: 4.1, y: y + BENCH.seat - 0.02, z: 2.3 });
		round6.begin(five);
	},
	step(players) {
		for (const one of players) visits(one);
		for (const game of [round6, match]) game.step();
		juggles(match);
		for (const m of mates) if (m.p || m.game) walks(m);
	}
});
