import { expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { recordingForge } from '../test/helpers/fixtures';
import { JOBS } from '../api/jobs';
const { forge, dispatched } = recordingForge();
const { run, ctx, sql } = useLocal('pipeline-retirement', { forge });

test('retired actors cannot be invoked or drain old messages, even with GitHub available', async () => {
	const { actorKind } = await import('../api/actors');
	const { step } = await import('../api/ops/actors');
	for (const [kind, type] of [
		['pipeline', 'tick'],
		['nightly', 'tick'],
		['pr', 'event']
	] as const) {
		expect(actorKind(kind)).toBeUndefined();
		await expect(run('actor.send', { kind, key: 'main', type, payload: {} })).rejects.toThrow(
			'unknown_actor'
		);
		await sql("insert into actor_message(kind,key,type,payload) values($1,'main',$2,'{}')", [
			kind,
			type
		]);
		expect(await step(ctx, kind, 'main')).toBeNull();
	}
	expect(await sql('select kind from actor_message where handled_at is not null')).toEqual([]);
	expect(await sql('select kind from forge_outbox')).toEqual([]);
	expect(dispatched).toEqual([]);
});

test('only the independent bounded jobs remain, with no public reconcile route', async () => {
	const { app } = await import('../api/index');
	const paths = Object.values((await import('../neon')).default.triggers ?? {}).map(
		(t) => t.functionPath
	);
	expect(paths).not.toContain('/jobs/reconcile');
	expect(Object.keys(JOBS)).not.toContain('/jobs/reconcile');
	expect(JOBS['/jobs/actors']).toMatchObject({ minInterval: 30, cron: '* * * * *' });
	expect(JOBS['/jobs/pr-facts']!.minInterval).toBeGreaterThanOrEqual(300);
	expect((await app.request('/jobs/reconcile', { method: 'POST' })).status).toBe(404);
});
