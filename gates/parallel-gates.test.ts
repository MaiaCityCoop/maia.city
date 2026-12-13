import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { inParallel } from '../scripts/pool';

test('inParallel keeps several in flight and returns results in order', async () => {
	let inFlight = 0;
	let most = 0;
	const done: number[] = [];
	const out = await inParallel([5, 1, 4, 2, 3, 0], 3, async (x) => {
		inFlight++;
		most = Math.max(most, inFlight);
		// Finishing order differs from input order: later items resolve first.
		for (let i = 0; i < x * 3; i++) await Promise.resolve();
		inFlight--;
		done.push(x);
		return x * 10;
	});
	expect(out).toEqual([50, 10, 40, 20, 30, 0]);
	expect(most).toBe(3);
	expect(done).not.toEqual([5, 1, 4, 2, 3, 0]);
	expect(await inParallel([], 4, async (x: number) => x)).toEqual([]);
	expect(await inParallel([1, 2], 8, async (x) => x)).toEqual([1, 2]);
});

test('every locked source is checked before bounded parallel measurement', () => {
	const src = readFileSync('delivery/verify.ts', 'utf8');
	const start = src.indexOf('verifySources(ws, assignment)');
	expect(start).toBeGreaterThan(0);
	expect(src.indexOf('await inParallel(groups, lanes')).toBeGreaterThan(start);
	expect(src).toContain('Incomplete measurements');
	expect(src).not.toContain('Bun.spawnSync');
	expect(readFileSync('delivery/runner.ts', 'utf8')).toContain(
		"await collect('ws', assignment, 2)"
	);
});
