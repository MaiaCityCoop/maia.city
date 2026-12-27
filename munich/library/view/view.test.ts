import { describe, expect, test } from 'bun:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { outside } from '../../plugs/limits';
import { slots } from '../../plugs/find';
import { type Box, distance, orbit, stand, tightened } from './frame';
import { closer, turned } from './hands';
import { bend, knobsOf, read, rolled, say, write } from './knobs';
import { AHEAD, opening, readLink, type State, written } from './link';

describe('knobs', () => {
	test('every slot with limits gives knobs, and no knob can leave the limits', async () => {
		let seen = 0;
		for (const slot of await slots())
			for (const own of Object.values(slot.own) as unknown[]) {
				if (!slot.limits) continue;
				// A row that breaks its own promise is the slot's gate's business, not the slider's.
				const before = outside(own, slot.limits);
				for (const knob of knobsOf(slot.limits, own)) {
					seen++;
					if (knob.kind !== 'number') continue;
					for (const v of [knob.low, knob.high])
						expect(before).toEqual(
							expect.arrayContaining(outside(write(own, knob.path, v), slot.limits))
						);
					expect(typeof read(own, knob.path)).toBe('number');
				}
			}
		expect(seen).toBeGreaterThan(50);
	});
	test('writing copies, so the city keeps its own', () => {
		const own = { a: { b: [1, 2] }, c: 3 };
		expect(write(own, 'a.b.1', 9)).toEqual({ a: { b: [1, 9] }, c: 3 });
		expect(own).toEqual({ a: { b: [1, 2] }, c: 3 });
		expect(Array.isArray(write(own, 'a.b.1', 9).a.b)).toBe(true);
	});
	test("a slider's middle is near today's value, and there and back is the same", () => {
		const { value, at } = bend({ low: 0.2, high: 60 }, 7);
		expect(value(0.5)).toBeCloseTo(7, 5);
		expect([value(0), value(1)]).toEqual([0.2, 60]);
		for (const v of [0.2, 1, 7, 33, 60]) expect(value(at(v))).toBeCloseTo(v, 6);
	});
	test('the die never shows the same number twice in a row, and always the same after one', () => {
		let seed = 1;
		const seen = new Set<number>();
		for (let i = 0; i < 500; i++) {
			const next = rolled(seed);
			expect(next).not.toBe(seed);
			expect(next).toBe(rolled(seed));
			expect(next >= 1 && next <= 9999 && Number.isInteger(next)).toBe(true);
			seen.add((seed = next));
		}
		expect(seen.size).toBeGreaterThan(60);
	});
	test('paths read like words', () => {
		expect(say('barkColour')).toBe('Bark colour');
		expect(say('joints.1')).toBe('Joints 2');
	});
});

describe('link', () => {
	const state: State = {
		find: 'röt & blau',
		family: 'Trees',
		opened: {
			...opening('trees.species.lime'),
			...{ version: 'fine-f13c4a3cfa85', beside: 'own', wipe: 0.4, seed: 77 },
			set: { 'tall.0': 12.5, summer: '#ff0000' },
			world: { hour: 18.5, season: 'autumn', weather: 'rain' },
			look: { turn: -40, tilt: 20, near: 0.4 }
		}
	};
	test('what is written is read again', () => {
		expect(readLink(written(state))).toEqual(state);
		const plain: State = { find: '', family: '', opened: opening('a b') };
		expect(readLink(written(plain))).toEqual(plain);
	});
	test('a fresh view has a short link', () => {
		expect(written({ find: '', family: '', opened: opening('lime') })).toBe('#lime');
		expect(written({ find: '', family: '', opened: null })).toBe('');
	});
	test('a broken or hostile link still opens something sound', () => {
		const { opened } = readLink(
			'#x@%E0?hour=99&weather=meteors&seed=-3&turn=NaN&set=__proto__:1,a:2,b&wipe=7'
		);
		expect(opened).toMatchObject({ id: 'x', version: '', seed: 1, set: { a: 2 }, wipe: 1 });
		expect(opened!.world).toEqual({ hour: 24, season: 'summer', weather: 'clear' });
		expect(opened!.look.turn).toBe(AHEAD.turn);
		expect(readLink('#')).toEqual({ find: '', family: '', opened: null });
	});
});

