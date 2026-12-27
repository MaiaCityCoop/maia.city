import { describe, expect, test } from 'bun:test';
import { Line3, Vector3 } from 'three';
import { aboard } from '../engine/under/folk/riders';
import { ARMS, hasBag } from '../engine/move/crew';
import { HELD_UP } from '../engine/move/crew/grip';
import { aboardPoses, DOES, palmAtPole } from '../engine/move/crew/poses';
import { BUS_CABIN, TRAM_CABINS } from '../engine/move/cabins';
import { bodyOf, type Fellow, halfOf, standOf } from '../engine/move/crew/who';
import { placed } from '../engine/move/fellows';
import type { Ride } from '../engine/move/ride';
import { B, JOINT } from '../engine/people/motion/bones';
import { CLIPS, HOLDS, WIDTH } from '../engine/people/motion/clips';
import { chance } from '../engine/people/random';
import { lookOf } from '../engine/people/wardrobe';

const { head, power, middle, tail } = TRAM_CABINS;
const rides: Pick<Ride, 'id' | 'kind' | 'cabins'>[] = Array.from({ length: 24 }, (_, i) =>
	i % 2
		? { id: `bus-${i}`, kind: 'bus' as const, cabins: [BUS_CABIN] }
		: { id: `tram-${i}`, kind: 'tram' as const, cabins: [head, power, middle, tail] }
);
const cars: Fellow[][] = [
	...rides.flatMap((ride) => ride.cabins.map((_, k) => placed(ride, k, 3))),
	...[0, 1, 2, 3].map((n) => aboard('s-middle', n))
].map((list) => list.filter((f) => f !== null));

const table = aboardPoses();
/** A point of the standing body after one bone of a row of the table has moved it. */
function by(row: number, bone: number, { x, y, z }: Vector3): Vector3 {
	const e = table.subarray((row * WIDTH + bone * 3) * 4);
	const at = (r: number) => e[r * 4]! * x + e[r * 4 + 1]! * y + e[r * 4 + 2]! * z + e[r * 4 + 3]!;
	return new Vector3(at(0), at(1), at(2));
}
const SIDES = [
	[B.upperL, B.foreL, JOINT.upperL, JOINT.foreL, JOINT.handL],
	[B.upperR, B.foreR, JOINT.upperR, JOINT.foreR, JOINT.handR]
] as const;

/** Shoulder, elbow and wrist of both arms where they are in the car at a second. */
function armsOf(f: Fellow, time: number): Vector3[][] {
	const { girth, scale, build } = lookOf(f.person, 'summer');
	const clip = CLIPS[f.does]!;
	const phase = time / clip.round + chance(f.person.seed, 30);
	const rowIn = ({ row, poses }: { row: number; poses: number }, p: number) =>
		row + (Math.floor(p * poses) % poses);
	const body = rowIn(clip, phase);
	const at = standOf(f, 0);
	const [c, s] = [Math.cos(at.heading), Math.sin(at.heading)];
	return SIDES.map(([upper, fore, ...joints], side) => {
		const own = side ? f.rightArm : f.leftArm;
		return joints.map((joint, i) => {
			const [x, y, z] = joint;
			const wide = girth * (1 + 0.024 * (build?.shoulders ?? 0));
			const out = Math.sign(x) * (JOINT.upperR[0] * wide + Math.abs(x) - JOINT.upperR[0]);
			const rest = new Vector3(out, y, z);
			const bone = i === 2 ? fore : upper;
			const p =
				own < 0
					? by(body, bone, rest)
					: by(body, B.chest, by(rowIn(HOLDS[own]!, phase), bone, rest));
			p.multiplyScalar(scale);
			return new Vector3(at.x + c * p.x - s * p.z, at.y + p.y, at.z + s * p.x + c * p.z);
		});
	});
}
/** Metres between the bones of two arms, looked at every tenth of their length. */
function between(a: Vector3[], b: Vector3[]): number {
	const along = (arm: Vector3[]) =>
		Array.from({ length: 21 }, (_, i) => {
			const k = Math.min(Math.floor(i / 10), 1);
			return arm[k]!.clone().lerp(arm[k + 1]!, i / 10 - k);
		});
	const other = along(b);
	return Math.min(...along(a).map((p) => Math.min(...other.map((q) => p.distanceTo(q)))));
}
const pairs = cars.flatMap((list) =>
	list.flatMap((a) => {
		const sits = (f: Fellow) => !f.stands && !f.drives && f.lap === undefined;
		const next = (f: Fellow) =>
			sits(f) &&
			Math.abs(f.ahead - a.ahead) < 0.1 &&
			Math.abs(f.left - a.left) < 0.5 &&
			Math.abs(f.left) < Math.abs(a.left);
		const b = sits(a) ? list.find(next) : undefined;
		return b ? [[a, b] as const] : [];
	})
);

