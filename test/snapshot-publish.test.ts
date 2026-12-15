import { expect, test } from 'bun:test';
import { publishNext } from '../delivery/publish';

const held = (id: string) => ({
	id,
	members: ['1', '2'],
	tip: null,
	unavailable: [] as string[],
	conflicts: ['1', '2'],
	refused: [] as { id: string; why: string }[]
});
const skipped = (id: string) => ({ id, conflicts: 2, refused: 0 });

test('manual publish passes held batches and stops at the first mixed candidate', async () => {
	const job = { ...held('3'), tip: 'a'.repeat(40), conflicts: ['1'] };
	const jobs = [held('1'), held('2'), job, held('4')];
	expect(await publishNext(async () => jobs.shift() ?? null)).toEqual({
		...job,
		skipped: [skipped('1'), skipped('2')]
	});
	expect(jobs).toEqual([held('4')]);
});

test('idle or error ends the dispatch immediately', async () => {
	const jobs = [held('1'), null, held('3')];
	expect(await publishNext(async () => jobs.shift() ?? null)).toEqual({
		idle: true,
		skipped: [skipped('1')]
	});
	expect(jobs).toEqual([held('3')]);
	let calls = 0;
	await expect(
		publishNext(async () => {
			if (++calls === 1) return held('1');
			throw Error('Missing Live policy');
		})
	).rejects.toThrow('Missing Live policy');
	expect(calls).toBe(2);
});

test('sustained conflicts report the explicit resume action without taking another lease', async () => {
	let calls = 0;
	expect(await publishNext(async () => held(String(++calls)))).toEqual({
		skipped: ['1', '2', '3', '4'].map(skipped),
		limitReached: true,
		resume: 'publish'
	});
	expect(calls).toBe(4);
});

test('a missing commit gets one attempt per manual dispatch', async () => {
	const job = { ...held('1'), unavailable: ['1'] };
	let calls = 0;
	expect(
		await publishNext(async () => {
			calls++;
			return job;
		})
	).toEqual({ ...job, skipped: [], resume: 'publish' });
	expect(calls).toBe(1);
});
