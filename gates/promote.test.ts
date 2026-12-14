import { expect, test } from 'bun:test';
import { liveRelease } from '../test/helpers/live-release';
const { activate, start, run } = liveRelease('stage-head');
test('only the newest green candidate can be staged, and a staged one is signable until a newer one is staged, including cumulative changes', async () => {
	await activate();
	const a = await start('c');
	await expect(a.stage()).rejects.toThrow('stale stage');
	await a.finish();
	await a.attest();
	const old = await run('release.pending');
	const b = await start('d');
	await b.finish();
	await expect(a.stage()).rejects.toThrow('stale stage');
	await expect(b.stage(a.artifact)).rejects.toThrow('stale stage');
	// I-467: proven on next, it stays the exact same review until a newer one is proven there.
	expect(await run('release.pending')).toEqual(old);
	await b.attest();
	await expect(run('release.challenge', { release: old.id, digest: old.digest })).rejects.toThrow(
		'no_pending_release'
	);
	const current = await run('release.pending');
	expect(current.candidate).toBe(b.candidate);
	expect(current.digest).not.toBe(old.digest);
	expect(current.intents.map((i: { id: string }) => i.id)).toEqual([a.id, b.id]);
});
