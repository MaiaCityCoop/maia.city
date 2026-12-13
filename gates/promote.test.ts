import { expect, test } from 'bun:test';
import { liveRelease } from '../test/helpers/live-release';
const { activate, start, run } = liveRelease('stage-head');
test('only the current green candidate can be staged or challenged, including cumulative changes', async () => {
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
	await expect(run('release.challenge', { release: old.id, digest: old.digest })).rejects.toThrow(
		'no_pending_release'
	);
	expect(await run('release.pending')).toBeNull();
	await b.attest();
	const current = await run('release.pending');
	expect(current.candidate).toBe(b.candidate);
	expect(current.digest).not.toBe(old.digest);
	expect(current.intents.map((i: { id: string }) => i.id)).toEqual([a.id, b.id]);
});
