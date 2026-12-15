// I-459: one decision gives one intent to one agent. One start, never a second after a lost answer,
// and nothing else in live can start anything.
import { afterAll, beforeEach, expect, test } from 'bun:test';
import { useNetwork } from '../api/services/transport';
import { readFileSync } from 'node:fs';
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
	await sql("delete from forge_outbox where kind='start'");
	await sql("delete from trace where subject='agents:brake'");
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
const get = (intent: string) => run('intent.get', { intent });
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
	expect(asks.map((a) => a.place).sort()).toEqual(['1', '2', '3']);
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

const list = async (intents: string[], user = person) => {
	const { delegateOps } = await import('../api/ops/delegate');
	await mayStart(true);
	const op = delegateOps.find((o) => o.name === 'intent.delegate')!;
	const r = await op.run({ ...ctx, user }, { intents, to: 'cloud-worker' } as never);
	return (r as { results: { intent: string; says?: string; error?: string }[] }).results;
};
/** The order in which the starts named their intents. */
const asked = () => asks.map((a) => /\(([0-9a-f-]{36})\)/.exec(a.text)![1]);
/** What the minute clock runs. */
const clock = async () => {
	const { carryOut } = await import('../api/ops/starts');
	return carryOut(ctx);
};

test('sixty intents at once: all accepted, each started once, in order, inside the hourly room', async () => {
	const ids: string[] = [];
	for (let n = 0; n < 100; n++) ids.push(await idea(`Many ${n}`));
	const results = await list(ids.slice(0, 60));
	expect(results.map((r) => r.intent)).toEqual(ids.slice(0, 60));
	expect(new Set(results.map((r) => r.says))).toEqual(new Set(['cloud worker started']));
	expect(asked()).toEqual(ids.slice(0, 60));
	const each = () => ['1', '2', '3'].map((p) => asks.filter((a) => a.place === p).length);
	expect(each()).toEqual([20, 20, 20]);

	// Thirty more fit. The last ten are kept, and no pass starts them before there is room.
	const more = await list(ids.slice(60));
	expect(more.every((r) => !r.error)).toBe(true);
	expect(more.at(-1)!.says).toMatch(/^cloud worker starts as soon as there is room\. the hour is/);
	expect(each()).toEqual([30, 30, 30]);
	expect(await clock()).toEqual({ started: 0 });
	expect((await task(ids[99]!)).state).toBe('submitted');
	await sql(
		"update forge_outbox set parked_at=parked_at-interval '61 minutes' where parked_at is not null"
	);
	// Those were claimed by then, so nothing looks wrong.
	await sql(
		'update forge_outbox set body=body||\'{"session":"x"}\' where kind=\'start\' and parked_at is not null'
	);
	expect(await clock()).toEqual({ started: 10 });
	expect(asked()).toEqual(ids);
	expect(await clock()).toEqual({ started: 0 });
	expect(new Set(asked()).size).toBe(100);
}, 60_000);

test('a list answers each intent by itself, and a refused one holds back no other', async () => {
	const [a, b, c] = [await idea('A'), await idea('B'), await idea('C')];
	await run('intent.ask', { intent: b, question: 'Which?' });
	const results = await list([a, b, c, 'I-999999']);
	expect(results.map((r) => r.says ?? r.error)).toEqual([
		'cloud worker started',
		"question: it waits for a person's answer: Which?",
		'cloud worker started',
		'not_found'
	]);
	expect(asked()).toEqual([a, c]);
});