describe('people aboard keep out of each other', () => {
	test('two side by side have no arm in the other one', () => {
		expect(pairs.length).toBeGreaterThan(60);
		let near = 0;
		for (const [a, b] of pairs)
			for (const time of [0, 3, 7]) {
				const [one, two] = [armsOf(a, time), armsOf(b, time)];
				const far = Math.min(...one.flatMap((p) => two.map((q) => between(p, q))));
				// An arm in a sleeve is nine centimetres thick, and cloth gives way.
				expect(far, `${a.person.seed} ${b.person.seed}`).toBeGreaterThan(0.055);
				if (far < 0.085) near++;
			}
		expect(near / (pairs.length * 3)).toBeLessThan(0.08);
	});

	test('they stay on their cushions, and out of the wall', () => {
		for (const [a, b] of pairs) {
			for (const f of [a, b]) expect(Math.abs(f.aside ?? 0)).toBeLessThan(0.07);
			// Outwards, each to their own side.
			expect(Math.abs(a.left + a.aside!)).toBeGreaterThanOrEqual(Math.abs(a.left));
			expect(Math.abs(b.left + b.aside!)).toBeLessThan(Math.abs(b.left));
			expect(Math.abs(a.aside!) + Math.min(halfOf(a), 0.31)).toBeLessThan(0.3101);
		}
	});

	test('hands of whoever sits lie on their thighs or on a bag, not in the air', () => {
		for (const name of ['sit', 'left'] as const) {
			// The left hand: the right one talks along, on whichever side it is not needed.
			const { row } = CLIPS[DOES[name]]!;
			const palm = by(row, B.handL, new Vector3(-0.177, 0.81, 0));
			const [hip, knee] = [JOINT.thighL, JOINT.shinL].map(([x, y, z]) =>
				by(row, B.thighL, new Vector3(x, y, z))
			) as [Vector3, Vector3];
			const near = new Line3(hip, knee).closestPointToPoint(palm, true, new Vector3());
			// A thigh is about eight centimetres thick from its middle, a hand three.
			expect(palm.distanceTo(near), name).toBeLessThan(0.14);
		}
		for (const f of cars.flat())
			if (f.leftArm === ARMS.lap && !f.stands && !f.holds && !f.drives)
				expect(hasBag(f.person), `${f.person.seed}`).toBe(true);
	});

	test('a hand at a pole is clear of the box with the button', () => {
		// As room/doors.ts hangs it: twelve centimetres high, its middle 1.2 m over the floor.
		const box = { from: 1.14, to: 1.26 };
		let held = 0;
		expect(Math.abs(palmAtPole(true).y - HELD_UP)).toBeLessThan(0.01);
		for (const f of cars.flat()) {
			const right = f.rightArm === ARMS.pole;
			if (!right && f.leftArm !== ARMS.pole) continue;
			const at = palmAtPole(right).y * bodyOf(f).scale;
			expect(at - 0.05 > box.to || at + 0.05 < box.from).toBe(true);
			held++;
		}
		expect(held).toBeGreaterThan(20);
	});
});
