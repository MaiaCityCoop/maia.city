// How the players move between a stroll and a sprint: from a little over two metres a second on
// they run, with both feet in the air for a moment, elbows bent and a knee that gives under the
// weight; nobody walks like in a walking race, and nobody falls from the one gait into the other.
import { describe, expect, test } from 'bun:test';
import { Body, gait } from '../engine/stadium/match/body/gait';
import { type P3, Pose, Rig } from '../engine/stadium/match/body/rig';
import { stepsOf } from '../engine/stadium/match/body/steps';
import { played } from '../engine/stadium/match/play/tape';
import { B } from '../engine/people/motion/bones';

const tape = played();
const work = stepsOf(tape);
let made = work.next();
while (!made.done) made = work.next();
const steps = made.value;
const body = new Body(tape, steps);
const [pose, rig] = [new Pose(), new Rig()];
const spot = (bone: number, rest: P3): P3 => body.world(rig.point(bone, rest), [0, 0, 0]);
function stand(id: number, second: number): void {
	body.set(id, second, 1);
	gait(body, pose);
	rig.solve(pose);
}
/** Degrees between the two limbs that meet at a joint: 180 is a straight one. */
function angle(a: P3, joint: P3, c: P3): number {
	const [u, v] = [a, c].map((p) => p.map((x, i) => x - joint[i]!)) as [number[], number[]];
	const dot = u.reduce((sum, x, i) => sum + x * v[i]!, 0);
	return (Math.acos(dot / Math.hypot(...u) / Math.hypot(...v)) * 180) / Math.PI;
}

/** Moments in which somebody has kept about the same speed for a second and goes straight on. */
function* going(from: number, to: number, most: number): Generator<[id: number, second: number]> {
	for (let id = 1; id < 22; id++) {
		if (id === 11) continue;
		let many = 0;
		for (let s = 40; s < 2600 && many < most; s += 2.3) {
			let steady = true;
			for (let k = -2; k <= 3 && steady; k++) {
				body.set(id, s + k * 0.2, 1);
				const { vx, vz, fx, fz } = body.at;
				steady = body.speed > from && body.speed < to && vx * fx + vz * fz > 0.9 * body.speed;
			}
			if (!steady) continue;
			many++;
			yield [id, s];
		}
	}
}

/** One round of two steps, looked at sixty times a second. */
function round(id: number, second: number) {
	const from = steps.phaseAt(id, second);
	let [air, both, all, elbow, knee] = [0, 0, 0, 0, 180];
	for (let k = 0; k < 120; k++) {
		const s = second + k / 60;
		if (steps.phaseAt(id, s) > from + 1) break;
		stand(id, s);
		const down = ([-0.092, 0.092] as const).map((x) => {
			const foot = x < 0 ? B.footL! : B.footR!;
			return Math.min(spot(foot, [x, 0.012, 0.05])[1], spot(foot, [x, 0.012, -0.12])[1]) < 0.03;
		});
		all++;
		if (!down[0] && !down[1]) air++;
		if (down[0] && down[1]) both++;
		elbow += angle(
			spot(B.upperR!, [0.194, 1.42, 0]),
			spot(B.foreR!, [0.194, 1.13, 0.01]),
			spot(B.foreR!, [0.194, 0.89, 0])
		);
		if (down[1])
			knee = Math.min(
				knee,
				angle(
					spot(B.thighR!, [0.09, 0.92, 0]),
					spot(B.shinR!, [0.09, 0.5, 0]),
					spot(B.shinR!, [0.09, 0.09, 0])
				)
			);
	}
	return { air: air / all, both: both / all, elbow: elbow / all, knee };
}
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

describe('the gait of the players', () => {
	test('at two and a half metres a second they run: both feet leave the ground', () => {
		const all = [...going(2.4, 3.4, 4)].map(([id, s]) => round(id, s));
		expect(all.length).toBeGreaterThan(8);
		expect(mean(all.map((r) => r.air))).toBeGreaterThan(0.1);
		expect(mean(all.map((r) => r.both))).toBeLessThan(0.04);
		// Upper arm and forearm at a right angle, give or take; the knee gives under the weight.
		expect(mean(all.map((r) => r.elbow))).toBeGreaterThan(70);
		expect(mean(all.map((r) => r.elbow))).toBeLessThan(110);
		expect(mean(all.map((r) => r.knee))).toBeLessThan(155);
	});
	test('at a stroll one foot is always on the ground, and the arms hang', () => {
		const all = [...going(0.7, 1.7, 4)].map(([id, s]) => round(id, s));
		expect(all.length).toBeGreaterThan(8);
		expect(mean(all.map((r) => r.air))).toBeLessThan(0.05);
		expect(mean(all.map((r) => r.elbow))).toBeGreaterThan(130);
	});
	test('it takes half a second and more to go over from walking to running', () => {
		let least = 9;
		for (const jog of steps.jog)
			for (let i = 0; i < jog.length; i++) {
				if (jog[i]! > 0.05) continue;
				let k = i;
				while (k < jog.length && k < i + 10 && jog[k]! < 0.95) k++;
				if (jog[k]! >= 0.95) least = Math.min(least, (k - i) / 5);
			}
		expect(least).toBeGreaterThanOrEqual(0.5);
	});
});
