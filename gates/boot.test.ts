// G-6 (I-18) One boot call: who you are, in one request.
import { expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
const {
	run: runOp,
	actors: { admin, traveler }
} = useLocal('gate-boot');

test('app.boot returns the user', async () => {
	const boot = await runOp('app.boot', {}, admin);
	expect(boot).toEqual({ me: expect.objectContaining({ id: 'u-admin', role: 'admin' }) });
});

test('a traveler boots as a traveler', async () => {
	const boot = await runOp('app.boot', {}, traveler);
	expect(boot.me.role).toBe('traveler');
});
