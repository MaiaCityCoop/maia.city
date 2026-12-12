import { expect, test } from 'bun:test';
import { useLocal } from './helpers/local';

const { run, ctx, sql } = useLocal('manual-pipeline');

test('manual mode keeps the board usable and holds even previously queued worker requests', async () => {
	const { config } = await import('../api/config');
	const { getFire, setFire, fireTasks } = await import('../api/cloud-worker');
	const { drain, send } = await import('../api/ops/forge-outbox');
	const { applyDelivery } = await import('../api/ops/github-events');
	const { watch } = await import('../api/ops/watch');
	const worker = config.cloudWorker;
	const before = worker.manual;
	let starts = 0;
	setFire(async () => {
		starts++;
	});
	try {
		worker.manual = true;
		expect(getFire()).toBeNull();
		expect(fireTasks()).toEqual([]);
		const { id } = await run('intent.create', { title: 'Human handoff' });
		await run('intent.delegate', { intent: id, to: 'claude' });
		expect(await send(ctx, { kind: 'fire', intent: 'watch', text: 'Watch' })).toBe('none');
		expect(await applyDelivery(ctx, 'main', 'push', { ref: 'refs/heads/main' })).toEqual({
			refreshed: 0,
			closed: 0
		});
		expect((await watch(ctx)).fired).toEqual([]);
		expect(await sql("SELECT key FROM forge_outbox WHERE kind = 'fire'")).toEqual([]);
		await sql(
			`INSERT INTO forge_outbox (key, kind, adapter, body)
			 VALUES ('fire:watch', 'fire', 'claudeTasks', '{"kind":"fire","intent":"watch","text":"old"}')`
		);
		await drain(ctx);
		expect(starts).toBe(0);
		expect(
			await sql("SELECT attempts, sent_at FROM forge_outbox WHERE key = 'fire:watch'")
		).toEqual([{ attempts: 0, sent_at: null }]);
		const { claim } = await run('intent.claim', { intent: id });
		expect(claim.token).toBeGreaterThan(0);
		await run('intent.release', { intent: id, token: claim.token });
	} finally {
		worker.manual = before;
		setFire(null);
	}
});

test('deployed branches default to manual even with a configured task token', () => {
	for (const branch of ['live', 'next']) {
		const proc = Bun.spawnSync(
			[
				'bun',
				'--no-env-file',
				'-e',
				"import { getFire } from './api/cloud-worker'; console.log(getFire() === null)"
			],
			{
				env: {
					PATH: process.env.PATH,
					API_URL: 'https://example.test',
					NEON_BRANCH: branch,
					MAIA_CLOUD_WORKER_FIRE_TOKEN: 'test-only'
				}
			}
		);
		expect(proc.exitCode).toBe(0);
		expect(proc.stdout.toString().trim()).toBe('true');
	}
});
