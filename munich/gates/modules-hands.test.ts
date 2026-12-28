// What the door has for games one plays with the hands: things that stand in the way, a mouse or a
// thumb that points at something, a bend down to it, and a thing that goes from the ground into a
// hand without a jump.
import { expect, test } from 'bun:test';
import { Matrix4, Vector3 } from 'three';
import { Space } from '../engine/move/space';
import { CLIPS, OPS, PIECES, PLAYER, STEP, WHEN } from '../modules/door/contract';
import { Porter } from '../modules/door/porter';
import { direct, SIZE, step } from '../modules/hostile/bench';
import { aimAt } from '../modules/play/aim';
import { Firm } from '../modules/play/firm';
import { shapeData } from '../modules/draw/build';
import { poseAt } from '../modules/draw/poses';
import { NUMBERS } from '../modules/draw/reel';
import '../engine/solid/register';

const row = (op: keyof typeof OPS, ...n: number[]) => Float64Array.from([OPS[op], n.length, ...n]);

test('nobody walks through what a game calls solid, and only as long as it says so', () => {
	const porter = new Porter('play', SIZE);
	const post = [0, 1, 1, 0, -1, 0, 0.3, 0.8, 0.3, 0, 0.4, 0, 0, 0, 0, 0];
	expect(porter.pass(row('shape', ...post), true).broken).toBe(0);
	expect(porter.pass(row('thing', 4, 0, -1)).broken).toBe(0);
	expect(porter.pass(row('solid', 0, 4, 0.2, 0.8)).broken).toBe(0);
	// Neither for a thing that is not there, nor as big as a house.
	for (const wrong of [
		[0, 5, 0.2, 0.8],
		[0, 4, 9, 0.8],
		[0, 4, 0.2, 90],
		[2, 4, 0.2, 0.8]
	])
		expect([wrong, porter.pass(row('solid', ...wrong)).broken]).toEqual([wrong, 1]);

	const space = new Space(() => 7, []);
	const firm = new Firm();
	firm.set(Float64Array.from([0, 4, 0.2, 0.8]));
	const [where, spot] = [new Matrix4().makeRotationY(-0.8).setPosition(100, 7, 50), new Vector3()];
	const things = { things: { at: () => spot.set(1, 0, 0) } } as never;
	const free = () => {
		space.crowded = 0;
		const { x, z } = new Vector3(1, 0, 0).applyMatrix4(where);
		firm.crowd(space, x, z, 4, where, things);
		return [space.free(x, 7, z, 0.28, 1.8), space.free(x + 0.9, 7, z, 0.28, 1.8)];
	};
	expect(free()).toEqual([false, true]);
	firm.set(Float64Array.from([0, 4, 0, 0]));
	expect(free()).toEqual([true, true]);
});

test('a click in the picture is the way from the eye through that pixel', () => {
	const screen = { clientWidth: 1600, clientHeight: 900 };
	const cam = { yaw: 0.7, pitch: -0.3, fov: 60 };
	const middle = aimAt(cam, { x: 800, y: 450 }, screen);
	expect([middle.yaw, middle.pitch].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([0.7, -0.3]);
	// Half the lens over the middle, whatever way one looks.
	expect(aimAt(cam, { x: 800, y: 0 }, screen).pitch).toBeCloseTo(-0.3 + Math.PI / 6, 5);
	const right = aimAt({ ...cam, pitch: 0 }, { x: 1600, y: 450 }, screen);
	expect(right.yaw).toBeCloseTo(0.7 + Math.atan(Math.tan(Math.PI / 6) * (16 / 9)), 5);
	expect(right.pitch).toBeCloseTo(0, 6);
});

test('a script hears where somebody points, once, and nothing when nobody does', async () => {
	const runner = await direct(
		`play({ step([one]) { city.score(one.points ? Math.round(one.points.yaw * 100) : 0,
			one.points ? Math.round(-one.points.pitch * 100) : 0) } })`
	);
	const says = (...aim: number[]) => {
		const m = step(0);
		m.set(aim, STEP + PLAYER - 3);
		return [...runner.step(m)].slice(2);
	};
	expect(says(1, 0.5, -0.25)).toEqual([50, 25]);
	expect(says(0, 0, 0)).toEqual([0, 0]);
});

test('whoever reaches down has both hands there when the door says so', () => {
	expect(CLIPS).toContain('reach');
	const [now, first] = [new Float64Array(NUMBERS), new Float64Array(NUMBERS)];
	poseAt('stand', 0, first);
	poseAt('reach', WHEN.reach, now);
	const [left, right] = [[...now.subarray(6, 9)], [...now.subarray(9, 12)]] as [number[], number[]];
	for (const [hand, side] of [
		[right, 1],
		[left, -1]
	] as const) {
		expect(hand[0]! * side).toBeGreaterThan(0.05);
		expect(hand[1]!).toBeCloseTo(0.5, 1);
		expect(hand[2]!).toBeCloseTo(-0.46, 1);
	}
	expect(first[7]!).toBeGreaterThan(0.6);
});

test('the broken edges of a box look outwards like its faces, or one would see through them', () => {
	for (const kind of ['box', 'cylinder', 'ball'] as const) {
		const piece = [PIECES.indexOf(kind), 0, -1, 0.05, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0];
		const data = shapeData(Float64Array.from([0, 1, ...piece]));
		let inward = 0;
		for (let i = 0; i < data.length; i += 24) {
			const [a, b, c] = [0, 8, 16].map((k) => new Vector3(...data.subarray(i + k, i + k + 3))) as [
				Vector3,
				Vector3,
				Vector3
			];
			const way = b.clone().sub(a).cross(c.clone().sub(a));
			if (way.length() > 1e-9 && way.dot(a.add(b).add(c)) < 0) inward++;
		}
		expect([kind, inward]).toEqual([kind, 0]);
	}
});
