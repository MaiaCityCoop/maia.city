// Whoever opens the city at Marienplatz neither waits for the ducks of the English Garden nor
// pays for them; whoever comes to the lake finds everything there.
import { describe, expect, test } from 'bun:test';
import { Group, Matrix4, PerspectiveCamera } from 'three';
import { KINDS } from '../engine/lake/life/birds/list';
import { FINENESS, modelOf } from '../engine/lake/life/birds/model';
import { BirdTable, packCorner, readCorner } from '../engine/lake/life/birds/table';
import { awayFrom, nearby } from '../engine/lake/nearby';
import { BOX, LEVEL } from '../engine/lake/place';
import type { Frame, Part } from '../engine/part';
import { Flotilla } from '../engine/play/boats/look/flotilla';

const frameAt = (x: number, y: number, z: number, dt: number): Frame => {
	const camera = new PerspectiveCamera();
	camera.position.set(x, y, z);
	return { camera, dt } as unknown as Frame;
};
const some = (made: string[], name: string): Part => {
	made.push(name);
	const object = new Group();
	object.name = name;
	return { layer: 'map', object, update: () => {}, dispose: () => {} };
};

describe('what only shows from near', () => {
	test('the lake begins at its box', () => {
		expect(awayFrom({ x: 1600, y: LEVEL, z: -2400 })).toBe(0);
		expect(awayFrom({ x: BOX.minX - 300, y: LEVEL + 400, z: -2400 })).toBeCloseTo(500);
		expect(awayFrom({ x: 0, y: 1.7, z: 0 })).toBeGreaterThan(2300);
	});

	test('nothing is made at Marienplatz, not even for a film', () => {
		const made: string[] = [];
		const part = nearby('map', 2200, () => some(made, 'garden'));
		part.update(frameAt(0, 1.7, 0, 0));
		part.update(frameAt(0, 80, 0, 1 / 60));
		expect(made).toEqual([]);
		expect(part.object.children.length).toBe(0);
	});

	test('a cut to the lake has everything in its first picture, a walk gets one after another', () => {
		const made: string[] = [];
		const parts = ['a', 'b', 'c'].map((name) => nearby('map', 800, () => some(made, name)));
		for (const part of parts) part.update(frameAt(BOX.minX - 700, 1.7, -2400, 1 / 60));
		expect(made.length).toBeLessThan(2);
		for (const part of parts) part.update(frameAt(BOX.minX - 10, 1.7, -2400, 0));
		expect(made).toEqual(['a', 'b', 'c']);
		expect(parts.map((p) => p.object.name)).toEqual(['a', 'b', 'c']);
	});

	test('the way there is long enough to do the work bit by bit', () => {
		const made: string[] = [];
		const jobs = () => ['a', 'b', 'c'].map((name) => () => void made.push(name));
		const part = nearby('map', 800, () => some(made, 'whole'), jobs);
		for (let i = 0; i < 40; i++) part.update(frameAt(BOX.minX - 700, 1.7, -2400, 1 / 60));
		expect(made).toEqual(['a', 'b', 'c', 'whole']);
		// Who is there at once waits for the whole, which does what is left undone itself.
		made.length = 0;
		const sudden = nearby('map', 800, () => some(made, 'whole'), jobs);
		sudden.update(frameAt(1600, LEVEL + 2, -2400, 0));
		expect(made).toEqual(['whole']);
	});

	test('a broken part is left out and not tried again', () => {
		let tries = 0;
		const part = nearby('map', 800, () => {
			tries++;
			throw new Error('meant to fail');
		});
		const { error } = console;
		console.error = () => {};
		for (let i = 0; i < 3; i++) part.update(frameAt(1600, LEVEL + 2, -2400, 0));
		console.error = error;
		expect(tries).toBe(1);
	});
});

test('the table of birds is small, and what is read from it is what was put in', () => {
	const table = new BirdTable();
	const tints: number[] = [];
	const worst = Array<number>(12).fill(0);
	for (const kind of KINDS)
		for (const fine of FINENESS) {
			const { data } = modelOf(kind, fine);
			table.add(data);
			for (let i = 0; i < data.length / 12; i += 7) {
				const back = readCorner(packCorner(data, i, tints), tints);
				for (let k = 0; k < 12; k++)
					worst[k] = Math.max(worst[k]!, Math.abs(back[k]! - data[i * 12 + k]!));
			}
		}
	const all = table.texture().image.data as Uint32Array;
	// Every corner stands there once; which one comes when is written behind them all.
	expect(all.byteLength).toBeLessThan(3.5e6);
	const { data } = modelOf(KINDS[0]!, FINENESS[0]!);
	for (let i = 0; i < data.length / 12; i += 11) {
		const at = all[table.before * 4 + i]! * 4;
		expect(Array.from(all.subarray(at, at + 4))).toEqual(
			packCorner(data, i, table.tints).map((v) => v >>> 0)
		);
	}
	// A twentieth of a millimetre, an eighth of a feather's point, and names not at all.
	expect(Math.max(...worst.slice(0, 3))).toBeLessThan(5e-5);
	expect(Math.max(...worst.slice(4, 6))).toBeLessThan(2e-4);
	expect(Math.max(worst[6]!, worst[7]!, worst[8]!, worst[10]!)).toBe(0);
	expect(Math.max(worst[9]!, worst[11]!)).toBeLessThan(0.01);
});

test('a far boat is drawn but casts no shadow, and is there again after the shadows', () => {
	const flotilla = new Flotilla(3, 2);
	const boats = [flotilla.add('row'), flotilla.add('row'), flotilla.add('oar')];
	const far = [12, 200, 40];
	boats.forEach((id, i) => flotilla.put(id, new Matrix4(), far[i]!));
	expect(flotilla.seen()).toEqual({ drawn: 3, shaded: 1 });
	flotilla.put(boats[1]!, new Matrix4(), 20);
	flotilla.put(boats[2]!, new Matrix4(), 5000);
	expect(flotilla.seen()).toEqual({ drawn: 2, shaded: 2 });
	flotilla.dispose();
});
