// What the crowd of the derby must never do, and how it comes and goes: nobody stretches one arm
// up with an open hand, and nobody appears or vanishes in thousands.
import { describe, expect, test } from 'bun:test';
import { Vector3 } from 'three';
import { B, JOINT, moved } from '../engine/people/motion/bones';
import { CLIPS, poseOf } from '../engine/stadium/crowd/clips';
import { gather } from '../engine/stadium/crowd/folk';
import { Table } from '../engine/stadium/crowd/table';
import { goings, Walkers } from '../engine/stadium/crowd/walkers';
import { AWAY, crowdSecond, DOORS, fullAt, fullOf } from '../engine/stadium/crowd/when';
import { END } from '../engine/stadium/match/clock';

const PHASES = Array.from({ length: 24 }, (_, i) => i / 24);
/** Shoulder, elbow and palm of an arm, side 1 the right one. */
const arm = (name: string, phase: number, side: 1 | -1) => {
	const bones = poseOf(name, phase);
	const [upper, fore, hand] =
		side > 0 ? [B.upperR, B.foreR, B.handR] : [B.upperL, B.foreL, B.handL];
	const [s, e] = side > 0 ? [JOINT.upperR, JOINT.foreR] : [JOINT.upperL, JOINT.foreL];
	return {
		shoulder: moved(bones[upper]!, s),
		elbow: moved(bones[fore]!, e),
		palm: moved(bones[hand]!, [side * 0.182, 0.79, -0.03])
	};
};
type Arm = ReturnType<typeof arm>;
/** Degrees between the arm as a whole and straight down. */
const raised = ({ shoulder, palm }: Arm) => {
	const v = palm.clone().sub(shoulder);
	return (v.angleTo(new Vector3(0, -1, 0)) * 180) / Math.PI;
};
/** How straight an elbow is: 180 is a stretched arm. */
const straight = ({ shoulder, elbow, palm }: Arm) =>
	(shoulder.clone().sub(elbow).angleTo(palm.clone().sub(elbow)) * 180) / Math.PI;

describe('nobody salutes', () => {
	test('one arm never goes up alone with nothing in the hand', () => {
		const wrong: string[] = [];
		for (const { name } of CLIPS) {
			// A phone, a cup, a stick and a pole are held; the hands are fists round them.
			if (/film|drink|Drink|Phone|carry|drum|pole/.test(name)) continue;
			for (const phase of PHASES) {
				const [r, l] = [arm(name, phase, 1), arm(name, phase, -1)];
				const [high, low] = [raised(r), raised(l)].sort((a, b) => b - a) as [number, number];
				if (high > 70 && low < 60)
					wrong.push(`${name} ${phase.toFixed(2)}: ${high | 0} and ${low | 0}`);
			}
		}
		expect(wrong).toEqual([]);
	});
	test('both arms of whoever sings go up together, elbows bent, apart from each other', () => {
		for (const phase of PHASES) {
			const [r, l] = [arm('sing', phase, 1), arm('sing', phase, -1)];
			expect(Math.abs(raised(r) - raised(l))).toBeLessThan(25);
			for (const a of [r, l]) expect(straight(a)).toBeLessThan(160);
			expect(r.palm.x - l.palm.x).toBeGreaterThan(0.45);
		}
	});
});

describe('they come and go', () => {
	test('the stands never gain or lose more than sixteen people in a second', () => {
		const people = 16_500;
		let most = 0;
		for (let s = 12 * 3600; s < 17 * 3600; s++) {
			const at = (t: number) => fullOf(Math.floor(t / 3600), t % 3600) * people;
			most = Math.max(most, Math.abs(at(s + 1) - at(s)));
		}
		expect(most).toBeLessThan(16);
	});
	test('they come for more than an hour and need a quarter of an hour to leave', () => {
		expect(fullAt(DOORS)).toBeLessThan(0.001);
		expect(fullAt(END + 180)).toBeGreaterThan(0.65);
		expect(fullAt(END + 600)).toBeGreaterThan(0.2);
		expect(fullAt(AWAY)).toBeLessThan(0.001);
		expect(AWAY - END).toBeGreaterThan(1000);
		expect(crowdSecond(12.75, 1)).toBe(DOORS + 1);
		expect(crowdSecond(16, 0)).toBe(7200);
		expect(crowdSecond(12, 0)).toBeNull();
		expect(crowdSecond(17, 0)).toBeNull();
	});
	test('most of those who leave are seen walking out', () => {
		const table = new Table(gather());
		table.rows.fill(1);
		const walkers = new Walkers(table);
		walkers.update(END + 500, true);
		expect(walkers.on.length).toBeGreaterThan(450);
		expect(goings(END + 500)!.going).toBe('out');
	});
	test('nobody who walks appears from nowhere: each begins at a gate or at a place', () => {
		const folk = gather();
		const table = new Table(folk);
		folk.list.forEach((_, i) => (table.rows[Table.at(i) + 8] = 1));
		const walkers = new Walkers(table);
		for (const from of [-45, 2700 + 14, 3600 + 89, END + 19]) {
			walkers.update(from, true);
			const before = walkers.on.length;
			walkers.update(from + 2, true);
			expect(Math.abs(walkers.on.length - before)).toBeLessThan(45);
		}
	});
});
