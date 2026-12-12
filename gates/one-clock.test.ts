// G (I-320) One clock. The nightly CI and gate runs on main and the thumbnail backfill are actor
// timers on the engine's one schedule (/jobs/actors), not clocks of their own:
//   - ci.yml and gates.yml have no `schedule:` (they keep workflow_dispatch) and the actor recovers missed promotions;
//   - the nightly actor ticks once a day and dispatches CI and the gates on main through the outbox's
//     GitHub adapter (I-249), each once; a pass sooner dispatches nothing;
//   - the thumbnails actor ticks every ten minutes and backfills through its own outbox adapter;
//     /jobs/thumbnails and its Neon trigger are gone.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import type { Forge } from '../api/forge';
import type { Action } from '../api/reconcile';
import neon from '../neon';

let app: any;
let sql: (q: string, p?: unknown[]) => Promise<any[]>;
let stop = async () => {};
const healed: Action[] = [];
const forge: Forge = {
	check: async () => {},
	pulls: async () => ({}),
	heal: async (a) => {
		healed.push(a);
	}
};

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
		[kind === 'nightly' ? 'github' : kind, s]
	);
};

beforeAll(async () => {
	process.env.MAIA_COMMIT = 'c'.repeat(40);
	const { startLocal } = await import('../api/local');
	const local = await startLocal({
		dataDir: 'memory://',
		apiUrl: 'http://localhost:0',
		filesDir: `/tmp/maia-one-clock-${process.pid}`
	});
	stop = local.stop;
	sql = (q, p = []) => local.adapters.db.query(q, p);
	app = (await import('../api/index')).app;
	(await import('../api/forge')).setForge(forge);
});
afterAll(async () => {
	(await import('../api/forge')).setForge(null);
	await stop();
});

const on = (file: string) =>
	(
		Bun.YAML.parse(readFileSync(`.github/workflows/${file}`, 'utf8')) as {
			on: Record<string, unknown>;
		}
	).on;

test('CI and the gates keep workflow_dispatch and lose their own schedules; no workflow schedules remain', () => {
	for (const file of ['ci.yml', 'gates.yml']) {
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

test('nightly and thumbnails are actor kinds that tick, through the github and thumbnails adapters', async () => {
	const { declarations } = await import('../api/actors');
	const kinds = Object.fromEntries(declarations().map((d) => [d.kind, d]));
	expect(kinds.nightly?.effects).toEqual(['github']);
	expect(kinds.nightly?.tick?.every_s).toBe(86_400);
	expect(kinds.thumbnails?.effects).toEqual(['thumbnails']);
	expect(kinds.thumbnails?.tick?.every_s).toBe(600);
});

test('the nightly tick dispatches CI and the gates on main once a day, each once', async () => {
	const dispatched = () =>
		healed
			.filter((a) => a.do === 'dispatch')
			.map((a) => (a.do === 'dispatch' ? `${a.workflow}@${a.ref}` : ''));
	// A pass keeps the next ticks after handling what was due: the first ticks come on the second.
	await pass();
	await pass();
	expect(dispatched().sort()).toEqual(['ci@main', 'gates@main']);
	// Ticks are timers: passes sooner dispatch nothing more.
	await pass();
	await age('nightly', 3600);
	await pass();
	expect(dispatched()).toHaveLength(2);
	// A day later the next nightly run is dispatched, again once each.
	await age('nightly', 86_400);
	await pass();
	await pass();
	expect(dispatched().sort()).toEqual(['ci@main', 'ci@main', 'gates@main', 'gates@main']);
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
