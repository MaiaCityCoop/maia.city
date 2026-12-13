// G (I-351) Expiry needs attention only while work has no PR, question or unmet need.
// The watcher's named evidence and the dashboard count the same leases.
import { expect, test } from 'bun:test';
import { liveRelease } from '../test/helpers/live-release';
const { activate, start, run, sql, ctx } = liveRelease('gate-claims-lost');

/** An intent whose worker's lease ran out five minutes ago while still held. */
async function lapsed(title: string) {
	const { id } = await run('intent.create', { title });
	await sql(
		`INSERT INTO claim (intent_id, holder, agent, actor, token, claimed_at, expires_at)
		 VALUES ($1, $2, 'Claude', 'Ada', 1, now() - interval '20 minutes',
		         now() - interval '5 minutes')`,
		[id, `session-${id}`]
	);
	const [{ name }] = await sql(`SELECT 'I-' || seq AS name FROM intent WHERE id = $1`, [id]);
	return { id: id as string, name: name as string };
}

test('only a lease that lapsed with no PR, question or unmet need counts as lost', async () => {
	await activate();
	const died = await lapsed('Its worker died mid-build');
	const opened = await lapsed('Its worker opened a PR and stopped');
	await run('intent.update', { intent: opened.id, pr_number: 951 });
	const asked = await lapsed('Its worker asked a person and stopped');
	await run('intent.ask', { intent: asked.id, question: 'Loosen the gate?' });
	const early = await lapsed('The session started before its dependencies landed');
	const need = await run('intent.create', { title: 'Not merged yet' });
	await run('intent.needs', { intent: early.id, needs: [{ intent: need.id }] });
	const landed = await lapsed('Verified dependency, lost holder');
	const done = await start('c');
	await run('intent.needs', { intent: landed.id, needs: [{ intent: done.id }] });
	expect((await run('intent.waits'))[landed.id]).toBeDefined();
	await done.finish();
	expect((await run('intent.waits'))[landed.id]).toBeUndefined();

	const now = Date.now();
	const m = await run('harness.metrics', {
		from: new Date(now - 3_600_000).toISOString(),
		to: new Date(now + 3_600_000).toISOString()
	});
	expect(m.expired_claims).toBe(2);
	expect(m.quality.expired_claims).toBe(2);

	const { watch } = await import('../api/ops/watch');
	await watch(ctx, now);
	const h = await run('pipeline.health');
	const s = h.signals.find((x: { name: string }) => x.name === 'claims_expired');
	expect(s.value).toBe(2);
	for (const lost of [died, landed]) expect(s.evidence).toContain(lost.name);
	for (const planned of [opened, asked, early]) expect(s.evidence).not.toContain(planned.name);
});
