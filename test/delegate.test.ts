// I-459: one decision gives one intent to one agent. One start, never a second after a lost answer,
// and nothing else in live can start anything.
import { afterAll, beforeEach, expect, test } from 'bun:test';
import { useNetwork } from '../api/services/transport';
import type { User } from '../api/identity';
import { claims, recordingForge } from './helpers/fixtures';
import { actors, useLocal } from './helpers/local';

const { ctx, run, sql } = useLocal('delegate', { forge: recordingForge().forge });
const TOKENS = ['', '_2', '_3'].map((n) => `MAIA_CLOUD_WORKER_FIRE_TOKEN${n}`);
const SECRET = 'sk-test-never-shown';
const person: User = actors.admin;
const as = (session: string, client = 'Claude Code'): User => ({
	...actors.agent,
	client,
	session
});

type Ask = { place: string; text: string };
let asks: Ask[] = [];
let answer: (ask: Ask) => Response | Promise<Response>;

beforeEach(async () => {
	for (const [n, key] of TOKENS.entries()) process.env[key] = `${SECRET}-${n + 1}`;
	asks = [];
	answer = () => Response.json({ leaked: SECRET });
	useNetwork(async (_url, init) => {
		const sent = new Headers(init.headers).get('authorization')!;
		const ask = { place: sent.slice(-1), text: JSON.parse(String(init.body)).text };
		asks.push(ask);
		return answer(ask);
	});
	await sql("update forge_outbox set error='withdrawn' where kind='start'");
});
afterAll(async () => {
	useNetwork(null);
	await mayStart(false);
	for (const key of TOKENS) delete process.env[key];
});

const mayStart = async (start: boolean) => {
	(await import('../api/config')).config.agents.start = start;
};

/** The op as live runs it, or another environment. */
async function delegate(
	intent: string,
	to: string | null,
	user = person,
	env = 'live',
	db = ctx.db
) {
	const { delegateOps } = await import('../api/ops/delegate');
	await mayStart(env === 'live');
	const op = delegateOps.find((o) => o.name === 'intent.delegate')!;
	return (await op.run({ ...ctx, db, user }, { intent, to, note: 'Small' } as never)) as {
		says: string;
		task: { id: string; state: string; agent: string; commit: string | null } | null;
	};
}
const idea = async (title: string) => (await run('intent.create', { title })).id as string;
const name = async (id: string) => (await run('intent.get', { intent: id })).name as string;
const task = async (id: string) => (await run('intent.get', { intent: id })).task;
const starts = (id: string) =>
	sql("select id,error,sent_at,task,body from forge_outbox where body->>'intent'=$1", [id]);
const titles = async (id: string): Promise<string[]> =>
	(await run('intent.get', { intent: id })).trace.map((t: { title: string }) => t.title);
const execute = async (user: User, intent: string) => {
	const { executeOps } = await import('../api/agent-tools');
	return executeOps(user, [{ op: 'intent.get', input: { intent }, fields: ['id'] }], ctx);
};

test('one delegation asks once, and asking again while it runs starts nothing', async () => {
	const id = await idea('Build it');
	const first = await delegate(id, 'cloud-worker');
	expect(first).toMatchObject({ says: 'cloud worker started', task: { state: 'submitted' } });
	expect(asks).toHaveLength(1);
	expect(asks[0]!.text).toContain(`${await name(id)} (${id}). Task ${first.task!.id}`);
	const again = await delegate(id, 'cloud-worker');
	expect(again.says).toStartWith('Already delegated');
	expect(again.task!.id).toBe(first.task!.id);
	expect(asks).toHaveLength(1);
	expect(await starts(id)).toHaveLength(1);
	expect(await titles(id)).toEqual(
		expect.arrayContaining(['Delegated to cloud worker', 'Cloud worker started'])
	);
});

test('two decisions at the same moment start one worker', async () => {
	const id = await idea('Twice at once');
	const both = await Promise.all([delegate(id, 'cloud-worker'), delegate(id, 'cloud-worker')]);
	expect(asks).toHaveLength(1);
	expect(new Set(both.map((b) => b.task!.id)).size).toBe(1);
	expect(await starts(id)).toHaveLength(1);
});

