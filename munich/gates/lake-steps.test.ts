// The lake's lines are part of the page's script, so they are kept as steps from point to point:
// small numbers, which pack to less than half. Not a centimetre may get lost on the way.
import { expect, test } from 'bun:test';
import { SHORE, WATER_RINGS, WOODS } from '../engine/lake/place';
import map from '../engine/lake/shore/map.json';
import { flatOf, stepsOf } from '../engine/lake/shore/steps';

test('a line comes back from its steps to the last digit', () => {
	const flat = [1492.63, -2290.29, 1498.58, -2267.25, -0.01, 0, 1216, -2880, 0.07, 0.29];
	expect(stepsOf(flat).slice(0, 4)).toEqual([149263, -229029, 595, 2304]);
	expect(flatOf(stepsOf(flat))).toEqual(flat);
	expect(flatOf(stepsOf([]))).toEqual([]);
});

test('what is finer than a centimetre is not quietly rounded', () => {
	expect(() => stepsOf([1.005, 2])).toThrow('finer');
});

test('the lake lies where it lay, and its long lines are small', () => {
	expect(SHORE[0]).toEqual([1492.3, -2290.13]);
	expect(SHORE).toHaveLength(1326);
	expect(WATER_RINGS[0]!.slice(0, 4)).toEqual([1608.94, -2742.65, 1609.75, -2742.32]);
	expect(WOODS[0]![0]).toEqual([1521.66, -2339.96]);
	const lines = Bun.gzipSync(JSON.stringify([map.water, map.shore, map.isles, map.woods]));
	expect(lines.length).toBeLessThan(28_000);
});