describe('frame', () => {
	const boxes: Box[] = [
		{ low: [-0.1, 0, -0.1], high: [0.1, 0.02, 0.1] },
		{ low: [-0.9, 0, -2.2], high: [0.9, 1.5, 2.2] },
		{ low: [-6, 0, -6], high: [6, 22, 6] },
		{ low: [-20, -1, -50], high: [20, 99, 50] }
	];
	test('a tile holds its thing at every turn, and its foot stays on the shelf', () => {
		for (const box of boxes)
			for (let turn = 0; turn < 360; turn += 15)
				for (const aspect of [1, 0.8, 1.6]) {
					const s = stand(box, turn, aspect);
					const foot = s.project([0, 0, 0]);
					expect(foot[0]).toBeCloseTo(0, 6);
					expect(foot[1]).toBeCloseTo(s.shelf, 6);
					let widest = 0;
					for (const x of [box.low[0], box.high[0]])
						for (const y of [Math.max(box.low[1], 0), box.high[1]])
							for (const z of [box.low[2], box.high[2]]) {
								const [u, v] = s.project([x, y, z]);
								expect(Math.abs(u)).toBeLessThan(0.93);
								expect(v).toBeLessThan(0.93);
								expect(v).toBeGreaterThan(-1);
								widest = Math.max(widest, Math.abs(u) / 0.86, (v + 0.6) / 1.46, v / -0.95);
							}
					// And it fills what its size allows, instead of standing lost in the middle.
					expect(widest).toBeGreaterThan(0.5);
				}
	});
	test('one never goes under the ground or through the thing', () => {
		for (const box of boxes)
			for (const tilt of [-20, 0, 40, 88])
				for (const near of [-1, 0, 1]) {
					const { eye } = orbit(box, { turn: 20, tilt, near }, 1.6);
					expect(eye[1]).toBeGreaterThan(0.05);
				}
		expect(distance(1)).toBeLessThan(distance(0));
	});
});

test('a drone stands smaller on its shelf than a church, but not lost', () => {
	const cube = (size: number): Box => ({
		low: [-size / 2, 0, -size / 2],
		high: [size / 2, size, size / 2]
	});
	const tall = (size: number) => stand(cube(size), 32, 1).project([0, size, 0])[1] + 0.6;
	const [drone, person, church] = [tall(0.2), tall(1.9), tall(90)] as const;
	expect(drone).toBeLessThan(person);
	expect(person).toBeLessThan(church);
	expect(drone).toBeGreaterThan(church * 0.5);
});

test('what lies over the picture leaves the thing in the middle of the rest', () => {
	const box: Box = { low: [-3, 0, -3], high: [3, 10, 3] };
	for (const turn of [0, 35, 200]) {
		const { eye, look, fov } = orbit(box, { turn, tilt: 0, near: 0 }, 1.6, {
			right: 0.24,
			below: 0.2
		});
		const camera = new PerspectiveCamera(fov, 1.6);
		camera.position.set(...eye);
		camera.lookAt(...look);
		camera.updateMatrixWorld();
		const at = (x: number, y: number, z: number) => new Vector3(x, y, z).project(camera);
		expect(at(0, 5, 0).x).toBeCloseTo(-0.24, 2);
		expect(at(0, 5, 0).y).toBeCloseTo(0.2, 2);
		for (const x of [-3, 3])
			for (const z of [-3, 3]) {
				expect(at(x, 0, z).y).toBeGreaterThan(-1 + 0.4);
				expect(at(x, 10, z).y).toBeLessThan(1);
				expect(Math.abs(at(x, 0, z).x + 0.24)).toBeLessThan(0.76);
			}
	}
});

test('hands: one can go all the way around, not under the floor, and close but not through', () => {
	const look = { ...AHEAD };
	for (let i = 0; i < 40; i++) turned(look, 100, -100);
	expect(look.turn).toBeGreaterThanOrEqual(-180);
	expect(look.turn).toBeLessThan(180);
	expect(look.tilt).toBe(-12);
	for (let i = 0; i < 40; i++) closer(look, 0.2);
	expect(look.near).toBe(1);
	// What hands can reach, a link can carry.
	expect(
		readLink(written({ find: '', family: '', opened: { ...opening('a'), look } })).opened!.look
	).toEqual(look);
});

test('a box that is too wide is drawn in to what one really sees, and never let out', () => {
	const said: Box = { low: [-2, 0, -2], high: [2, 3, 2] };
	const real: Box = { low: [-0.3, 0, -0.5], high: [0.4, 1.1, 0.6] };
	const seen = (turn: number) => {
		const { project } = stand(said, turn, 1);
		const all = [real.low[0], real.high[0]].flatMap((x) =>
			[0, real.high[1]].flatMap((y) => [real.low[2], real.high[2]].map((z) => project([x, y, z])))
		);
		const [across, up] = [all.map(([u]) => u), all.map(([, v]) => v)];
		return { left: Math.min(...across), right: Math.max(...across), top: Math.max(...up) };
	};
	const box = tightened(said, seen(0), seen(90));
	for (const i of [0, 2] as const) {
		expect(box.low[i]).toBeLessThanOrEqual(real.low[i]);
		expect(box.low[i]).toBeGreaterThan(real.low[i] * 1.35);
		expect(box.high[i]).toBeGreaterThanOrEqual(real.high[i]);
		expect(box.high[i]).toBeLessThan(real.high[i] * 1.35);
	}
	expect(box.high[1]).toBeGreaterThanOrEqual(1.1);
	expect(box.high[1]).toBeLessThan(1.5);
	expect(tightened(real, { left: -9, right: 9, top: 9 }, { left: -9, right: 9, top: 9 })).toEqual(
		real
	);
});
