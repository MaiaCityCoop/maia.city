// I-469: the fast check is only worth something if it runs everything and never hides a red.
import { expect, test } from 'bun:test';
import { deal, failures, readRun } from '../scripts/check-fast';

const none = () => false;

test('every file runs exactly once, whatever was measured before', () => {
	const files = Array.from({ length: 50 }, (_, i) => `test/${i}.test.ts`);
	const measured: Record<string, number>[] = [
		{},
		{ 'test/3.test.ts': 90 },
		{ 'test/gone.test.ts': 5 }
	];
	for (const times of measured)
		for (const count of [1, 2, 6, 80])
			expect(deal(files, times, count, none).flat().sort()).toEqual([...files].sort());
	const slow = deal(files, { 'test/3.test.ts': 90 }, 6, none);
	expect(slow.find((l) => l.includes('test/3.test.ts'))).toEqual(['test/3.test.ts']);
});

test('files that write the same output share one process', () => {
	const files = ['a', 'b', 'c', 'd', 'e'];
	const lanes = deal(files, {}, 3, (f) => f === 'b' || f === 'd');
	expect(lanes.filter((l) => l.includes('b') || l.includes('d'))).toHaveLength(1);
});

test('a failed, crashed or incomplete process is red', () => {
	const files = ['test/a.test.ts', 'test/b.test.ts'];
	const said =
		'test/a.test.ts:\n(pass) one [1500.00ms]\n\ntest/b.test.ts:\n(pass) two [2.00ms]\n\nRan 2 tests across 2 files. [1.60s]';
	const { ok, tests, times } = readRun(said, files, 0);
	expect([ok, tests, Object.keys(times)]).toEqual([true, 2, files]);
	expect(times['test/a.test.ts']).toBeCloseTo(1.6);
	expect(readRun(said, files, 1).ok).toBe(false);
	expect(readRun(said.replace('2 files', '1 file'), files, 0).ok).toBe(false);
	expect(readRun('', files, 0).ok).toBe(false);
});

test('a red shows the failed test and what it said, not the rest', () => {
	const said =
		'test/a.test.ts:\n(pass) one [1.00ms]\nerror: wrong\n  at a.test.ts:3\n(fail) two [2.00ms]\n(pass) three [1.00ms]\n\n1 tests failed:\n(fail) two [2.00ms]\n';
	expect(failures(said)).toBe('error: wrong\n  at a.test.ts:3\n(fail) two [2.00ms]');
	expect(failures('crashed before any test')).toBe('crashed before any test');
});
