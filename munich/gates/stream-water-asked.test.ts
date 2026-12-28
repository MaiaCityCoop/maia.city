// Much is asked about the rivers by those who are not at the river: bridges are put up before any
// water is there, ropes are tied over weirs far away, and the southern walk is laid along three
// kilometres at once. What they hear out of the tiles is what the whole map says.
import { expect, test } from 'bun:test';
import { WEIRS, ropeOf } from '../engine/guest/swim/weirs';
import { COURSE, placeAt, STEP } from '../engine/isar/course';
import { ASIDE } from '../engine/isar/floor';
import { shoreNow } from '../engine/isar/shore';
import { BRIDGES } from '../engine/riverside/bridges';
import { siteOf } from '../engine/riverside/bridges/raise';
import { bareOf } from '../engine/riverside/decks';
import { whenWet } from '../engine/riverside/wet';
import { earlyAt } from '../engine/stream/water/early';
import { alongOf, cornerIn, toldOf } from '../engine/stream/water/pour';
import { riverOf, WITHIN } from '../engine/stream/water/walk';
import { answers } from '../engine/water/answer';
import { TILE } from '../engine/water/file';
import { answer } from '../engine/water/surface';
import { calm } from '../engine/water/tide';
import { wakes } from '../engine/water/wakes';
import { away } from '../engine/isar/course';
import { whole } from './stream-ground/map';
import { said, sheet, tile } from './stream-water/map';

test('bridges and ropes hear of the river before it has come', () => {
	const height = bareOf(whole().height);
	const asked = () => ({
		levels: BRIDGES.map((bridge) => siteOf(bridge, height).water),
		ropes: WEIRS.map((weir) => ropeOf(weir)),
		wet: (() => {
			let twice = 0;
			whenWet(() => twice++)();
			return twice;
		})()
	});
	answer(answers(sheet(), calm(), wakes));
	const now = asked();
	answer(earlyAt(said().early));
	const early = asked();
	answer(null);
	const dry = asked();
	expect(early.wet).toBe(now.wet);
	const off = early.levels.map((v, i) => Math.abs(v - now.levels[i]!));
	expect(Math.max(...off)).toBeLessThan(0.0021);
	expect(dry.levels.some((v, i) => Math.abs(v - now.levels[i]!) > 0.1)).toBeTrue();
	expect(now.ropes.filter(Boolean).length).toBeGreaterThan(3);
	const flat = (all: typeof now.ropes) =>
		all.map((it) => it && [...it.a, ...it.b, ...it.up, it.long, it.holds].map((v) => v.toFixed(2)));
	expect(flat(early.ropes)).toEqual(flat(now.ropes));
	console.log('places kept', said().early.told.length / 2);
}, 120_000);

test('the walk hears of its river what the whole map says', () => {
	const { frame, tiles, rings, rims } = said();
	const near = (t: number) => {
		const [x, z] = cornerIn(frame)(t);
		return away(x + TILE / 2, z + TILE / 2) < WITHIN;
	};
	const along = alongOf(
		tiles.map(({ id }) => toldOf(tile(id))),
		near
	);
	const own = riverOf(structuredClone(along), frame, rings, whole().height);
	const all = sheet();
	let [wet, wrong] = [0, 0];
	for (let i = 0; i < COURSE.length; i += 3)
		for (let v = -ASIDE; v <= ASIDE; v += 1.7) {
			const [x, z] = placeAt(i * STEP, v);
			const [a, b] = [own.read(x, z), all.read(x, z)];
			if (a !== b) wrong++;
			if (!a || !b) continue;
			wet++;
			for (const name of ['level', 'bed', 'edge'] as const)
				if (Math.abs(own.here[name] - all.here[name]) > 0.0016) wrong++;
			if (Math.abs(own.here.swing - all.here.swing) > 0.026) wrong++;
			if (Math.abs(own.bankOf(x, z) - all.bankOf(x, z)) > 0.026) wrong++;
		}
	expect(wet).toBeGreaterThan(5000);
	expect(wrong).toBe(0);
	const told = shoreNow()!.rims;
	expect([...rims.right]).toEqual([...told.right]);
	expect([...rims.left]).toEqual([...told.left]);
	const bytes = Object.values(along.layers).reduce((sum, it) => sum + it.bytes, 0);
	console.log('squares by the walk', along.at.length, 'folded', (bytes / 1e6).toFixed(2), 'MB');
}, 120_000);
