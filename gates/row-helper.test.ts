// I-333: rows have one helper. one() answers the single row or throws OpError(404, code), and no
// op reads a row and then writes its own 404 (G-354's handMade404 count, by its committed measure).
import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';

test('one() answers the row, or a 404 with the code it was given', async () => {
	const { one, OpError } = await import('../api/ops/registry');
	expect(await one(Promise.resolve([{ id: 'a' }]))).toEqual({ id: 'a' });
	const missing = await one(Promise.resolve([])).catch((e: unknown) => e);
	expect(missing).toBeInstanceOf(OpError);
	expect(missing).toMatchObject({ status: 404, code: 'not_found' });
	const gone = await one(Promise.resolve([]), 'no_pending_release').catch((e: unknown) => e);
	expect(gone).toMatchObject({ status: 404, code: 'no_pending_release' });
});

test('no op reads a row and writes its own 404', () => {
	const run = spawnSync(process.execPath, ['gates/arch/api-context-copies.ts'], {
		encoding: 'utf8'
	});
	expect(run.status).toBe(0);
	const handMade = run.stderr
		.split('\n')
		.filter((l) => l.includes(': {'))
		.map(
			(l) => `${l.slice(0, l.indexOf(':'))} ${JSON.parse(l.slice(l.indexOf(': ') + 2)).handMade404}`
		)
		.filter((l) => !l.endsWith(' 0'));
	expect(handMade).toEqual([]);
});