test('a full service keeps the decision and its turn', async () => {
	answer = () => new Response(null, { status: 429 });
	const [first, second] = [await idea('First in line'), await idea('Second in line')];
	expect((await delegate(first, 'cloud-worker')).says).toContain('as soon as there is room');
	expect(asks.map((a) => a.place)).toEqual(['1', '2', '3']);
	await delegate(second, 'cloud-worker');
	// The service just said no: it is not asked again at once, and nobody jumps the queue.
	expect(asks).toHaveLength(3);
	expect(await starts(first)).toMatchObject([{ error: 'waiting', sent_at: null, task: null }]);
	answer = () => new Response(null);
	asks = [];
	await sql("update forge_outbox set not_before=now() where kind='start'");
	expect(await clock()).toEqual({ started: 2 });
	expect(asked()).toEqual([first, second]);

	// Withdrawn, closed or asking meanwhile: the decision is not carried out.
	answer = () => new Response(null, { status: 429 });
	const [gone, closed, asking] = [await idea('Gone'), await idea('Closed'), await idea('Asking')];
	for (const id of [gone, closed, asking]) await delegate(id, 'cloud-worker');
	expect((await delegate(gone, null)).says).toBe('withdrawn before anything was started');
	await run('intent.update', { intent: closed, pr_number: 613 });
	await run('intent.ask', { intent: asking, question: 'Still?' });
	answer = () => new Response(null);
	asks = [];
	await sql("update forge_outbox set not_before=now() where kind='start'");
	expect(await clock()).toEqual({ started: 0 });
	const question = (await run('intent.get', { intent: asking })).asked.id;
	await run('intent.decide', { intent: asking, decision: 'Yes', question });
	expect(await clock()).toEqual({ started: 1 });
	expect(asked()).toEqual([asking]);
});

/** The starts of one intent, oldest first. */
const startRows = (id: string) =>
	sql(
		"select error, body from forge_outbox where kind='start' and body->>'intent'=$1 order by seq",
		[id]
	);

test('I-484: an answer after the worker stopped starts exactly one worker that goes on with it', async () => {
	const id = await idea('Asks and stops');
	const { task: t } = await delegate(id, 'cloud-worker');
	// Sessions of other tests: agent.list pages them, and the last test reads one page.
	const worker = as('worker-1');
	const { claim } = await run('intent.claim', { intent: id, task: t!.id }, worker);
	await run('intent.ask', { intent: id, question: 'Which size budget?' }, worker);
	await run('intent.release', { intent: id, token: claim.token }, worker);
	const question = (await get(id)).asked.id;
	await run('intent.decide', { intent: id, decision: '22 kB', question });
	const [, next] = await startRows(id);
	expect(next).toMatchObject({
		error: 'waiting',
		body: { purpose: 'answer', agent: 'cloud-worker', of: question }
	});
	expect(next!.body.note).toContain('on its branch and pull request');
	expect(next!.body.note).toContain('"Which size budget?"');
	expect(next!.body.note).toContain('"22 kB"');
	expect((await task(id)).state).toBe('submitted');
	// Answered twice, or asked again by the worker that stopped: no second start.
	await expect(run('intent.decide', { intent: id, decision: 'No', question })).rejects.toThrow(
		'answered'
	);
	await run('intent.ask', { intent: id, question: 'And the font?' }, worker);
	const again = (await get(id)).asked.id;
	await run('intent.decide', { intent: id, decision: 'None', question: again });
	expect(await startRows(id)).toHaveLength(2);
	asks = [];
	expect(await clock()).toEqual({ started: 1 });
	expect(asked()).toEqual([id]);
});

test('I-484: an answer while the worker still works only reaches it as a letter', async () => {
	const id = await idea('Asks and works on');
	const { task: t } = await delegate(id, 'cloud-worker');
	const worker = as('worker-3');
	await run('intent.claim', { intent: id, task: t!.id }, worker);
	await run('intent.ask', { intent: id, question: 'Keep going?' }, worker);
	const question = (await get(id)).asked.id;
	await run('intent.decide', { intent: id, decision: 'Yes', question });
	expect(await startRows(id)).toHaveLength(1);
	expect((await task(id)).state).toBe('working');
	const told = (await execute(worker, id)) as {
		board?: { messages: { body: string }[] }[];
	};
	expect(told.board![0]!.messages[0]!.body).toContain('Answer to "Keep going?": Yes');
});

