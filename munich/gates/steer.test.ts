// Holds that one steers a vehicle with the fingers as one walks: the stick is gas and brake, and a
// finger anywhere on the picture says where to go. With keys all stays as it was.
import { describe, expect, test } from 'bun:test';
import { airFor } from '../engine/air';
import { board, rideOn } from '../engine/guest/aboard';
import { OwnBoats } from '../engine/guest/kinds/water/own';
import { drive, parked } from '../engine/move/drive';
import { byThumb } from '../engine/move/lead';
import type { MakeName } from '../engine/move/makes';
import { Space } from '../engine/move/space';
import { newCam, newWish } from '../engine/move/wish';
import { BERTHS } from '../engine/play/boats/lake/berths';
import { Boating } from '../engine/play/boats/ride/boating';
import { DAY, sunAt } from '../engine/sun';
import '../engine/solid/register';

const flat = new Space(() => 0, [], undefined, []);
const sky = airFor('summer', 'clear', 12, sunAt(DAY.summer, 12));
const DT = 1 / 60;
const RIGHT = Math.PI / 2;

/** Drives up to speed, then a finger asks for a turn; tells where it all points, second by second. */
function driven(make: MakeName, asked: number, stick = { side: 0, ahead: 1 }) {
	const w = parked(make, 0, 0, 0, flat);
	const wish = { ...newWish(), ...stick, leads: true };
	for (let i = 0; i < 300; i++) drive(w, wish, DT, flat, sky);
	const before = { yaw: w.yaw, look: w.look };
	const seen: { yaw: number; eye: number }[] = [];
	for (let i = 0; i < 720; i++) {
		wish.turn = i < 30 ? asked / 30 : 0;
		drive(w, wish, DT, flat, sky);
		seen.push({ yaw: w.yaw - before.yaw, eye: w.yaw + w.look - before.yaw - before.look });
	}
	return { w, seen, before };
}

describe('a vehicle under two thumbs', () => {
	test.each(['compact', 'van', 'bus', 'bike', 'motorcycle'] as const)(
		'%s comes round to where one looks, and the eye stays there',
		(make) => {
			for (const asked of [RIGHT, -RIGHT, 0.2]) {
				const { seen } = driven(make, asked);
				const last = seen.at(-1)!;
				expect(Math.abs(last.yaw - asked)).toBeLessThan(0.03);
				// The picture does not swim about while the vehicle turns under it.
				for (const { eye } of seen.slice(30)) expect(Math.abs(eye - asked)).toBeLessThan(0.02);
				// It does not swing past by more than a hand at the wheel would.
				const past = Math.max(...seen.map(({ yaw }) => (yaw - asked) * Math.sign(asked)));
				expect(past).toBeLessThan(0.06);
			}
		}
	);

	test('a small turn is there within two seconds in a car', () => {
		const { seen } = driven('compact', 0.3);
		expect(Math.abs(seen[150]!.yaw - 0.3)).toBeLessThan(0.05);
	});

	test('a thumb that slips to the side while it gives gas does not steer', () => {
		expect([byThumb(0.5), byThumb(-0.5), byThumb(1), byThumb(-1)]).toEqual([0, 0, 1, -1]);
		const { w, before } = driven('compact', 0, { side: 0.45, ahead: 0.89 });
		expect(Math.abs(w.yaw)).toBeLessThan(0.01);
		expect(before.look).toBeCloseTo(0, 2);
		// All the way over it still does, for whoever drives with one hand.
		expect(driven('compact', 0, { side: 1, ahead: 0.4 }).w.yaw).toBeGreaterThan(1);
	});

	test('standing still one only looks round', () => {
		const w = parked('compact', 0, 0, 0, flat);
		const wish = { ...newWish(), leads: true, turn: 0.02 };
		for (let i = 0; i < 60; i++) drive(w, wish, DT, flat, sky);
		wish.turn = 0;
		for (let i = 0; i < 120; i++) drive(w, wish, DT, flat, sky);
		expect([w.yaw, w.x, w.z]).toEqual([0, 0, 0]);
		expect(w.look).toBeCloseTo(1.2, 5);
	});

	test('with keys a look to the side turns nothing, and comes back to the road', () => {
		const w = parked('compact', 0, 0, 0, flat);
		const wish = { ...newWish(), ahead: 1 };
		for (let i = 0; i < 600; i++) {
			wish.turn = i > 200 && i < 230 ? 0.03 : 0;
			drive(w, wish, DT, flat, sky);
		}
		expect(Math.abs(w.yaw)).toBeLessThan(1e-9);
		expect(Math.abs(w.look)).toBeLessThan(0.05);
	});
});

describe('a boat under two thumbs', () => {
	test.each(['row', 'pedal'] as const)('%s: the bow follows the finger', (kind) => {
		const berth = BERTHS.findIndex((b) => b.kind === kind);
		const boats = new OwnBoats(new Boating(), BERTHS, () => false);
		const mine = boats.boats.find((b) => b.berthNo === berth)!;
		const p = board(mine, 0, 0, newCam(), 0);
		p.climb = null;
		mine.tell('in', 0);
		const craft = boats.boating.craft!;
		// Out on the open water, where nothing is in the way.
		Object.assign(craft, { x: 1537, z: -2448, yaw: 0 });
		boats.wind.x = boats.wind.z = 0;
		const wish = { ...newWish(), ahead: 1, leads: true };
		const eyes: number[] = [];
		for (let i = 1; i < 60 * 40; i++) {
			wish.turn = i > 300 && i <= 330 ? RIGHT / 30 : 0;
			rideOn(p, wish, DT, i * DT);
			if (i > 330) eyes.push(craft.yaw + p.yaw);
		}
		expect(Math.abs(craft.yaw - RIGHT)).toBeLessThan(0.15);
		expect(Math.max(...eyes) - Math.min(...eyes)).toBeLessThan(0.1);
	});
});