test('a lost answer is shown as unknown and never asked again', async () => {
	for (const lose of [
		() => {
			throw new Error(`socket closed: Bearer ${SECRET}`);
		},
		() => new Response(SECRET, { status: 500 }),
		() => new Response(null, { status: 408 })
	]) {
		asks = [];
		answer = lose;
		const id = await idea('No answer');
		const r = await delegate(id, 'cloud-worker');
		expect(r.task!.state).toBe('unknown');
		expect(r.says).toBe('cloud worker: nobody knows whether it started');
		await delegate(id, 'cloud-worker');
		const { drainJob } = await import('../api/ops/forge-outbox');
		await sql('update forge_outbox set not_before=now()-interval $$1 day$$ where kind=$1', [
			'start'
		]);
		await drainJob(ctx);
		expect(asks).toHaveLength(1);
		expect((await task(id)).state).toBe('unknown');
		await delegate(id, null);
	}
});

test('a clear refusal is tried on the next task only, and refused by all it has failed', async () => {
	answer = ({ place }) => new Response(SECRET, { status: place === '1' ? 429 : 200 });
	const id = await idea('Second place');
	expect((await delegate(id, 'cloud-worker')).says).toBe('cloud worker started');
	expect(asks.map((a) => a.place)).toEqual(['1', '2']);
	await delegate(id, null);

	asks = [];
	answer = () => new Response(SECRET, { status: 403 });
	const none = await idea('No place');
	const r = await delegate(none, 'cloud-worker');
	expect(asks.map((a) => a.place)).toEqual(['1', '2', '3']);
	expect(r.task!.state).toBe('failed');
	expect(r.says).toBe('no cloud worker started: the start was refused');
	expect((await run('intent.get', { intent: none })).delegate_to).toBeNull();
	const { drainJob } = await import('../api/ops/forge-outbox');
	await drainJob(ctx);
	expect(asks).toHaveLength(3);
});

test('every reason not to start is a sentence, and nothing is asked', async () => {
	const refused = async (id: string, text: string | RegExp, env?: string) => {
		await expect(delegate(id, 'cloud-worker', person, env)).rejects.toThrow(text);
		expect(await starts(id)).toEqual([]);
	};
	const held = await idea('Held');
	await run('intent.claim', { intent: held }, as('other-session'));
	await refused(held, 'claimed: Claude Code');
	const own = await idea('Held by the one who delegates');
	await run('intent.claim', { intent: own });
	await refused(own, /claimed: .*release it first/);
	const pr = await idea('Has a PR');
	await run('intent.update', { intent: pr, pr_number: 611 });
	await refused(pr, 'has_pr: PR #611');
	const sent = await idea('Submitted');
	for (const state of ['ready', 'failed']) {
		await sql(
			'insert into delivery.change(intent,head,review,state) values($1,$2,$3,$4) on conflict do nothing',
			[sent, (state === 'ready' ? 'a' : 'b').repeat(40), 'c'.repeat(64), state]
		);
		await refused(sent, state === 'ready' ? 'revision_pinned' : /revision/);
		await sql("update delivery.change set state='superseded' where intent=$1", [sent]);
	}
	const waits = await idea('Waits');
	await run('intent.needs', { intent: waits, needs: [{ intent: own }] });
	await refused(waits, `waits: it needs ${await name(own)} first`);
	const asked = await idea('Asks');
	await run('intent.ask', { intent: asked, question: 'Which colour?' });
	await refused(asked, "question: it waits for a person's answer: Which colour?");
	const gone = await idea('Archived');
	await run('intent.move', { intent: gone, state: 'archived' });
	await refused(gone, 'not_delegable: archived');
	const free = await idea('Free');
	await refused(free, 'no_worker: only live starts a cloud worker', 'next');
	await refused(free, 'no_worker: only live starts a cloud worker', 'localhost');
	for (const key of TOKENS) delete process.env[key];
	await refused(free, 'no_worker: this environment has no token');
	await expect(delegate(free, 'nobody')).rejects.toThrow('unknown_agent');
	await expect(
		run('intent.delegate', { intent: free, to: 'cloud-worker' }, actors.traveler)
	).rejects.toThrow('forbidden');
	expect(asks).toEqual([]);
});

