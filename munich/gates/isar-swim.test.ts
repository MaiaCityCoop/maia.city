// Swimming where the walk is: from a towel on the gravel into the water on one's own feet, down
// the river through the rows of boulders without touching them, and out again on the other side of
// the bend, everywhere between the railway and the Reichenbachbrücke.
import { beforeAll, expect, test } from 'bun:test';
import { airFor } from '../engine/air';
import { Swim } from '../engine/guest/swim';
import { newTraveller, type Town, travel } from '../engine/guest/travel';
import { shoreNow } from '../engine/isar/shore';
import { CHANNEL, rowAt } from '../engine/isar/shore/plan';
import { rimAt } from '../engine/isar/shore/rims';
import { onCourse, placeAt } from '../engine/isar/course';
import { glide, stand } from '../engine/move/mover';
import type { Space } from '../engine/move/space';
import { newWish, type Wish } from '../engine/move/wish';
import { DAY, sunAt } from '../engine/sun';
import type { Waters } from '../engine/guest/swim/waters';
import type { Sheet } from '../engine/water/sheet';
import { riverside } from './riverbed';

const DT = 1 / 20;
let space: Space;
let sheet: Sheet;
let waters: Waters;
beforeAll(() => {
	({ space, sheet, waters } = riverside());
}, 60_000);

type Pt = readonly [x: number, z: number];
const towards = (a: Pt, b: Pt) => Math.atan2(b[0] - a[0], -(b[1] - a[1]));
const between = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Somebody on their feet at a place by the river, who can be sent to another. */
function person(from: Pt) {
	const [x, z] = from;
	const t = newTraveller({ x, z, yaw: 0, tilt: 0, zoom: 0 });
	const town: Town = {
		...{ space, offers: [], yards: [] },
		air: airFor('summer', 'clear', 14, sunAt(DAY.summer, 14))
	};
	const swims = new Swim(space, sheet);
	stand(t.m, x, waters.bed.floor(x, 99, z), z, 0);
	glide(t.m, 0.01);
	let time = 0;
	const at = (): Pt => (swims.body ? [swims.body.x, swims.body.z] : [t.m.walker.x, t.m.walker.z]);
	const go = (to: Pt, some: Partial<Wish> = {}) => {
		time += DT;
		const now = swims.body?.yaw ?? t.m.view.yaw;
		const turn = Math.max(Math.min(between(now, towards(at(), to)), 0.12), -0.12);
		const wish = { ...newWish(), ahead: 1, turn, ...some };
		if (swims.step(t, wish, DT, time, town)) return;
		travel(t, swims.wish(t, wish), DT, time, town);
		swims.offers(t, time);
	};
	return { t, swims, go, at };
}

/** The place on the right gravel where the grass begins, and its river metre. */
function towelAt(s: number): Pt {
	const rim = rimAt(shoreNow()!.rims.right, s);
	return placeAt(s, rim - 2);
}

test('from the towel into the river, down through the boulders and out again', () => {
	const told: string[] = [];
	for (const from of [300, 600, 980, 1230, 1440, 1660]) {
		const { swims, go, at } = person(towelAt(from));
		// Through the shallows, and where an island lies before the deep way, over it.
		let [k, far] = [0, from];
		const deep = () => {
			const [s, v] = onCourse(...at())!;
			far = s;
			return !!swims.body && Math.abs(v - rowAt(CHANNEL, s)) < 3;
		};
		for (; k < 120 / DT && !deep(); k++) go(placeAt(far + 6, rowAt(CHANNEL, far + 6)));
		if (!swims.body) {
			told.push(`${from}: never floats, ends at ${onCourse(...at())}`);
			continue;
		}
		// Two hundred metres with the river; the arms only keep one in the deep way.
		let [held, stood] = [0, 0];
		for (k = 0; k < 400 / DT && far < from + 200 && far < 1780; k++) {
			far = onCourse(...at())![0];
			go(placeAt(far + 9, rowAt(CHANNEL, far + 9)), { ahead: 0.6 });
			if (swims.body?.held) held++;
			if (!swims.body) stood++;
		}
		if (far < from + 195 && far < 1775) told.push(`${from}: stops at ${far.toFixed(0)}`);
		if (held * DT > 2) told.push(`${from}: held for ${(held * DT).toFixed(0)} s`);
		if (stood * DT > 4) told.push(`${from}: aground for ${(stood * DT).toFixed(0)} s`);
		let dry = false;
		for (k = 0; k < 180 / DT && !dry; k++) {
			const [x, z] = at();
			go(towelAt(Math.min(onCourse(x, z)![0] + 25, 1850)));
			sheet.read(x, z);
			dry = !swims.on && sheet.here.bed > 0.15;
		}
		if (!dry) told.push(`${from}: no way out, ends at ${onCourse(...at())}`);
	}
	expect(told).toEqual([]);
}, 100_000);
