import { afterAll, beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { readdirSync, readFileSync } from 'node:fs';
import { recordingForge } from '../test/helpers/fixtures';
import neon from '../neon';

let app: any;
let sql: (q: string, p?: unknown[]) => Promise<any[]>;
const fixture = useLocal('one-clock', { env: { MAIA_COMMIT: 'c'.repeat(40) } });
const { forge, dispatched } = recordingForge();
// Each pass stands for a schedule minute later; the job's interval guard is cleared first (I-308).
const pass = async () => {
	await sql('DELETE FROM job_slot');
	return (await app.request('/jobs/actors', { method: 'POST' })).json();
};
/** Lets s seconds pass for a kind: its ticks and the outbox's sends move back by that much. */
const age = async (kind: string, s: number) => {
	await sql(
		`UPDATE actor_message SET handled_at = handled_at - make_interval(secs => $2),
		        deliver_at = deliver_at - make_interval(secs => $2)
		 WHERE kind = $1 AND type = 'tick'`,
		[kind, s]
	);
	await sql(
		`UPDATE forge_outbox SET sent_at = sent_at - make_interval(secs => $2) WHERE adapter = $1`,
		[kind, s]
	);
};

beforeAll(async () => {
	sql = fixture.sql;
	app = (await import('../api/index')).app;
	(await import('../api/forge')).setForge(forge);
});
afterAll(async () => {
	(await import('../api/forge')).setForge(null);
});

const on = (file: string) =>
	(
		Bun.YAML.parse(readFileSync(`.github/workflows/${file}`, 'utf8')) as {
			on: Record<string, unknown>;
		}
	).on;

test('CI and the gates keep workflow_dispatch and lose their own schedules; no workflow schedules remain', () => {
	for (const file of ['ci.yml', 'verify-snapshot.yml', 'stage-snapshot.yml']) {
		expect(Object.keys(on(file))).toContain('workflow_dispatch');
		expect(Object.keys(on(file))).not.toContain('schedule');
	}
	const crons = readdirSync('.github/workflows').filter((f) => 'schedule' in (on(f) ?? {}));
	expect(crons).toEqual([]);
});

test('the thumbnail backfill has no route or Neon trigger of its own', async () => {
	const paths = Object.values(neon.triggers ?? {}).map((t: any) => t.functionPath);
	expect(paths).not.toContain('/jobs/thumbnails');
	expect(paths).toContain('/jobs/actors');
	expect((await app.request('/jobs/thumbnails', { method: 'POST' })).status).toBe(404);
});

test('only thumbnails retains a backfill tick and nightly is absent', async () => {
	const { declarations } = await import('../api/actors');
	const kinds = Object.fromEntries(declarations().map((d) => [d.kind, d]));
	expect(kinds.nightly).toBeUndefined();
	expect(kinds.thumbnails?.effects).toEqual(['thumbnails']);
	expect(kinds.thumbnails?.tick?.every_s).toBe(600);
});

test('a stale nightly tick cannot dispatch a workflow or starve upkeep', async () => {
	await sql(
		"INSERT INTO actor_message(kind,key,type,payload) VALUES ('nightly','main','tick','{}')"
	);
	await age('nightly', 86400);
	await pass();
	await pass();
	expect(dispatched).toEqual([]);
	expect(await sql("SELECT kind FROM forge_outbox WHERE adapter='github'")).toEqual([]);
	expect(
		await sql("SELECT kind FROM actor_message WHERE kind='nightly' AND handled_at IS NULL")
	).toHaveLength(1);
});

test('the thumbnails tick runs one backfill through its adapter every ten minutes', async () => {
	const sent = async () =>
		(
			await sql(
				`SELECT count(*)::int AS n FROM forge_outbox WHERE adapter = 'thumbnails' AND sent_at IS NOT NULL`
			)
		)[0].n;
	const before = await sent();
	expect(before).toBeGreaterThanOrEqual(1);
	await pass();
	expect(await sent()).toBe(before);
	await age('thumbnails', 600);
	await pass();
	await pass();
	expect(await sent()).toBe(before + 1);
});