test('only live may start a worker, whatever else an environment is given', () => {
	for (const branch of ['live', 'next', 'preview', undefined]) {
		const { stdout } = Bun.spawnSync(
			[
				'bun',
				'--no-env-file',
				'-e',
				"console.log((await import('./api/config')).config.agents.start)"
			],
			{
				env: {
					PATH: process.env.PATH,
					NEON_BRANCH_ID: 'br',
					NEON_FUNCTION_HOST_SUFFIX: '.test',
					...(branch && { NEON_BRANCH: branch })
				}
			}
		);
		expect(`${branch} ${stdout.toString().trim()}`).toBe(`${branch} ${branch === 'live'}`);
	}
});

test('three at most, one per task, and the fourth is refused, not queued', async () => {
	const ids = await Promise.all(['A', 'B', 'C', 'D'].map(idea));
	for (const id of ids.slice(0, 3)) await delegate(id, 'cloud-worker');
	expect(asks.map((a) => a.place).sort()).toEqual(['1', '2', '3']);
	await expect(delegate(ids[3]!, 'cloud-worker')).rejects.toThrow(
		/busy: every cloud worker is taken \(I-\d+, I-\d+, I-\d+\)\. Nothing was queued/
	);
	expect(await starts(ids[3]!)).toEqual([]);
	const { agentOps } = await import('../api/ops/agents');
	await mayStart(true);
	const [card] = (await agentOps[0]!.run(ctx, {
		limit: 20
	} as never)) as object[];
	expect(card).toMatchObject({ name: 'cloud-worker', at_once: 3, busy: 3, available: false });
	await delegate(ids[0]!, null);
	expect((await delegate(ids[3]!, 'cloud-worker')).says).toBe('cloud worker started');
	expect(asks).toHaveLength(4);
});

test('withdrawn before the ask nobody is asked; withdrawn after it the worker cannot begin', async () => {
	const early = await idea('Withdrawn while the first place refuses');
	answer = async () => {
		await delegate(early, null);
		return new Response(null, { status: 429 });
	};
	expect((await delegate(early, 'cloud-worker')).task!.state).toBe('canceled');
	expect(asks).toHaveLength(1);

	// Between the reservation and the first ask.
	const before = await idea('Withdrawn before any ask');
	let reserved = false;
	const db = {
		...ctx.db,
		query: ctx.db.query,
		transaction: async (fn: never) => {
			const done = await ctx.db.transaction(fn);
			if (!reserved) {
				reserved = true;
				await delegate(before, null);
			}
			return done;
		}
	} as typeof ctx.db;
	asks = [];
	expect((await delegate(before, 'cloud-worker', person, 'live', db)).task!.state).toBe('canceled');
	expect(asks).toEqual([]);

	answer = () => new Response(null);
	const id = await idea('Withdrawn after the start');
	const { task: t } = await delegate(id, 'cloud-worker');
	expect((await delegate(id, null)).says).toContain('live cannot reach it sooner');
	expect((await task(id)).state).toBe('canceled');
	const worker = as('worker-late');
	await expect(run('intent.claim', { intent: id, task: t!.id }, worker)).rejects.toThrow(
		'task_over'
	);
	// A new decision is a new task. The first worker still cannot take it.
	const next = await delegate(id, 'cloud-worker');
	expect(next.task!.id).not.toBe(t!.id);
	await expect(run('intent.claim', { intent: id, task: t!.id }, worker)).rejects.toThrow(
		'task_over'
	);
});

