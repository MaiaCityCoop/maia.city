// The other people in the river: only where one may bathe, on the bed or on the water, never at a
// weir, in town, or inside of anything.
import { beforeAll, expect, test } from 'bun:test';
import { bather, BUILDS } from '../engine/guest/swim/others/bodies';
import { driftAt, type Site, siteIn, SQUARE } from '../engine/guest/swim/others/sites';
import type { Waters } from '../engine/guest/swim/waters';
import { behindRope } from '../engine/guest/swim/weirs';
import { inLake } from '../engine/lake/seam';
import { waterAt } from '../engine/water/surface';
import { riverside } from './riverbed';

let waters: Waters;
const sites: Site[] = [];

beforeAll(() => {
	waters = riverside().waters;
	for (let r = -115; r < 105; r++)
		for (let c = -128; c < 128; c++) {
			const site = siteIn(waters, c, r);
			if (site) sites.push(site);
		}
}, 60_000);

test('some stand, some wade, some drift and some swim, the same ones on every visit', () => {
	const count = (kind: string) => sites.filter((s) => s.kind === kind).length;
	for (const kind of ['stands', 'wades', 'drifts', 'swims']) expect(count(kind)).toBeGreaterThan(8);
	const { x, z, seed } = sites[7]!;
	const again = siteIn(waters, Math.floor(x / SQUARE), Math.floor(z / SQUARE));
	expect(again?.seed).toBe(seed);
});

test('nobody bathes in town, in the lake, at a weir or inside of anything', () => {
	for (const { x, z } of sites) {
		expect(inLake(x, z)).toBe(false);
		expect(behindRope(waters.ropes, x, z)).toBeNull();
		expect(waters.open(x, z)).toBe(true);
		expect(z > 1130 || z < -380).toBe(true);
	}
});

test('whoever drifts goes with the water and stays in it', () => {
	const at = { x: 0, z: 0, yaw: 0, share: 0 };
	for (const site of sites) {
		if (!site.path) continue;
		for (let time = 0; time < 100; time += 2.5) {
			driftAt(site, time, at);
			expect(waterAt(at.x, at.z, 0)?.depth ?? 0).toBeGreaterThan(0.35);
			expect(waters.stands(at.x, at.z)).toBe(true);
			expect(Number.isFinite(at.yaw)).toBe(true);
		}
	}
});

test('a body costs what a passer-by costs, and has nothing on but swimwear and skin', () => {
	for (const [i, build] of BUILDS.entries()) {
		const { grown } = bather(build, i);
		expect(grown.models[0]!.length / 3).toBeLessThan(40_000);
		expect(grown.models[2]!.length / 3).toBeLessThan(4_000);
	}
}, 60_000);