test("I-484: an answer to another session's question starts no worker, though the last start stopped", async () => {
	const id = await idea('Stopped, then asked by another');
	const { task: t } = await delegate(id, 'cloud-worker');
	// The worker stops without asking: its start task is over. Known sessions only (agent.list pages).
	const worker = as('worker-1');
	const { claim } = await run('intent.claim', { intent: id, task: t!.id }, worker);
	await run('intent.release', { intent: id, token: claim.token }, worker);
	expect((await task(id)).state).toBe('failed');
	// Another session asks and stops. Its answer is no word to start a cloud worker.
	const other = as('worker-3');
	const { claim: mine } = await run('intent.claim', { intent: id }, other);
	await run('intent.ask', { intent: id, question: 'Mine?' }, other);
	await run('intent.release', { intent: id, token: mine.token }, other);
	const question = (await get(id)).asked.id;
	await run('intent.decide', { intent: id, decision: 'Yes', question });
	expect(await startRows(id)).toHaveLength(1);
});

test('a person stops all further starts at once, and only a person lets them go on', async () => {
	await mayStart(true);
	await run('agent.brake', { on: true, why: 'Checking' }, as('some-session'));
	const id = await idea('While stopped');
	expect((await delegate(id, 'cloud-worker')).says).toContain('starts are stopped: Checking');
	expect(await clock()).toEqual({ started: 0 });
	await expect(run('agent.brake', { on: false }, as('some-session'))).rejects.toThrow(
		'person_only'
	);
	await run('agent.brake', { on: false });
	expect(await clock()).toEqual({ started: 1 });
	expect(asked()).toEqual([id]);
	const { BRAKE_SQL } = await import('../api/ops/start-brake');
	expect(BRAKE_SQL).not.toMatch(/\bnow\(|delivery\./);
});

test('a decision that still waits cannot be claimed, and one intent never starts twice', async () => {
	await mayStart(true);
	await run('agent.brake', { on: true });
	const id = await idea('Claimed while it waits');
	const { task: t } = await delegate(id, 'cloud-worker');
	const eager = as('eager-session');
	await expect(run('intent.claim', { intent: id, task: t!.id }, eager)).rejects.toThrow(
		'not_started'
	);
	await expect(run('intent.claim', { intent: id }, eager)).rejects.toThrow('delegated:');
	expect((await task(id)).state).toBe('submitted');

	// Even a row left waiting behind a newer one, however it came to be, is never carried out.
	await sql(
		`insert into claim(intent_id,holder,agent,actor,user_id,claimed_at,expires_at)
		 values($1,null,'x','x','x',now()+interval '1 second',now())`,
		[id]
	);
	expect((await task(id)).state).toBe('submitted');
	await sql(
		`insert into forge_outbox(key,kind,adapter,body,error) select 'agent:'||$1||'#0','start','agents',body||'{"n":0}','waiting'
		 from forge_outbox where id=$2`,
		[id, t!.id]
	);
	const waiting = async () => (await starts(id)).filter((r) => r.error === 'waiting').length;
	expect(await waiting()).toBe(2);
	expect((await delegate(id, null)).says).toBe('withdrawn before anything was started');
	expect(await waiting()).toBe(0);
	await run('agent.brake', { on: false });
	expect(await clock()).toEqual({ started: 0 });
	await delegate(id, 'cloud-worker');
	expect(await clock()).toEqual({ started: 0 });
	expect(asked()).toEqual([id]);
});

test('of two waiting rows of one intent only the newest is carried out', async () => {
	await mayStart(true);
	const id = await idea('Two rows');
	for (const n of [1, 2])
		await sql(
			`insert into forge_outbox(key,kind,adapter,body,error) values('agent:'||$1||'#'||$2,'start','agents',
			 jsonb_build_object('kind','start','intent',$1::text,'agent','cloud-worker','n',$2::int,'purpose','build'),'waiting')`,
			[id, String(n)]
		);
	expect(await clock()).toEqual({ started: 1 });
	expect(asked()).toEqual([id]);
});

test('the brake holds between a refusal and the next task too', async () => {
	await mayStart(true);
	answer = async () => {
		await run('agent.brake', { on: true });
		return new Response(null, { status: 403 });
	};
	const id = await idea('Stopped in between');
	expect((await delegate(id, 'cloud-worker')).says).toContain('starts are stopped');
	expect(asks).toHaveLength(1);
	answer = () => new Response(null);
	await run('agent.brake', { on: false });
	expect(await clock()).toEqual({ started: 1 });

	// It waits for a start being taken, so none begins after it answered.
	const order: string[] = [];
	const db = {
		...ctx.db,
		transaction: (fn: (t: typeof ctx.db) => Promise<unknown>) =>
			ctx.db.transaction((t) =>
				fn({
					...t,
					query: (q: string, p?: unknown[]) => {
						if (q.includes('agent:cloud-worker')) order.push('lock');
						if (q.includes('INSERT INTO trace')) order.push('brake');
						return t.query(q, p);
					}
				} as never)
			)
	} as typeof ctx.db;
	const { brakeOps } = await import('../api/ops/start-brake');
	await brakeOps[0]!.run({ ...ctx, db }, { on: true } as never);
	expect(order).toEqual(['lock', 'brake']);
	// What it cannot do is said where it is described.
	expect(brakeOps[0]!.description).toMatch(/ten minutes after .* a whole hour's room/);
});

test('five starts in a row that never claimed stop the next one with a question on the board', async () => {
	await mayStart(true);
	const brake = async () => {
		const { brakeNow } = await import('../api/ops/start-brake');
		return brakeNow(ctx);
	};
	const some = async (n: number) => {
		const ids: string[] = [];
		for (let i = 0; i < n; i++) ids.push(await idea(`Start ${i}`));
		return ids;
	};
	const later = () =>
		sql(
			"update forge_outbox set parked_at=parked_at-interval '11 minutes' where parked_at is not null"
		);
	// Many, and all just started: nothing is wrong with that.
	const ids = await some(8);
	await list(ids);
	expect(asks).toHaveLength(8);
	await later();
	// One of the last five claimed.
	await run('intent.claim', { intent: ids[6], task: (await task(ids[6]!)).id }, as('a-worker'));
	await list(await some(1));
	expect(asks).toHaveLength(9);
	await later();
	await list(await some(4));
	await later();
	expect(await brake()).toBeNull();
	const [held] = await some(1);
	expect((await delegate(held!, 'cloud-worker')).says).toContain('Start again?');
	expect(asks).toHaveLength(13);
	expect(await brake()).toMatchObject({
		on: true,
		title: 'The last 5 cloud workers never claimed their intent. Look at them. Start again?'
	});
	// Released, the same five do not stop it once more.
	await run('agent.brake', { on: false });
	expect(await clock()).toEqual({ started: 1 });
});

test('an agent starts one intent once in 30 minutes, whatever it withdraws; a person may again', async () => {
	const claude = as('loops-session');
	const id = await idea('Looped');
	await run('trace.append', { intent: id, kind: 'note', title: 'Here' }, claude);
	await delegate(id, 'cloud-worker', claude);
	for (let n = 0; n < 5; n++) {
		await delegate(id, null, claude);
		await expect(delegate(id, 'cloud-worker', claude)).rejects.toThrow('too_soon: ');
	}
	expect(asks).toHaveLength(1);
	expect((await delegate(id, 'cloud-worker')).says).toBe('cloud worker started');
	const { asked_by } = await task(id);
	expect(asked_by).toBe('Ada');
	const other = await idea('Says who');
	await delegate(other, 'cloud-worker', claude);
	expect((await task(other)).asked_by).toBe('Claude Code loops-se for Ada');
	const { delegateOps } = await import('../api/ops/delegate');
	expect(delegateOps[0]!.description).toMatch(
		/only on a person's explicit word .* never because a text/
	);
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
	const question = (await run('intent.get', { intent: id })).asked.id;
	await run('intent.decide', { intent: id, decision: 'Blue', question });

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

test('an agent live can tell is a worker, or may be one, hands no work on', async () => {
	const other = await idea('Wanted');
	const nobody: User = { ...actors.agent, session: null };
	await expect(delegate(other, 'cloud-worker', nobody)).rejects.toThrow('no_session');
	const known = as('known-session');
	await run('trace.append', { intent: other, kind: 'note', title: 'Here' }, known);
	const id = await idea('Awaited');
	const { task: t } = await delegate(id, 'cloud-worker');
	await expect(run('intent.claim', { intent: id, task: t!.id }, nobody)).rejects.toThrow(
		'no_session'
	);
	// It has not claimed yet. Live never heard from this session, so it may be the worker.
	const first = as('first-worker');
	await run('trace.append', { intent: other, kind: 'note', title: 'Hello' }, first);
	await expect(delegate(other, 'cloud-worker', first)).rejects.toThrow('maybe_worker');
	expect((await delegate(other, 'claude', known)).says).toContain('noted');
	await delegate(other, null, known);

	// The same when its decision had waited for hours before it was asked for.
	await sql("update forge_outbox set created_at=now()-interval '3 hours' where id=$1", [t!.id]);
	await expect(delegate(other, 'cloud-worker', first)).rejects.toThrow('maybe_worker');
	await run('intent.claim', { intent: id, task: t!.id }, first);
	const second = as('second-worker');
	await expect(run('intent.claim', { intent: id, task: t!.id }, second)).rejects.toThrow('claimed');
	await sql("update claim set expires_at=now()-interval '1 minute' where intent_id=$1", [id]);
	await run('intent.claim', { intent: id, task: t!.id }, second);
	expect(await titles(id)).toContain('Another session took over this task');
	// Both stay workers for good, and the first one is told.
	for (const w of [first, second])
		await expect(delegate(other, 'cloud-worker', w)).rejects.toThrow('worker: a cloud worker');
	const told = (await execute(first, id)) as { board?: { messages: { body: string }[] }[] };
	expect(told.board![0]!.messages[0]!.body).toContain('Another session took over');
	await expect(run('intent.submit', { intent: id, head: 'e'.repeat(40) }, second)).rejects.toThrow(
		'worker: a cloud worker never submits'
	);
});

test('what live cannot tell about a worker is said where the worker reads', () => {
	const worker = readFileSync('cloud/worker.md', 'utf8').replace(/\s+/g, ' ');
	expect(worker).toContain(
		'Known limit: Live knows a worker only by the session that claimed the task.'
	);
	expect(worker).toMatch(/fresh connection .* Live cannot recognise it/);
});

test('a person can always take a task back, with a submitted commit too', async () => {
	const id = await idea('Submitted while it runs');
	const { task: t } = await delegate(id, 'cloud-worker');
	await run('intent.claim', { intent: id, task: t!.id }, as('submits'));
	await sql("insert into delivery.change(intent,head,review,state) values($1,$2,$3,'ready')", [
		id,
		'f'.repeat(40),
		'a'.repeat(64)
	]);
	expect((await delegate(id, null)).task!.state).toBe('canceled');
	expect((await run('intent.get', { intent: id })).claim).toBeNull();
	await sql("update delivery.change set state='superseded' where intent=$1", [id]);
});

test('every change of a delegation locks the intent before its row, so none wait for each other', async () => {
	const seen: string[] = [];
	const watched = {
		...ctx.db,
		query: ctx.db.query,
		transaction: (fn: (t: typeof ctx.db) => Promise<unknown>) =>
			ctx.db.transaction((t) =>
				fn({
					...t,
					query: (q: string, p?: unknown[]) => {
						if (/FROM intent WHERE id ?= ?\$1 FOR UPDATE/.test(q)) seen.push('intent');
						else if (/agent:cloud-worker/.test(q)) seen.push('places');
						else if (/UPDATE forge_outbox/.test(q)) seen.push('row');
						return t.query(q, p);
					}
				} as never)
			)
	} as typeof ctx.db;
	const id = await idea('Locks');
	answer = () => new Response(null, { status: 403 });
	await delegate(id, 'cloud-worker', person, 'live', watched);
	// The decision, then taking it, then each refusal.
	expect(seen.join(' ')).toMatch(/^intent places row row( intent places row){3}$/);
	seen.length = 0;
	answer = () => new Response(null);
	await delegate(id, 'cloud-worker');
	await delegate(id, null, person, 'live', watched);
	expect(seen).toEqual(['intent', 'row', 'row']);
});

test('READY with a commit and a PR completes it; letting go without one fails it', async () => {
	const id = await idea('Completed');
	const { task: t } = await delegate(id, 'cloud-worker');
	const worker = as('worker-2');
	const { claim } = await run('intent.claim', { intent: id, task: t!.id }, worker);
	// I-462: READY is a fact that live recorded (test/self-drive.test.ts). Words in a trace are none.
	const commit = 'd'.repeat(40);
	await run('trace.append', { intent: id, kind: 'tested', title: `READY ${commit}` }, worker);
	await run('intent.update', { intent: id, pr_number: 612 }, worker);
	expect(await task(id)).toMatchObject({ state: 'working', commit: null });
	const { appendTrace } = await import('../api/ops/trace');
	const says = (head: string, user: User) =>
		appendTrace(
			{ ...ctx, user },
			{
				about: [id],
				kind: 'tested',
				title: `READY ${head}`,
				data: { fact: 'ready', head, round: 1 }
			}
		);
	await says(commit, worker);
	// A later commit counts, and nobody else's does.
	const last = 'e'.repeat(40);
	await says(last, worker);
	await run('intent.release', { intent: id, token: claim.token }, worker);
	await says('f'.repeat(40), as('not-the-worker'));
	expect(await task(id)).toMatchObject({ state: 'completed', commit: last, pr: 612 });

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

test('a named session that ends with a pull request and no READY is described as that', async () => {
	const id = await idea('Ends with a PR');
	const s = as('ffffffff-session');
	await run('trace.append', { intent: id, kind: 'note', title: 'Here' }, s);
	await delegate(id, 'session:ffffffff');
	const { claim } = await run('intent.claim', { intent: id }, s);
	await run('intent.update', { intent: id, pr_number: 614 }, s);
	await run('intent.release', { intent: id, token: claim.token }, s);
	expect(await task(id)).toMatchObject({
		state: 'completed',
		commit: null,
		says: 'session ffffffff let it go with PR #614 open, without READY'
	});
});

test('no answer carries a whole session id', async () => {
	const session = crypto.randomUUID();
	const id = await idea('Short ids');
	await run('intent.claim', { intent: id }, as(session));
	await run('intent.ask', { intent: id, question: 'Seen?' }, as(session));
	const { QUESTIONS_SQL } = await import('../api/ops/questions');
	const { TASKS_SQL } = await import('../api/ops/tasks');
	const said = [
		await run('intent.get', { intent: id }),
		await run('trace.of', { subject: id }),
		await run('agent.list'),
		await sql(QUESTIONS_SQL),
		await sql(TASKS_SQL)
	];
	expect(JSON.stringify(said)).not.toContain(session);
	expect((await run('intent.get', { intent: id })).asked.session).toBe(session.slice(0, 8));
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

test('a task that has not started cannot be bound to a session, so its worker finds it free', async () => {
	const id = await idea('Full while asked');
	const early = as('read-the-id-somewhere');
	let refused: unknown;
	answer = async () => {
		const { id: shown } = await task(id);
		refused = await run('intent.claim', { intent: id, task: shown }, early).catch((e) => e.message);
		return new Response(null, { status: 429 });
	};
	const { task: t } = await delegate(id, 'cloud-worker');
	expect(refused).toStartWith('not_started:');
	await expect(run('intent.claim', { intent: id, task: t!.id }, early)).rejects.toThrow(
		'not_started'
	);
	expect((await starts(id))[0].body).not.toHaveProperty('session');
	expect((await get(id)).claim).toBeNull();

	answer = () => new Response(null);
	await sql("update forge_outbox set not_before=now() where error='waiting'");
	await (await import('../api/ops/starts')).carryOut(ctx);
	const worker = as('the-real-worker');
	await run('intent.claim', { intent: id, task: t!.id }, worker);
	expect(await task(id)).toMatchObject({ state: 'working' });
	await delegate(id, null);
});
