// I-333: rows have one helper. one() answers the single row or throws OpError(404, code), G-354's
// handMade404 count holds every op to it (I-481).
import { expect, test } from 'bun:test';

test('one() answers the row, or a 404 with the code it was given', async () => {
	const { one, OpError } = await import('../api/ops/registry');
	expect(await one(Promise.resolve([{ id: 'a' }]))).toEqual({ id: 'a' });
	const missing = await one(Promise.resolve([])).catch((e: unknown) => e);
	expect(missing).toBeInstanceOf(OpError);
	expect(missing).toMatchObject({ status: 404, code: 'not_found' });
	const gone = await one(Promise.resolve([]), 'no_pending_release').catch((e: unknown) => e);
	expect(gone).toMatchObject({ status: 404, code: 'no_pending_release' });
});