test('the worker takes its task, works, and is told once when it is withdrawn', async () => {
	const id = await idea('From start to withdrawal');
	const { task: t } = await delegate(id, 'cloud-worker');
	const worker = as('worker-1');
	await expect(run('intent.claim', { intent: id }, as('passer-by'))).rejects.toThrow(
		'delegated: cloud worker has this intent'
	);
	await run('intent.claim', { intent: id, task: t!.id }, worker);
	expect((await task(id)).state).toBe('working');
	await expect(delegate(id, 'cloud-worker')).rejects.toThrow('claimed');
	await run('intent.ask', { intent: id, question: 'Red or blue?' }, worker);
	expect((await task(id)).state).toBe('input-required');
	await run('intent.decide', { intent: id, decision: 'Blue' });

	await expect(delegate(id, null, worker)).rejects.toThrow('worker: a cloud worker never');
	const other = await idea('Another');
	await expect(delegate(other, 'cloud-worker', worker)).rejects.toThrow('worker:');
	await expect(delegate(other, 'claude', worker)).rejects.toThrow('worker:');

	await execute(worker, id);
	await delegate(id, null);
	expect((await run('intent.get', { intent: id })).claim).toBeNull();
	// Whoever takes the intent next does not read what was meant for the worker.
	const next = as('next-holder');
	await run('intent.claim', { intent: id }, next);
	expect((await execute(next, id)) as object).not.toHaveProperty('board');
	const told = (await execute(worker, id)) as { board?: { messages: { body: string }[] }[] };
	expect(told.board![0]!.messages[0]!.body).toContain('is withdrawn from you. Stop');
	expect((await execute(worker, id)) as object).not.toHaveProperty('board');
});

test('READY with a commit and a PR completes it; letting go without one fails it', async () => {
	const id = await idea('Completed');
	const { task: t } = await delegate(id, 'cloud-worker');
	const worker = as('worker-2');
	const { claim } = await run('intent.claim', { intent: id, task: t!.id }, worker);
	const commit = 'd'.repeat(40);
	await run('trace.append', { intent: id, kind: 'tested', title: `READY ${commit}` }, worker);
	expect((await task(id)).state).toBe('working');
	await run('intent.update', { intent: id, pr_number: 612 }, worker);
	await run('intent.release', { intent: id, token: claim.token }, worker);
	expect(await task(id)).toMatchObject({ state: 'completed', commit, pr: 612 });

	const lost = await idea('Let go');
	const second = await delegate(lost, 'cloud-worker');
	const c = await run('intent.claim', { intent: lost, task: second.task!.id }, as('worker-3'));
	await run('intent.release', { intent: lost, token: c.claim.token }, as('worker-3'));
	expect(await task(lost)).toMatchObject({
		state: 'failed',
		says: 'cloud worker stopped before READY'
	});
});

test('a named session gets it with its next call, and no other session does', async () => {
	const a = as('aaaaaaaa-session');
	const b = as('bbbbbbbb-session');
	for (const s of [a, b])
		await run('trace.append', { intent: await idea('Sign'), kind: 'note', title: 'Here' }, s);
	expect(await run('intent.live_tasks')).toMatchObject({ kind: 'stream' });
	const list = (await run('agent.list', {}, a)) as { name: string; you?: true }[];
	expect(list.find((x) => x.you)?.name).toBe('session:aaaaaaaa');
	expect(JSON.stringify(list)).not.toContain(a.session!);
	const id = await idea('For this session');
	const r = await delegate(id, 'session:aaaaaaaa');
	expect(r).toMatchObject({ says: 'waiting for session aaaaaaaa', task: { state: 'submitted' } });
	expect(asks).toEqual([]);
	await delegate(id, 'session:aaaaaaaa');
	expect((await execute(b, id)) as object).not.toHaveProperty('board');
	const told = (await execute(a, id)) as { board?: { intent: string; messages: object[] }[] };
	expect(told.board).toEqual([
		{
			intent: await name(id),
			messages: [expect.objectContaining({ body: expect.stringContaining('Note: Small') })]
		}
	]);
	expect((await execute(a, id)) as object).not.toHaveProperty('board');
	await expect(run('intent.claim', { intent: id }, b)).rejects.toThrow('delegated: session aaaa');
	await expect(delegate(id, 'cloud-worker')).rejects.toThrow('withdraw that first');
	await run('intent.claim', { intent: id }, a);
	expect((await task(id)).state).toBe('working');

	const unread = await idea('Taken back unread');
	await delegate(unread, 'session:bbbbbbbb');
	expect((await delegate(unread, null)).says).toContain('never read it');
	expect((await execute(b, id)) as object).not.toHaveProperty('board');
});

