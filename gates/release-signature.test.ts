import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { liveRelease } from '../test/helpers/live-release';
import { register } from '../test/helpers/release-key';
const { activate, start, run, sql, actors } = liveRelease('release-sign');
test('only the reviewing human can sign the attested snapshot once and publish its receipt', async () => {
	const { config } = await import('../api/config');
	const { app } = await import('../api/index');
	const status = async (sha: string) => (await app.request('/release/' + sha)).json();
	expect(await run('release.pending')).toBeNull();
	await expect(run('release.challenge', { release: crypto.randomUUID() })).rejects.toThrow(
		'no_pending_release'
	);
	await activate();
	const j = await start('c');
	await j.finish();
	expect(await run('release.pending')).toBeNull();
	await j.stage();
	await expect(run('release.pending')).rejects.toThrow('stage_unattested');
	await j.attest();
	const { id: release, digest } = await run('release.pending');
	const ask = () => run('release.challenge', { release, digest });
	await expect(run('release.challenge', { release, digest }, actors.agent)).rejects.toThrow(
		'humans_only'
	);
	await expect(run('release.sign', { release, response: {} }, actors.agent)).rejects.toThrow(
		'humans_only'
	);
	const key = await register(sql, actors.admin.id, 'ours');
	const other = await register(sql, 'another-user', 'theirs');
	const opts = await ask();
	expect(opts.userVerification).toBe('required');
	expect(opts.rpId).toBe(config.rpID);
	expect(opts.allowCredentials.map((c: { id: string }) => c.id)).toEqual(['ours']);
	expect(opts.challenge).toBe(
		createHash('sha256')
			.update(Buffer.from(digest + opts.nonce, 'hex'))
			.digest('base64url')
	);
	for (const response of [
		other(opts.challenge),
		key(opts.challenge, 'https://evil.example'),
		key('wrong')
	])
		await expect(run('release.sign', { release, response })).rejects.toThrow();
	await sql("update delivery.release set challenge_expires=now()-interval '1 second'");
	await expect(run('release.sign', { release, response: key(opts.challenge) })).rejects.toThrow(
		'no_challenge'
	);
	const fresh = await ask();
	expect(fresh.nonce).not.toBe(opts.nonce);
	const input = { release, response: key(fresh.challenge) };
	const signed = await run('release.sign', input);
	expect(signed.signed_by).toBe(actors.admin.name);
	await expect(run('release.sign', input)).rejects.toThrow();
	expect(await status(j.candidate)).toMatchObject({
		receipt: signed.receipt,
		candidate: j.candidate,
		artifact: j.artifact,
		observed: null
	});
	expect(await status('1'.repeat(40))).toEqual({});
	expect(await status('signed')).toEqual(await status(j.candidate));
	expect((await sql('select assertion from delivery.release'))[0].assertion).toEqual(
		input.response
	);
	expect(
		(await run('intent.get', { intent: j.id })).trace.some((t: { title: string }) =>
			t.title.includes('Signed for live')
		)
	).toBe(true);
	await j.observe();
	expect((await status(j.candidate)).observed).toMatch(/^[0-9a-f]{64}$/);
});
