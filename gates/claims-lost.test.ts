// G (I-351) An expired claim tells a planned stop from a worker that died. 2026-12-10: the watcher's
// claims_expired read 36 in a day against a threshold of 6, but cloud/worker.md tells workers to let
// the lease lapse when they stop on purpose: after opening a PR (the PR signals watch it), after
// intent.ask (a person decides), or when an intent's needs have not landed. Only a lease that ran out
// on an intent with no PR, no open question and no unmet need is work lost with nobody watching it.
// harness.metrics and the watcher count that one number, and the watcher's evidence names the intents.
import { beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import type { User } from '../api/identity';

const admin: User = { id: 'u-lost', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
let run: (name: string, input?: object) => Promise<any>;
let sql: (q: string, p?: unknown[]) => Promise<any[]>;
let watch: (now?: number) => Promise<{ crossed: string[]; recorded: string[] }>;
const fixture = useLocal('gate-claims-lost');

beforeAll(async () => {
	sql = fixture.sql;
	const ops = await import('../api/ops');
	run = (name, input = {}) => ops.runOp(name, input, admin);
	const w = await import('../api/ops/watch');
	watch = (now) => w.watch(ops.contextFor(admin), now);
});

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
	const died = await lapsed('Its worker died mid-build');
	const opened = await lapsed('Its worker opened a PR and stopped');
	await run('intent.update', { intent: opened.id, pr_number: 951 });
	const asked = await lapsed('Its worker asked a person and stopped');
	await run('intent.ask', { intent: asked.id, question: 'Loosen the gate?' });
	const early = await lapsed('The session started before its dependencies landed');
	const need = await run('intent.create', { title: 'Not merged yet' });
	await run('intent.needs', { intent: early.id, needs: [{ intent: need.id }] });
	// A need that has landed stops nothing: its worker died.
	const landed = await lapsed('Its need is on main; its worker died');
	const done = await run('intent.create', { title: 'Already merged' });
	await sql(`UPDATE intent SET state = 'merged' WHERE id = $1`, [done.id]);
	await run('intent.needs', { intent: landed.id, needs: [{ intent: done.id }] });

	const now = Date.now();
	const m = await run('harness.metrics', {
		from: new Date(now - 3_600_000).toISOString(),
		to: new Date(now + 3_600_000).toISOString()
	});
	expect(m.expired_claims).toBe(2);
	expect(m.quality.expired_claims).toBe(2);

	await watch(now);
	const h = await run('pipeline.health');
	const s = h.signals.find((x: { name: string }) => x.name === 'claims_expired');
	expect(s.value).toBe(2);
	for (const lost of [died, landed]) expect(s.evidence).toContain(lost.name);
	for (const planned of [opened, asked, early]) expect(s.evidence).not.toContain(planned.name);
});