test('a session live has not heard from is said to be silent, or unknown', async () => {
	const id = await idea('For a quiet session');
	await run('trace.append', { intent: id, kind: 'note', title: 'Here' }, as('cccccccc-session'));
	await sql("update trace set at = now() - interval '5 hours' where session = 'cccccccc-session'");
	expect((await delegate(id, 'session:cccccccc')).says).toMatch(/last heard .*may not run/);
	await expect(delegate(id, 'session:dddddddd')).rejects.toThrow(/unknown_agent: .*dddddddd/);
});

test('a landing, the schedule, a webhook and a failed run start nothing', async () => {
	const id = await idea('Only noted');
	await run('intent.delegate', { intent: id, to: 'claude' });
	const { transaction } = await import('../api/ops/tx');
	// Reserved and then the process died: no pass picks it up.
	const lost = await idea('Process died');
	await transaction(ctx, (t) =>
		t.db.query(
			`insert into forge_outbox(key,kind,adapter,body,error) values('agent:'||$1||'#1','start','agents',
			 jsonb_build_object('kind','start','intent',$1::text,'agent','cloud-worker','n',1),null)`,
			[lost]
		)
	);
	const live = { ...ctx, env: 'live' };
	const { applyDelivery } = await import('../api/ops/github-events');
	const main = claims.main('a'.repeat(40));
	for (const conclusion of ['failure', 'success'])
		await applyDelivery(live, 'main', 'workflow_run', {
			action: 'completed',
			workflow_run: {
				name: 'CI',
				event: main.event,
				head_branch: 'main',
				conclusion,
				head_sha: main.sha
			}
		});
	const { drainJob } = await import('../api/ops/forge-outbox');
	const { wake } = await import('../api/ops/advance');
	const { keepTicks } = await import('../api/ops/actor-ticks');
	const { run: pass } = await import('../api/ops/actors');
	await keepTicks(live);
	await pass(live, { budgetMs: 5000 });
	await wake(live);
	await drainJob(live);
	const need = await idea('Lands');
	await run('intent.needs', { intent: id, needs: [{ intent: need }] });
	await run('intent.needs', { intent: id, needs: [] });
	expect(asks).toEqual([]);
	expect((await starts(lost))[0]).toMatchObject({ sent_at: null });
	await sql('delete from forge_outbox where key=$1', [`agent:${lost}#1`]);
});

test('no token appears in a log, an error, a trace, an answer or the outbox', async () => {
	const lines: string[] = [];
	const keep = (...a: unknown[]) => void lines.push(a.map(String).join(' '));
	const was = { log: console.log, error: console.error, warn: console.warn };
	Object.assign(console, { log: keep, error: keep, warn: keep });
	const said: unknown[] = [];
	try {
		for (const reply of [200, 401, 500, 0]) {
			answer = () => {
				if (!reply) throw new Error(`Bearer ${SECRET}-1`);
				return new Response(`${SECRET}-1`, { status: reply });
			};
			const id = await idea(`Answer ${reply}`);
			said.push(await delegate(id, 'cloud-worker'), await run('intent.get', { intent: id }));
			said.push(await delegate(id, null).catch(String));
		}
	} finally {
		Object.assign(console, was);
	}
	said.push(await run('agent.list'), await sql('select * from forge_outbox'));
	said.push(await sql('select title,description,summary,data from trace'), lines);
	expect(JSON.stringify(said)).not.toContain(SECRET);
});
