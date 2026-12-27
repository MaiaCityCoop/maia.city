// What the door has beyond the edge of a place: the street into which a ball falls, an invitation to
// somebody who only looks on, and a key that is kept down.
import { expect, test } from 'bun:test';
import { PerspectiveCamera } from 'three';
import { airFor } from '../engine/air';
import { DAY, sunAt } from '../engine/sun';
import type { Season } from '../film/types';
import { type Manifest, MOST, OPS, START, STEP } from '../modules/door/contract';
import { Link, type Line } from '../modules/door/link';
import type { Done } from '../modules/door/player';
import { Porter } from '../modules/door/porter';
import { direct, step } from '../modules/hostile/bench';
import { EXAMPLES, GAMES } from '../modules/list';
import { Playing } from '../modules/play';
import { groundOf, reaches } from '../modules/play/place';
import { Room, type Who } from '../modules/play/room';

const ROOF: Manifest = {
	...{ name: 'roof', abi: 1, kind: 'play', by: 'gate', says: 'a roof', licence: 'MIT' },
	...{ runs: 'script', print: '', steps: 60 },
	place: { at: [100, 50], up: 20, turn: 0, size: [8, 4, 8], floor: true, around: 12, below: 21 }
};
const letters = (text: string) => Array.from(text, (c) => c.codePointAt(0)!);
const row = (op: keyof typeof OPS, ...n: number[]) => Float64Array.from([OPS[op], n.length, ...n]);

test('a thing may fall into the street before its place, and not one metre farther', () => {
	const { size, around, below } = ROOF.place;
	const [far, near] = [new Porter('play', size, around, below), new Porter('play', size)];
	for (const porter of [far, near]) {
		const ball = [0, 1, 2, 0, -1, 0, 0.2, 0.2, 0.2, 0, 0, 0, 0, 0, 0, 0];
		expect(porter.pass(row('shape', ...ball), true).broken).toBe(0);
		expect(porter.pass(row('thing', 0, 0, -1)).broken).toBe(0);
	}
	const falls = (porter: Porter, x: number, y: number) =>
		porter.pass(row('move', 0, x, y, 0, 0, 0, 0, 1)).broken;
	expect([falls(near, 9, 0.2), falls(far, 9, -19.8), falls(far, 15, -19)]).toEqual([1, 0, 0]);
	expect([falls(far, 17, 0), falls(far, 0, -23)]).toEqual([1, 1]);
	for (const { place, name } of [...GAMES, ...EXAMPLES])
		expect([name, (place.around ?? 0) <= MOST.around, (place.below ?? 0) <= MOST.below]).toEqual([
			...[name, true, true]
		]);
});

test('a module is told the ground of the street, and what stands there', async () => {
	const height = (x: number) => (x > 110 ? 1 : 0);
	const solid = (x: number, y: number) => (x < 92 && y < 5 ? 6 : 0);
	const start = await groundOf(ROOF, 3, height, solid);
	const [nx, nz] = [start[6]!, start[7]!];
	expect(start.length).toBeGreaterThan(START + nx * nz * 2);
	const script = `let n = 0; play({ step() {
		city.score(Math.round(-city.floor(0, 7)), Math.round(-city.floor(12, 0)));
		city.line(0, [city.floor(0, 0), city.solid(-10, 0), city.solid(9, 0), city.floor(90, 0)].join());
	} });`;
	const runner = await direct(script);
	runner.start(start);
	const out = [...runner.step(step(0))];
	expect(out.slice(0, 4)).toEqual([OPS.score, 2, 20, 19]);
	expect(String.fromCodePoint(...out.slice(7))).toBe('0,6,0,0');
});

function room(manifest = ROOF) {
	const heard: Float64Array[] = [];
	const line: Line = {
		postMessage: (word) => {
			if ('inputs' in word) heard.push(word.inputs.slice(1));
		},
		terminate() {},
		...{ onmessage: null, onerror: null }
	};
	const link = new Link(line, 60);
	const help = { voice() {}, ready: async () => {}, heard() {}, gives() {} };
	const it = new Room(manifest, link, () => 0, 'summer', help);
	let at = -1;
	const says = (...out: Float64Array[]) => {
		const all = Float64Array.from(out.flatMap((o) => [...o]));
		const done: Done = { step: at++, out: all, shapes: [], broken: 0, took: 0, told: [] };
		line.onmessage!({ data: done });
		const eye = new PerspectiveCamera();
		for (let i = 0; i < 4; i++) it.update(1 / 60, eye);
	};
	says();
	const stands = (x: number, y: number) => {
		it.who = { x, y, z: 50, yaw: 0, pitch: 0, eye: 1.7, ahead: 0, side: 0, fast: 0 } as Who;
		it.update(1 / 60, new PerspectiveCamera());
		return heard.at(-1)!;
	};
	return { it, says, stands };
}

test('whoever stands in the street is told of, and may be invited there', () => {
	const { it, says, stands } = room();
	expect([...stands(110, 0).subarray(1, STEP + 3)]).toEqual([1, 1, 0, 10]);
	expect(stands(125, 0)[1]).toBe(0);
	expect(reaches(ROOF.place, { x: 15, z: 0 })).toBe(true);
	says(row('offer', 1, ...letters('Pick up the ball')));
	expect([it.invite, it.offer]).toEqual(['Pick up the ball', '']);
	// Taken is taken: the key does not go on offering what one has just done.
	it.join();
	expect([it.invite, it.offer]).toEqual(['', '']);
	it.leave();
	expect([it.invite, it.offer]).toEqual(['', '']);
});

test('a key that is kept down is told as one half, and pressed as one', async () => {
	const { it, stands } = room();
	it.join();
	const key = () => stands(100, 20)[STEP + 10];
	expect(key()).toBe(0);
	it.down = true;
	expect(key()).toBe(0.5);
	it.press();
	expect(key()).toBe(1);
	expect(key()).toBe(0.5);
	it.down = false;
	expect(key()).toBe(0);
	const runner = await direct(
		`play({ step([one]) { city.score(one.key ? 1 : 0, one.holds ? 1 : 0) } })`
	);
	const said = [0, 0.5, 1].map((held) => {
		const m = step(0);
		m[STEP + 10] = held;
		return [...runner.step(m)].slice(2);
	});
	expect(said).toEqual([
		[0, 0],
		[0, 1],
		[1, 1]
	]);
});

test('when the season turns, those who play come again in other clothes; a game under way goes on', () => {
	const files = { player: '', quickjs: '', games: {}, room: async () => ({ Room }) };
	const playing = new Playing({ height: () => 0, files }, [ROOF]);
	const { it } = room();
	playing.rooms.push(it);
	const camera = new PerspectiveCamera();
	camera.position.set(100, 21.7, 50);
	const on = (season: Season) => {
		const air = airFor(season, 'clear', 12, sunAt(DAY[season], 12));
		playing.update({ dt: 0, camera, above: 2, air });
		return playing.rooms.length;
	};
	expect(on('summer')).toBe(1);
	it.join();
	expect(on('winter')).toBe(1);
	it.leave();
	expect(on('summer')).toBe(1);
	expect(on('winter')).toBe(0);
});
