import { afterAll, beforeAll, expect, test } from 'bun:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { recordingForge } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

let applyDelivery: typeof import('../api/ops/github-events').applyDelivery;
const { forge, dispatched } = recordingForge();
const { sql, ctx } = useLocal('workflows-retired', { forge });

beforeAll(async () => {
	({ applyDelivery } = await import('../api/ops/github-events'));
});
afterAll(async () => {
	(await import('../api/forge')).setForge(null);
});

const WF = '.github/workflows';

test('auto-merge.yml and reconcile.yml are gone, and nothing listens for reconcile-now', () => {
	expect(existsSync(`${WF}/auto-merge.yml`)).toBe(false);
	expect(existsSync(`${WF}/reconcile.yml`)).toBe(false);
	for (const f of readdirSync(WF))
		expect(readFileSync(`${WF}/${f}`, 'utf8')).not.toContain('reconcile-now');
});

test('no GitHub delivery makes live dispatch a workflow', async () => {
	dispatched.length = 0;
	let n = 0;
	const deliver = (event: string, p: Record<string, unknown>) =>
		applyDelivery(ctx, `retired-${++n}`, event, p as never);
	for (const name of ['CI', 'Gates', 'Deploy', 'Reconcile'])
		await deliver('workflow_run', {
			action: 'completed',
			workflow_run: { name, head_branch: 'next' }
		});
	await deliver('check_run', {
		action: 'completed',
		check_run: {
			head_sha: 'c1',
			pull_requests: [{ number: 903, head: { ref: 'promote/live-c1' } }]
		}
	});
	await deliver('pull_request', {
		action: 'synchronize',
		pull_request: {
			number: 904,
			head: { sha: 'd1', ref: 'promote/next-d1' },
			base: { ref: 'next' }
		}
	});
	expect(dispatched).toEqual([]);
	expect(await sql(`SELECT id FROM inbound_delivery WHERE id LIKE 'reconcile-now:%'`)).toEqual([]);
});

test('the engine schedules upkeep only and no pipeline actor', async () => {
	// I-335: neon.ts schedules the JOBS table; the actor engine's pass is its every-minute row.
	expect((await import('../neon')).default.triggers?.actors?.functionPath).toBe('/jobs/actors');
	const { ticking } = await import('../api/actors');
	await import('../api/ops/actors');
	expect(
		ticking()
			.map((t) => t.kind)
			.sort()
	).toEqual(['billing', 'brain', 'rule-evals', 'thumbnails']);
	expect(await sql("select kind from forge_outbox where adapter='github'")).toEqual([]);
});
