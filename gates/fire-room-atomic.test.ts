// G (I-350) Two drains at once never fire past a task's 30 an hour.
// 2026-12-10: the busiest task took 34 fires in an hour against Claude's 30. Every enqueue drains,
// and so does the minute's job: two drains read the same room (sent rows only) before either
// recorded its fires, and both sent. Now the check of the room and the fires it allows are one step:
//   - drains that run at the same time send, together, no more than every task has left;
//   - what one drain could not send waits in the outbox for the next, it is not lost.
import { afterEach, beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import type { Fire, Task } from '../api/cloud-worker';
import type { User } from '../api/identity';
import type { OpContext } from '../api/ops/registry';

const admin: User = { id: 'u-room', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
let sql: (q: string, p?: unknown[]) => Promise<any[]>;
let ctx: OpContext;
useLocal('gate-room');
let setFire: (f: Fire | null) => void = () => {};
let outbox: typeof import('../api/ops/forge-outbox');
let tasks: readonly Task[];
let perTask = 30;

const fired: string[] = [];
// A fire takes a moment, as Claude's API does: the other drain runs meanwhile.
const fire: Fire = async (_text, task) => {
	await new Promise((r) => setTimeout(r, 5));
	fired.push(task.id);
};

beforeAll(async () => {
	const ops = await import('../api/ops');
	ctx = ops.contextFor(admin);
	sql = (q, p = []) => ctx.db.query(q, p);
	({ setFire } = await import('../api/cloud-worker'));
	outbox = await import('../api/ops/forge-outbox');
	const { config } = await import('../api/config');
	tasks = config.cloudWorker.tasks;
	perTask = config.cloudWorker.taskPerHour;
});
afterEach(async () => {
	fired.length = 0;
	setFire(null);
	await sql('DELETE FROM forge_outbox');
});

/** n fires each task already took in the last hour. */
const used = (n: number) =>
	sql(
		`INSERT INTO forge_outbox (key, kind, adapter, body, sent_at, task)
		 SELECT 'fire:old:' || t || ':' || g, 'fire', 'claudeTasks', '{}'::jsonb,
		        now() - interval '30 minutes', t
		 FROM unnest($1::text[]) t, generate_series(1, $2) g`,
		[tasks.map((t) => t.id), n]
	);
/** n fires waiting in the outbox, not yet sent. */
const waiting = (n: number) =>
	sql(
		`INSERT INTO forge_outbox (key, kind, adapter, body)
		 SELECT 'fire:w' || g, 'fire', 'claudeTasks',
		        jsonb_build_object('kind', 'fire', 'intent', 'w' || g, 'text', 'start w' || g)
		 FROM generate_series(1, $1) g`,
		[n]
	);
const perTaskHour = async () =>
	sql(
		`SELECT task, count(*)::int AS n FROM forge_outbox
		 WHERE adapter = 'claudeTasks' AND sent_at > now() - interval '1 hour' GROUP BY task`
	);

test('two drains at once send no more than the tasks have left', async () => {
	setFire(fire);
	await used(perTask - 2);
	await waiting(10);
	await Promise.all([outbox.drain(ctx), outbox.drain(ctx)]);
	expect(fired).toHaveLength(2 * tasks.length);
	for (const r of await perTaskHour()) expect(r.n).toBeLessThanOrEqual(perTask);
	const [left] = await sql(
		`SELECT count(*)::int AS n FROM forge_outbox WHERE sent_at IS NULL AND adapter = 'claudeTasks'`
	);
	expect(left.n).toBe(10 - 2 * tasks.length);
});

test('many drains at once near the limit keep every task within its limit', async () => {
	setFire(fire);
	await used(perTask - 5);
	await waiting(40);
	await Promise.all(Array.from({ length: 4 }, () => outbox.drain(ctx)));
	for (const r of await perTaskHour()) expect(r.n).toBeLessThanOrEqual(perTask);
	expect(fired.length).toBeLessThanOrEqual(5 * tasks.length);
});
