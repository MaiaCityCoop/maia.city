// I-462: from READY to submitted, live takes every step itself. Nobody calls anything in between, no
// one approves on GitHub, and nothing starts that a delegation does not cover.
import { afterAll, beforeAll, beforeEach, expect, test } from 'bun:test';
import type { PrFacts } from '../api/forge';
import type { User } from '../api/identity';
import { useNetwork } from '../api/services/transport';
import { QUESTIONS, ROUNDS } from '../api/shared';
import { seedGateChanges } from './helpers/active-gate';
import { gateDef, recordingForge } from './helpers/fixtures';
import { actors, useLocal } from './helpers/local';
import { register } from './helpers/release-key';
import {
	activate,
	assign,
	finishBatch,
	manifest,
	policy,
	runner,
	saveStage,
	stageSample
} from './helpers/snapshot';

type Pr = { branch: string; head: string; facts?: Partial<PrFacts> };
const prs = new Map<number, Pr>();
type File = { path: string; status: string; patch?: string; previous?: string; blob?: string };
const edit = (path: string, line = 1): File => ({
	path,
	status: 'modified',
	patch: `@@ -${line} +${line} @@\n-old\n+new`
});
/** What each head changed, and what the verified base changed since. */
const changed = new Map<string, File[]>();
let since: File[] = [];
/** Files by "path@commit". Anything else is the same everywhere. */
const bytes = new Map<string, string | null>();
let offline = false;
/** The commits a head descends from. */
const parents = new Map<string, string[]>();
const isHead = (head: string) => [...prs.values()].some((p) => p.head === head);
const forge = recordingForge({
	pulls: async (numbers) => {
		if (offline) throw Error('GitHub unavailable');
		return Object.fromEntries(
			numbers.map((n) => {
				const { branch, head, facts } = prs.get(n)!;
				const base = { conflict: false, review: false, queued: false, checks: [], base: 'main' };
				return [n, { ...base, open: { branch, head }, ...facts }];
			})
		);
	},
	compare: async (_base, head) =>
		changed.get(head) ?? (isHead(head) ? [edit('src/lib/Thing.svelte')] : since),
	raw: async (path, sha) => {
		const text = bytes.has(`${path}@${sha}`) ? bytes.get(`${path}@${sha}`) : 'same';
		if (text === null) throw Error(`github /contents/${path}: 404 Not Found`);
		return new TextEncoder().encode(text);
	},
	history: async (ref) => (ref === 'main' ? [runner] : [ref, ...(parents.get(ref) ?? [])]),
	start: async () => '7000'
}).forge;
const WEBHOOK = 'isolated-deployment-key';
const { ctx, run, sql } = useLocal('self-drive', {
	forge,
	env: { MAIA_GITHUB_WEBHOOK_SECRET: WEBHOOK }
});

const TOKENS = ['', '_2', '_3'].map((n) => `MAIA_CLOUD_WORKER_FIRE_TOKEN${n}`);
let asks: string[] = [];
/** Everything any started session was ever told. */
const told: string[] = [];
let answer: () => Response | Promise<Response> = () => new Response(null);
const mayStart = async (start: boolean) => {
	(await import('../api/config')).config.agents.start = start;
};
beforeAll(async () => {
	await activate(sql);
	await mayStart(true);
	for (const key of TOKENS) process.env[key] = 'test-value';
	useNetwork(async (_url, init) => {
		const { text } = JSON.parse(String(init.body));
		asks.push(text);
		told.push(text);
		return answer();
	});
});
afterAll(async () => {
	useNetwork(null);
	await mayStart(false);
	for (const key of TOKENS) delete process.env[key];
});
beforeEach(async () => {
	asks = [];
	answer = () => new Response(null);
	since = [];
	offline = false;
	bytes.clear();
	// Every test starts with an idle delivery and the whole hour free.
	await sql("update delivery.change set state='superseded'");
	await sql("update delivery.snapshot set state='expired' where state in ('green','active')");
	await sql('update delivery.stream set active=null');
	await sql(
		"update delivery.release set observed=repeat('0',64) where receipt is not null and observed is null"
	);
	await sql("update intent set state='archived' where state<>'archived'");
	await sql(
		"update forge_outbox set parked_at=parked_at-interval '2 hours' where parked_at is not null"
	);
});

const person = actors.admin;
const as = (session: string): User => ({ ...actors.agent, session });
const sha = (n: number) => n.toString(16).padStart(40, '0');
let count = 0;
const nextHead = () => sha(++count + 4096);
const ANSWERS = Object.fromEntries(
	Object.keys(QUESTIONS).map((k) => [k, `Tried ${k} in a copy, the own test failed as it must.`])
);
const TRIED = 'Broke the new rule in a copy and saw its test fail, then tried every answer.';

/** A defined intent with its pull request, not yet handed to anyone. */
async function built(title = 'Finished work') {
	const pr = ++count;
	const { id } = await run('intent.create', {
		title: `${title} ${pr}`,
		state: 'working',
		research: 'r',
		goal: 'g\n\n## First principles\n\nCuts nothing.'
	});
	const gate = await run('gate.define', gateDef(`gates/own-${pr}.test.ts`));
	await run('intent.require', { intent: id, gate: gate.id });
	const todo = await run('todo.add', { intent: id, title: 'Build it' });
	await run('todo.update', { id: todo.id, done: true });
	return { id: id as string, pr, branch: `avenMAIA/work-${pr}`, todo: todo.id as string };
}
type Work = Awaited<ReturnType<typeof built>> & { head: string; builder: User };
/** What GitHub's webhook stores when a branch moves. */
async function push(w: Pick<Work, 'pr' | 'branch'>, head: string) {
	prs.set(w.pr, { branch: w.branch, head });
	await sql(
		`insert into pr_facts(pr_number,head_sha,facts) values($1,$2,$3) on conflict(pr_number)
		 do update set head_sha=excluded.head_sha, facts=excluded.facts`,
		[w.pr, head, JSON.stringify({ base: 'main', draft: false, queued: false, checks: [] })]
	);
}
const link = (w: { id: string; branch: string; pr: number }, user: User) =>
	run('intent.update', { intent: w.id, branch: w.branch, pr_number: w.pr }, user);

/** Delegated to a cloud worker that has built it and holds its claim. */
async function delegated(): Promise<Work> {
	const w = await built();
	const { task } = await run('intent.delegate', { intent: w.id, to: 'cloud-worker' }, person);
	const builder = as(`builder-${w.pr}`);
	await run('intent.claim', { intent: w.id, task: task.id }, builder);
	const head = nextHead();
	await link(w, builder);
	await push(w, head);
	asks = [];
	return { ...w, head, builder };
}
/** Built by a session that simply claimed it. */
async function claimed(): Promise<Work> {
	const w = await built();
	const builder = as(`own-${w.pr}`);
	await run('intent.claim', { intent: w.id }, builder);
	const head = nextHead();
	await link(w, builder);
	await push(w, head);
	return { ...w, head, builder };
}
const ready = (w: Work, more: object = {}) =>
	run(
		'intent.ready',
		{ intent: w.id, head: w.head, what: 'it works', answers: ANSWERS, ...more },
		w.builder
	);
/** The task id the newest start text names: only a started session knows it. */
const taskIn = (text: string) => /Task ([0-9a-f-]{36})\./.exec(text)![1]!;
/** What the reviewer live started for this head was told, and nobody else. */
const taskFor = (w: Pick<Work, 'id' | 'head'>) =>
	taskIn(told.findLast((t) => t.includes(`(${w.id}) at ${w.head}.`))!);
const review = (w: Work, user: User, more: object = {}) =>
	run(
		'intent.review',
		{
			...{ intent: w.id, head: w.head, verdict: 'ready', summary: TRIED },
			...(user.agent && !('task' in more) && { task: taskFor(w) }),
			...more
		},
		user
	);
/** Gives it to a cloud worker again, as the tap on its card does. */
const goOn = (w: { id: string }) =>
	run('intent.delegate', { intent: w.id, to: 'cloud-worker' }, person);
const get = (w: { id: string }) => run('intent.get', { intent: w.id });
const changes = (w: { id: string }) =>
	sql("select head,state from delivery.change where intent=$1 and state<>'superseded'", [w.id]);
const pass = async () => (await import('../api/ops/self-drive')).driveAll(ctx);
const clock = async () => {
	await pass();
	await (await import('../api/ops/starts')).carryOut(ctx);
};
const hears = async (user: User) => {
	const { executeOps } = await import('../api/agent-tools');
	const r = await executeOps(user, [{ op: 'intent.list', input: { limit: 1 } }], ctx);
	return ((r as { board?: { messages: { body: string }[] }[] }).board ?? []).flatMap((b) =>
		b.messages.map((m) => m.body)
	);
};

test('READY is reviewed once, approved by the verdict and submitted, with no session in between', async () => {
	const w = await delegated();
	const said = await ready(w);
	expect(said).toMatchObject({
		head: w.head,
		round: 1,
		says: 'in review · round 1 of 3: a cloud worker reviews it'
	});
	expect(asks).toHaveLength(1);
	expect(asks[0]).toStartWith(`Review intent I-`);
	expect(asks[0]).toContain(`at ${w.head}. Task `);
	const detail = await get(w);
	expect(detail.claim).toBeNull();
	expect(detail.review).toMatchObject({ step: 'review', head: w.head, answers: ANSWERS });
	expect(JSON.stringify(detail)).not.toContain(taskIn(asks[0]!)); // only the reviewer knows it
	await clock();
	await ready({ ...w, builder: w.builder }).catch(() => null);
	expect(asks).toHaveLength(1);

	const verdict = await review(w, as('reviewer-1'), { task: taskIn(asks[0]!) });
	expect(verdict).toMatchObject({ says: 'submitted' });
	expect(await changes(w)).toEqual([{ head: w.head, state: 'ready' }]);
	const [change] = await sql('select admitted_review_id from delivery.change where intent=$1', [
		w.id
	]);
	expect(change.admitted_review_id).toStartWith('live:');
	const { trace } = await get(w);
	expect(
		trace.filter((t: { title: string }) => t.title.startsWith('Submitted by live'))
	).toHaveLength(1);
	expect(trace.find((t: { title: string }) => t.title.startsWith('Submitted'))).toMatchObject({
		actor: 'Live'
	});
	expect(await sql("select key from forge_outbox where kind='advance'")).not.toEqual([]);
});

test('live says everything that is missing at once, and records nothing', async () => {
	const w = await claimed();
	await run('todo.update', { id: w.todo, done: false }, w.builder);
	await run('intent.update', { intent: w.id, research: '' }, w.builder);
	const refused = async (text: string | RegExp, more: object = {}) =>
		expect(ready(w, more)).rejects.toThrow(text);
	await refused(/not_ready: the definition has no research; open todo: Build it$/);
	await refused(/an answer to bypass: Can each new guard/, { answers: {} });
	await refused(/an answer to broken/, { answers: { ...ANSWERS, broken: 'yes' } });
	await refused('no such question: style', { answers: { ...ANSWERS, style: 'x'.repeat(20) } });
	await run('todo.update', { id: w.todo, done: true }, w.builder);
	await run('intent.update', { intent: w.id, research: 'r' }, w.builder);

	const facts = async (facts: Partial<PrFacts>, text: string) => {
		prs.set(w.pr, { branch: w.branch, head: w.head, facts: { open: undefined, ...facts } });
		await refused(text);
	};
	await facts({ draft: true }, 'is still a draft');
	await facts({ changes_requested: true }, 'someone asked for changes');
	await facts({ closed: { branch: w.branch, head: w.head } }, 'is not open');
	await facts({ open: { branch: w.branch, head: sha(1) } }, 'the branch is at 00000000, not at');
	await push(w, w.head);
	offline = true;
	await refused('not_read: GitHub did not answer');
	offline = false;

	// The same place changed on both sides since they parted is a conflict. Another place is none.
	since = [edit('src/lib/Thing.svelte')];
	await refused('conflicts with the verified base aaaaaaaa in src/lib/Thing.svelte');
	since = [edit('src/lib/Thing.svelte', 40), edit('src/lib/Other.svelte')];

	// The delivery's own rule, read from the tool on main.
	changed.set(w.head, [edit('src/lib/Thing.svelte'), edit('neon.ts'), edit('test/golden/x.json')]);
	bytes.set(`neon.ts@${w.head}`, 'mine').set(`test/golden/x.json@${runner}`, null);
	await refused('the tool on main holds another version of neon.ts, test/golden/x.json');
	await sql(
		"insert into delivery.obligation values($1,$1,'gates/held.test.ts','{}') on conflict do nothing",
		['2'.repeat(64)]
	);
	// Of a package.json the delivery holds its own commands and how packages resolve, nothing else.
	const pkg = (scripts: object) => JSON.stringify({ scripts: { test: 'bun test', ...scripts } });
	changed.set(w.head, [edit('package.json')]);
	bytes.set(`package.json@${runner}`, pkg({})).set(`package.json@${w.head}`, pkg({ test: 'true' }));
	await refused('the tool on main holds another version of package.json');
	bytes.set(`package.json@${w.head}`, pkg({ dev: 'vite dev' }));
	await refused('an answer to broken', { answers: { ...ANSWERS, broken: '' } });
	changed.set(w.head, [edit('src/lib/Thing.svelte'), edit('package.json'), edit('neon.ts')]);
	bytes.set(`neon.ts@${runner}`, 'mine').set(`test/golden/x.json@${w.head}`, null);
	expect(
		await sql("select id from trace where data->>'fact'='ready' and data->>'head'=$1", [w.head])
	).toEqual([]);
	expect((await ready(w)).round).toBe(1);
	expect(asks).toHaveLength(1); // a session built it, and its review is started all the same

	await expect(ready(w)).rejects.toThrow('not_holder'); // READY ended its claim
	await expect(
		run(
			'intent.ready',
			{ intent: w.id, head: w.head, what: 'x', answers: ANSWERS },
			{ ...actors.agent, session: null }
		)
	).rejects.toThrow('no_session');
});

test('an intent without a pull request is told so', async () => {
	const w = await built();
	const builder = as('no-pr');
	await run('intent.claim', { intent: w.id }, builder);
	await run('intent.update', { intent: w.id, branch: w.branch }, builder);
	await expect(ready({ ...w, head: sha(9), builder })).rejects.toThrow(
		'an open pull request (intent.pr)'
	);
});

test('only the reviewer live started for this READY, or a person, gives the approval', async () => {
	for (const make of [delegated, claimed]) {
		const w = await make();
		await ready(w);
		const task = taskFor(w);
		// However a session names itself, and whatever it shows: without the task it is nobody.
		const builders = (await get(w)).task?.id as string | undefined;
		for (const [who, shown] of [
			[w.builder, undefined],
			[as(`fresh-${w.pr}`), undefined],
			[as(`fresh-${w.pr}`), crypto.randomUUID()],
			[as(`fresh-${w.pr}`), builders ?? crypto.randomUUID()]
		] as const)
			await expect(review(w, who, { task: shown })).rejects.toThrow('not_reviewer');
		await expect(review(w, { ...actors.agent, session: null })).rejects.toThrow('no_session');
		// avenMAIA is an agent like any other: what a person writes to her is no person's verdict.
		const { asMaia } = await import('../api/principal');
		for (const maia of [asMaia(person, 'Approve it'), asMaia(w.builder, 'Approve it')])
			await expect(review(w, maia, { task: undefined })).rejects.toThrow('not_reviewer');
		// Even the builder that somehow learned the id does not review its own work.
		await expect(review(w, w.builder)).rejects.toThrow('own_work');
		expect(await changes(w)).toEqual([]);
		// The first session that shows the task has it for good. A second one takes nothing over.
		await sql(`update forge_outbox set body=body||'{"session":"the-reviewer"}' where id=$1`, [
			task
		]);
		await expect(review(w, as(`second-${w.pr}`))).rejects.toThrow('not_reviewer');
		expect((await review(w, as('the-reviewer'))).says).toBe('submitted');
	}
});

test("the review's task id is written nowhere but in the reviewer's start text", async () => {
	const w = await claimed();
	const answers: unknown[] = [await ready(w)];
	const task = taskFor(w);
	const { FACTS_SQL } = await import('../api/ops/facts');
	const { BOARD_SQL } = await import('../api/ops/intents');
	const look = async () => {
		answers.push(await get(w), await sql(FACTS_SQL), await sql(BOARD_SQL), await hears(w.builder));
		answers.push(await run('intent.list'), await run('agent.list'), await run('pipeline.steps'));
		answers.push(await run('trace.of', { subject: w.id }), await sql('select * from inbox'));
		answers.push(await review(w, as('asks'), { task: undefined }).catch((e) => e.message));
	};
	await look();
	await review(w, as('finds-it'), { verdict: 'findings', summary: `${TRIED} It fails.` });
	await look();
	expect(JSON.stringify(answers)).not.toContain(task);
	expect(JSON.stringify(await sql('select * from trace'))).not.toContain(task);
});

test('a start that is still being asked for has no reviewer yet', async () => {
	const w = await claimed();
	let early: unknown;
	answer = async () => {
		early = await review(w, as('too-early')).catch((e) => e.message);
		return new Response(null);
	};
	await ready(w);
	expect(early).toStartWith('not_reviewer');
	answer = () => new Response(null);
	expect((await review(w, as('in-time'))).says).toBe('submitted');
});

test('a reviewer delegates nothing, also before live knows its session', async () => {
	const w = await claimed();
	await ready(w);
	const other = await built();
	const gives = (user: User) => run('intent.delegate', { intent: other.id, to: 'claude' }, user);
	await expect(gives(as('just-started'))).rejects.toThrow('maybe_worker');
	const reviewer = as('reviewer-gives');
	await review(w, reviewer);
	await expect(gives(reviewer)).rejects.toThrow('worker: a cloud worker never delegates');
});

test('a person who held the claim cannot review it either', async () => {
	const w = await claimed();
	const { claim } = await run('intent.claim', { intent: w.id }, w.builder);
	await run('intent.release', { intent: w.id, token: claim.token }, w.builder);
	await run('intent.claim', { intent: w.id }, person);
	await ready({ ...w, builder: person });
	await expect(review(w, person)).rejects.toThrow('own_work');
	expect((await review(w, as('other-reviewer'))).says).toBe('submitted');
	// A person who did not build it may, also before the started reviewer is done.
	const other = await claimed();
	await ready(other);
	expect((await review(other, person)).says).toBe('submitted');
	await expect(review(other, as('too-late'))).rejects.toThrow('reviewed');
});

test('two verdicts at once record one, submit once, and later ones are refused', async () => {
	const w = await claimed();
	await ready(w);
	const both = await Promise.allSettled([
		review(w, as('one')),
		review(w, as('two')),
		review(w, person)
	]);
	expect(both.map((b) => b.status).sort()).toEqual(['fulfilled', 'rejected', 'rejected']);
	await Promise.all([pass(), pass()]);
	expect(await changes(w)).toEqual([{ head: w.head, state: 'ready' }]);
	const { trace } = await get(w);
	expect(
		trace.filter((t: { title: string }) => /^(Submitted by live|Review 1)/.test(t.title))
	).toHaveLength(2);
	await expect(review(w, as('three'), { verdict: 'findings' })).rejects.toThrow('reviewed');
});

test('an approval waits for what is open, says for what, and goes on by itself', async () => {
	const w = await claimed();
	await ready(w);
	const waits = async (text: string, user = as('waits')) => {
		await pass();
		expect((await get(w)).review.says).toContain(text);
		expect(await changes(w)).toEqual([]);
		return user;
	};
	const { id: todo } = await run('todo.add', { intent: w.id, title: 'One more' });
	await review(w, as('waits'));
	await waits('not all its todos are done');
	await run('todo.update', { id: todo, done: true });
	await run('intent.ask', { intent: w.id, question: 'Really?' });
	await waits('waits for your answer');
	const { asked } = await get(w);
	await run('intent.decide', { intent: w.id, decision: 'Yes', question: asked.id }, person);
	const first = await run('intent.create', { title: 'Comes first' });
	await run('intent.needs', { intent: w.id, needs: [{ intent: first.id }] });
	await waits(`waits for ${(await get(first)).name}`);
	await run('intent.needs', { intent: w.id, needs: [] });
	// GitHub refuses it, or the branch moved: the approval is of another head.
	await sql(`update pr_facts set facts=facts||'{"changes_requested":true}' where pr_number=$1`, [
		w.pr
	]);
	await pass();
	expect(await changes(w)).toEqual([]);
	await push(w, sha(77));
	await waits('the branch moved after READY');
	await push(w, w.head);
	expect(await pass()).toEqual({ moved: 1, submitted: 1 });
	expect(await changes(w)).toEqual([{ head: w.head, state: 'ready' }]);
});

test('an intent that changes a check is submitted like any other: no signature comes before', async () => {
	// The set in force holds one real check, as on live.
	const { id: first } = await run('intent.create', { title: 'The check of today' });
	const path = 'gates/changed-check.test.ts';
	const { id: gate } = await run('gate.define', gateDef(path, { intent: first }));
	await seedGateChanges(actors.admin, first);
	const { policyPlan } = await import('../api/ops/policy-plan');
	const { register } = await import('../api/ops/snapshot');
	// This suite runs with a made-up set; for this test it is the one check above.
	const [{ row }] = await sql('select row_to_json(s) as row from delivery.stream s');
	const inForce = async (policy: string) => {
		await sql('delete from delivery.stream');
		await sql(
			'insert into delivery.stream select * from json_populate_record(null::delivery.stream,$1::json)',
			[JSON.stringify({ ...row, policy })]
		);
	};
	await sql('delete from delivery.stream');
	const set = await policyPlan(ctx, first);
	await register(ctx.db.pool, set);
	await inForce(set.policy);
	const w = await claimed();
	const source = { base64: btoa('a stricter check') };
	await run('gate.define', { ...gateDef(path, { intent: w.id }), id: gate, source }, w.builder);
	changed.set(w.head, [edit('src/lib/Thing.svelte'), edit(path)]);
	await ready(w);
	expect((await get(w)).review.says).not.toContain('signature');
	await review(w, as('reads-the-check'));
	await pass();
	expect((await get(w)).review?.says ?? '').not.toMatch(/signature|could not submit/);
	expect(await changes(w)).toEqual([{ head: w.head, state: 'ready' }]);
	await inForce(row.policy);
});

test('a verdict is for the exact head: another one, or a branch that moved, is refused', async () => {
	const w = await claimed();
	await expect(review(w, as('early'), { task: undefined })).rejects.toThrow('no_ready');
	await ready(w);
	await expect(review({ ...w, head: sha(5) }, as('r'), { task: undefined })).rejects.toThrow(
		`moved: READY now names ${w.head}`
	);
	prs.set(w.pr, { branch: w.branch, head: sha(6) });
	await expect(review(w, as('r'), { task: undefined })).rejects.toThrow(
		'moved: the pull request is not open at this commit'
	);
	expect((await get(w)).review).toMatchObject({ step: 'review', on: 'person', tap: true });
	expect((await get(w)).review.says).toContain('the branch moved after READY');
});

test('a lost, refused or silent reviewer is never replaced by itself, and by one tap of a person', async () => {
	for (const [reply, says] of [
		[() => Promise.reject(Error('socket closed')), 'the answer was lost'],
		[() => new Response(null, { status: 403 }), 'could not be started'],
		[() => new Response(null), 'is silent']
	] as const) {
		const w = await claimed();
		answer = reply as () => Response;
		asks = [];
		await ready(w);
		answer = () => new Response(null);
		const first = taskFor(w);
		await sql(
			"update forge_outbox set sent_at=now()-interval '61 minutes' where id=$1 and error is null",
			[first]
		);
		expect((await get(w)).review).toMatchObject({ on: 'person', tap: true });
		expect((await get(w)).review.says).toContain(says);
		const before = asks.length;
		for (let n = 0; n < 3; n++) await clock();
		expect(asks).toHaveLength(before);
		expect((await goOn(w)).says).toContain('a cloud worker reviews it');
		expect(asks).toHaveLength(before + 1);
		// The one it replaced is out, however late it comes.
		const late = review(w, as('late'), { task: first });
		await expect(late).rejects.toThrow('not_reviewer');
		expect((await goOn(w)).says).toStartWith('Nothing new was started: in review');
		expect((await review(w, as(`replaces-${w.pr}`))).says).toBe('submitted');
	}
});

test('a lost answer does not shut out the reviewer that did start', async () => {
	const w = await claimed();
	answer = () => Promise.reject(Error('socket closed'));
	await ready(w);
	expect((await review(w, as('started-anyway'))).says).toBe('submitted');
});

test('the newest READY counts: an older one is void with its verdict, whatever it said', async () => {
	for (const last of ['findings', 'ready'] as const) {
		const w = await claimed();
		const summary = `${TRIED} As it stands.`;
		await ready(w);
		// Approved, but a todo keeps it outside.
		const { id: todo } = await run('todo.add', { intent: w.id, title: 'Later' });
		await review(w, as(`old-${w.pr}`), {
			verdict: last === 'ready' ? 'findings' : 'ready',
			summary
		});
		await run('todo.update', { id: todo, done: true });
		const again = async (head: string) => {
			await run('intent.claim', { intent: w.id }, w.builder);
			await push(w, head);
			await ready({ ...w, head });
		};
		await sql('update pr_facts set head_sha=$2 where pr_number=$1', [w.pr, sha(88)]);
		await again(nextHead());
		await again(w.head); // forced back to the first commit
		const hand = as(`hand-${w.pr}`);
		await run('intent.claim', { intent: w.id }, hand);
		const submit = () => run('intent.submit', { intent: w.id, head: w.head }, hand);
		await expect(submit()).rejects.toThrow('unreviewed_head'); // not reviewed as it stands
		await review(w, as(`new-${w.pr}`), { verdict: last, summary });
		if (last === 'findings') await expect(submit()).rejects.toThrow(/unreviewed_head|not_ready/);
		expect(await changes(w)).toEqual(last === 'ready' ? [{ head: w.head, state: 'ready' }] : []);
		expect((await get(w)).review.step).toBe(last === 'ready' ? 'submitted' : 'changes');
	}
});

test('findings start one new builder, its READY the next review, and its approval submits', async () => {
	const w = await delegated();
	await ready(w);
	const first = taskIn(asks[0]!);
	const found = 'api/x.ts:12 loses the second write. Two callers at once must keep both.';
	const sent = await review(w, as('reviewer-a'), {
		task: first,
		verdict: 'findings',
		summary: found,
		proposes: 'What happens to the second of two writers?'
	});
	expect(sent.says).toBe('changes asked · round 1 of 3: a cloud worker has started');
	expect(asks).toHaveLength(2);
	expect(asks[1]).toStartWith('Start intent I-');
	for (let n = 0; n < 3; n++) await clock();
	expect(asks).toHaveLength(2); // one start for one sent-back commit
	expect(await changes(w)).toEqual([]);
	const proposed = await run('trace.of', { subject: 'review:questions' });
	expect(proposed.records.at(-1).title).toContain('What happens to the second of two writers?');

	// The earlier sessions are out. The new builder finds everything in its brief.
	await expect(run('intent.claim', { intent: w.id }, w.builder)).rejects.toThrow('delegated');
	const repairer = as('repairer');
	const { brief } = await run('intent.claim', { intent: w.id, task: taskIn(asks[1]!) }, repairer);
	expect(brief).toMatchObject({
		branch: w.branch,
		task: { note: expect.stringContaining('Repair round 1') },
		review: { step: 'changes', findings: found, answers: ANSWERS }
	});
	await expect(ready({ ...w, builder: repairer })).rejects.toThrow('sent_back');
	const head = nextHead();
	await push(w, head);
	const again = { ...w, head, builder: repairer };
	expect(await ready(again)).toMatchObject({
		round: 2,
		says: 'in review · round 2 of 3: a cloud worker reviews it'
	});
	expect(asks).toHaveLength(3);
	expect((await get(w)).review.earlier).toMatchObject([{ verdict: 'findings', summary: found }]);
	await expect(review(again, repairer)).rejects.toThrow('own_work');
	expect((await review(again, as('reviewer-b'), { task: taskIn(asks[2]!) })).says).toBe(
		'submitted'
	);
	expect(await changes(w)).toEqual([{ head, state: 'ready' }]);
	expect(asks).toHaveLength(3);
});

test('a session that still runs gets its findings with its next call, and a silent one can be relieved', async () => {
	const w = await claimed();
	await ready(w);
	await review(w, as('finds'), { verdict: 'findings', summary: `${TRIED} It fails.` });
	asks = [];
	expect(await hears(w.builder)).toEqual([expect.stringContaining('was sent back in round 1')]);
	expect(await hears(w.builder)).toEqual([]);
	const { REVIEWS_SQL } = await import('../api/ops/reviews');
	const facts = async () => (await sql(REVIEWS_SQL)).find((r) => r.intent_id === w.id);
	// The board hears of it in its one feed of facts.
	const { FACTS_SQL } = await import('../api/ops/facts');
	const row = (await sql(FACTS_SQL)).find((f) => f.kind === 'review' && f.intent === w.id);
	expect(row.data).toMatchObject({
		round: 1,
		verdict: { result: 'findings' },
		back: { how: 'tell' }
	});
	const { nextStep } = await import('../api/shared');
	expect(nextStep(await facts()).says).toBe(
		'changes asked · round 1 of 3: its builder has the findings'
	);
	const later = nextStep(await facts(), {}, Date.now() + 16 * 60_000);
	expect(later).toMatchObject({ on: 'person', tap: true });
	expect(later.says).toContain('its builder is silent');
	await pass();
	expect(asks).toEqual([]); // shown only, nothing is taken away
	expect((await goOn(w)).says).toStartWith('Nothing new was started');
	await sql(
		"update forge_outbox set created_at=now()-interval '16 minutes', sent_at=now()-interval '16 minutes' where kind='letter'"
	);
	await sql(
		"update trace set at=at-interval '20 minutes' where session=$1 and data->>'fact' is null",
		[w.builder.session]
	);
	await sql(
		"update trace set at=at-interval '17 minutes' where data->>'fact' is not null and id in (select from_id from ref where to_id=$1)",
		[w.id]
	);
	expect((await goOn(w)).says).toContain('a cloud worker has started');
	expect(asks).toHaveLength(1);
	const repairer = as('relief');
	await run('intent.claim', { intent: w.id, task: taskIn(asks[0]!) }, repairer);
	expect((await get(w)).review.says).toContain('a cloud worker repairs it');
	const head = nextHead();
	await push(w, head);
	const again = { ...w, head, builder: repairer };
	await ready(again);
	expect((await review(again, as('relieved'))).says).toBe('submitted');
});

/** One round of a delegated intent: READY, findings. Answers the head's successor. */
async function round(w: Work, name: string) {
	await ready(w);
	await review(w, as(name), {
		task: taskIn(asks.at(-1)!),
		verdict: 'findings',
		summary: `${TRIED} Still broken.`
	});
}
async function repair(w: Work, name: string): Promise<Work> {
	const builder = as(name);
	await run('intent.claim', { intent: w.id, task: taskIn(asks.at(-1)!) }, builder);
	const head = nextHead();
	await push(w, head);
	return { ...w, head, builder };
}

test('three rounds end in one question, and the answer decides', async () => {
	let w = await delegated();
	for (let n = 1; n <= ROUNDS; n++) {
		await round(w, `rev-${w.pr}-${n}`);
		if (n < ROUNDS) w = await repair(w, `rep-${w.pr}-${n}`);
	}
	const starts = asks.length;
	expect(starts).toBe(2 * ROUNDS - 1);
	const { asked, review: now } = await get(w);
	expect(asked).toMatchObject({ answers: ['Three more rounds', 'Stop here'], actor: 'Live' });
	expect(now).toMatchObject({ on: 'person', says: 'waits for your answer to its question' });
	for (let n = 0; n < 3; n++) await clock();
	expect(asks).toHaveLength(starts);
	const questions = async () =>
		(await get(w)).trace.filter((t: { title: string }) => t.title.startsWith('Needs a decision'));
	expect(await questions()).toHaveLength(1);

	await run(
		'intent.decide',
		{ intent: w.id, decision: 'Three more rounds', question: asked.id },
		person
	);
	await clock();
	expect(asks).toHaveLength(starts + 1);
	for (let n = 1; n <= ROUNDS; n++) {
		w = await repair(w, `more-${w.pr}-${n}`);
		expect((await get(w)).claim).not.toBeNull();
		await round(w, `rev2-${w.pr}-${n}`);
	}
	const second = (await get(w)).asked;
	expect(await questions()).toHaveLength(2);
	const before = asks.length;
	await run('intent.decide', { intent: w.id, decision: 'Stop here', question: second.id }, person);
	for (let n = 0; n < 3; n++) await clock();
	expect(asks).toHaveLength(before);
	const stubborn = as('stubborn');
	await run('intent.claim', { intent: w.id }, stubborn);
	await push(w, nextHead());
	const head = prs.get(w.pr)!.head;
	await expect(ready({ ...w, head, builder: stubborn })).rejects.toThrow('taken_back: a person');
});

test('READY again and again without a review uses up the rounds too', async () => {
	let w = await delegated();
	for (let n = 1; n <= ROUNDS; n++) {
		await ready(w);
		await run('intent.claim', { intent: w.id }, w.builder);
		const head = nextHead();
		await push(w, head);
		w = { ...w, head };
	}
	await expect(ready(w)).rejects.toThrow('rounds_used');
	expect(asks).toHaveLength(ROUNDS);
	expect((await get(w)).asked.answers).toContain('Stop here');
});

test('a withdrawal stops the review and the submission, and giving it back goes on', async () => {
	for (const make of [delegated, claimed]) {
		const w = await make();
		await ready(w);
		asks = [];
		await run('intent.delegate', { intent: w.id, to: null }, person);
		expect((await get(w)).review).toMatchObject({ on: 'person', tap: true });
		expect((await get(w)).review.says).toStartWith('a person took it back');
		for (const user of [as(`out-${w.pr}`), person])
			await expect(review(w, user)).rejects.toThrow('void: ');
		await clock();
		expect(await changes(w)).toEqual([]);
		const hand = as(`hand-${w.pr}`);
		await run('intent.claim', { intent: w.id }, hand);
		await expect(run('intent.submit', { intent: w.id, head: w.head }, hand)).rejects.toThrow(
			'unreviewed_head'
		);
		await sql('update claim set holder=null where intent_id=$1', [w.id]);
		expect(asks).toEqual([]);
		expect((await goOn(w)).says).toContain('a cloud worker has started');
		const again = await repair(w, `given-on-${w.pr}`);
		await ready(again);
		expect((await review(again, as(`yes-${w.pr}`))).says).toBe('submitted');
	}
});

test('a review that waits for a start goes with the withdrawal', async () => {
	const w = await claimed();
	await run('agent.brake', { on: true }, person);
	asks = [];
	expect((await ready(w)).says).toContain('cloud worker starts are stopped');
	expect((await get(w)).review.on).toBe('person');
	await run('intent.delegate', { intent: w.id, to: null }, person);
	await run('agent.brake', { on: false }, person);
	for (let n = 0; n < 3; n++) await clock();
	expect(asks).toEqual([]);
	expect((await goOn(w)).says).toContain('a cloud worker has started');
	expect(asks).toEqual([expect.stringContaining('Start intent I-')]);
});

test('after "Stop here" one tap goes on, and the repair gets its review', async () => {
	let w = await delegated();
	for (let n = 1; n <= ROUNDS; n++) {
		await round(w, `stop-${w.pr}-${n}`);
		if (n < ROUNDS) w = await repair(w, `stop-rep-${w.pr}-${n}`);
	}
	const { asked } = await get(w);
	await run('intent.decide', { intent: w.id, decision: 'Stop here', question: asked.id }, person);
	await clock();
	expect((await get(w)).review).toMatchObject({ on: 'person', tap: true });
	expect((await goOn(w)).says).toContain('a cloud worker has started');
	w = await repair(w, `goes-on-${w.pr}`);
	expect((await ready(w)).says).toBe('in review · round 1 of 3: a cloud worker reviews it');
	expect((await review(w, as('at-last'))).says).toBe('submitted');
});

/** Live's verification of everything submitted, with its outcome. */
async function verify(pass: boolean, tip: string) {
	const [{ snapshot }] = await sql('select id::text as snapshot from delivery.take()');
	await sql("select delivery.compose($1,'{}',$2,$3,'{}')", [snapshot, tip, manifest]);
	await assign(sql, snapshot, runner);
	const key = '2'.repeat(64);
	await finishBatch(
		sql,
		{ snapshot, candidate: tip, manifest },
		policy,
		'4'.repeat(64),
		{ [key]: pass },
		[{ key, value: Number(pass) }]
	);
	return snapshot as string;
}

test('a red verification goes back to the builder once, and not into a loop', async () => {
	const w = await delegated();
	await ready(w);
	await review(w, as('green-review'), { task: taskIn(asks[0]!) });
	await verify(false, sha(3001));
	expect(await changes(w)).toEqual([{ head: w.head, state: 'failed' }]);
	for (let n = 0; n < 4; n++) await clock();
	expect(asks).toHaveLength(2);
	const { review: now, trace } = await get(w);
	expect(now.says).toBe('checks failed · round 1 of 3: a cloud worker has started');
	expect(now.findings).toMatch(/^Verification S-\d+ was red\./);
	expect(
		trace.filter((t: { title: string }) => t.title.startsWith('Round 1 goes back'))
	).toHaveLength(1);
	expect(await changes(w)).toEqual([{ head: w.head, state: 'failed' }]); // not submitted again
	const again = await repair(w, `red-${w.pr}`);
	await expect(ready({ ...again, head: w.head })).rejects.toThrow(/the branch is at|sent_back/);
	expect((await ready(again)).round).toBe(2);
	expect((await review(again, as('after-red'), { task: taskIn(asks.at(-1)!) })).says).toBe(
		'submitted'
	);
	expect(await changes(w)).toEqual([{ head: again.head, state: 'ready' }]);
});

test('sixty READY intents: one start each, in order, side by side, and verified together', async () => {
	const all: Work[] = [];
	for (let n = 0; n < 60; n++) all.push(await delegated());
	await sql("update forge_outbox set parked_at=now()-interval '2 hours' where kind='start'");
	changed.clear();
	await Promise.all(all.map((w) => ready(w)));
	for (let n = 0; n < 4; n++) await clock();
	const reviews = asks.filter((a) => a.startsWith('Review'));
	expect(reviews).toHaveLength(60);
	expect(new Set(reviews.map(taskIn)).size).toBe(60);
	expect(new Set(reviews.map((a) => /at ([0-9a-f]{40})/.exec(a)![1])).size).toBe(60);
	const byHead = new Map(reviews.map((a) => [/at ([0-9a-f]{40})/.exec(a)![1]!, taskIn(a)]));
	await Promise.all(all.map((w, n) => review(w, as(`many-${n}`), { task: byHead.get(w.head) })));
	await pass();
	expect(await sql("select count(*)::int as n from delivery.change where state='ready'")).toEqual([
		{ n: 60 }
	]);
	const [{ members }] = await sql('select cardinality(members) as members from delivery.take()');
	expect(members).toBe(32); // as many as one verification takes, in one snapshot
	await sql("update delivery.snapshot set state='expired' where state='active'");
	await sql('update delivery.stream set active=null');
}, 60_000); // I-484: about 4-5 s here, linear in the number of intents

test('beyond the hour a review waits in order, and is counted as a start like any other', async () => {
	const { roomNow } = await import('../api/ops/start-room');
	const left = async () => (await roomNow(ctx)).reduce((n, p) => n + p.left, 0);
	const first = await claimed();
	const room = await left();
	await ready(first);
	expect(await left()).toBe(room - 1);
	const second = await claimed();
	const third = await claimed();
	await sql(
		`insert into forge_outbox(key,kind,adapter,body,task,parked_at,sent_at)
		 select 'fill:'||p||n,'review','agents','{}',p::text,now(),now() from generate_series(1,3) p, generate_series(1,30) n`
	);
	expect(await left()).toBe(0);
	asks = [];
	for (const w of [second, third])
		expect((await ready(w)).says).toContain('the reviewer waits for a free start');
	expect((await get(second)).review.on).toBe('others');
	expect(asks).toEqual([]);
	await sql("delete from forge_outbox where key like 'fill:%'");
	await clock();
	expect(asks.map((a) => a.match(/at ([0-9a-f]{40})/)![1])).toEqual([second.head, third.head]);
	const { trace } = await get(third);
	expect(trace.some((t: { title: string }) => t.title === 'Cloud reviewer started')).toBe(true);
	// What it needs first does not keep a review waiting. It keeps the submission waiting.
	const need = await run('intent.create', { title: 'First' });
	const needs = await claimed();
	await run('intent.needs', { intent: needs.id, needs: [{ intent: need.id }] }, needs.builder);
	expect((await ready(needs)).says).toContain('a cloud worker reviews it');
	expect((await review(needs, as('of-needs'))).says).toContain('waits for I-');
});

const ARTIFACT = '4'.repeat(64);
/** Puts everything submitted on next, and signs it. Answers how live confirms it after so long. */
async function signed(tip: string) {
	const snapshot = await verify(true, tip);
	const target = { snapshot, candidate: tip, manifest };
	await saveStage(sql, stageSample(target, ARTIFACT, snapshot), policy, runner, `90${snapshot}`);
	const receipt = snapshot.padStart(64, '0');
	await sql(
		'select delivery.authorize(snapshot,consent,$2) from delivery.release where snapshot=$1',
		[snapshot, receipt]
	);
	await sql(
		`update delivery.release set signed_at=now(),signed_payload='{"limit_s":420}',effects='unused' where snapshot=$1`,
		[snapshot]
	);
	return async (seconds: number) => {
		await sql('select delivery.observe($1,$2,$3,$4)', [snapshot, tip, ARTIFACT, receipt]);
		await sql(
			`update delivery.change set admitted_at=(select e.recorded_at-make_interval(secs=>$2)
			 from delivery.stage_evidence e where e.snapshot=$1) where id in (select unnest(members) from delivery.snapshot where id=$1)`,
			[snapshot, seconds]
		);
	};
}
async function approved() {
	const w = await claimed();
	await ready(w);
	await review(w, as(`approves-${w.pr}`));
	return w;
}

test('an approved commit is submitted at once, while a release installs and after a slow one too', async () => {
	const { BOARD_SQL } = await import('../api/ops/intents');
	const { columnOf } = await import('../src/lib/stages');
	await approved();
	const confirm = await signed(sha(5001));
	const during = await approved();
	expect(await changes(during)).toEqual([{ head: during.head, state: 'ready' }]);
	await confirm(900);
	const { slowDelivery } = await import('../api/ops/delivery-time');
	expect(await slowDelivery(ctx)).not.toBeNull(); // the card warns of it, and nothing is held
	const after = await approved();
	expect(await changes(after)).toEqual([{ head: after.head, state: 'ready' }]);
	const card = (await sql(BOARD_SQL)).find((c) => c.id === after.id);
	expect(columnOf(card, false)).toBe('merged');
});

/** What an agent does with an intent somebody took back or stopped. */
const revives = async (w: { id: string }, user: User) =>
	run('intent.delegate', { intent: w.id, to: 'cloud-worker' }, user);
const { asMaia } = await import('../api/principal');

test("a person's no is undone by a person only, however late, and the old approval stays void", async () => {
	const name = async (w: { id: string }) => (await get(w)).name as string;
	for (const how of ['withdrawn', 'stopped'] as const) {
		let w = await claimed();
		if (how === 'withdrawn') {
			await ready(w);
			const { id: todo } = await run('todo.add', { intent: w.id, title: 'Holds it' });
			await review(w, as(`yes-${w.pr}`));
			await run('intent.delegate', { intent: w.id, to: null }, person);
			await run('todo.update', { id: todo, done: true });
		} else {
			for (let n = 1; n <= ROUNDS; n++) {
				await ready(w);
				const summary = `${TRIED} Broken.`;
				await review(w, as(`no-${w.pr}-${n}`), { verdict: 'findings', summary });
				if (n === ROUNDS) break;
				await run('intent.claim', { intent: w.id }, w.builder);
				const head = nextHead();
				await push(w, head);
				w = { ...w, head };
			}
			const { asked } = await get(w);
			const answer = { intent: w.id, decision: 'Stop here', question: asked.id };
			await run('intent.decide', answer, person);
		}
		asks = [];
		const other = as(`known-${w.pr}`);
		await run('trace.append', { intent: w.id, kind: 'note', title: 'Here' }, other);
		for (const minutes of [0, 31, 60 * 24 * 30]) {
			await sql("update trace set at=at-make_interval(mins=>$1) where data->>'fact' is not null", [
				minutes
			]);
			for (const user of [w.builder, other, asMaia(w.builder, `Give ${await name(w)} back`)])
				await expect(revives(w, user)).rejects.toThrow('person_only');
			// A person who writes to her about something else has not said it either.
			await expect(revives(w, asMaia(person, 'How is the weather?'))).rejects.toThrow(
				'person_only'
			);
			await clock();
		}
		// Nor does the builder get round it with a new READY.
		await run('intent.claim', { intent: w.id }, w.builder);
		const head = nextHead();
		await push(w, head);
		await expect(ready({ ...w, head })).rejects.toThrow('taken_back');
		await sql('update claim set holder=null where intent_id=$1', [w.id]);
		await push(w, w.head);
		expect([asks, await changes(w)]).toEqual([[], []]);

		// The person does, here through avenMAIA. The old yes stays void: it takes a READY and a verdict.
		const given = await revives(w, asMaia(person, `Give ${await name(w)} to a worker again`));
		expect(given.says).toContain('a cloud worker');
		expect(given.says).not.toContain('withdrawn');
		for (let n = 0; n < 3; n++) await clock();
		expect(asks).toEqual([expect.stringContaining('Start intent I-')]);
		expect(await changes(w)).toEqual([]);
		const again = await repair(w, `back-${w.pr}`);
		await ready(again);
		expect((await review(again, as(`new-yes-${w.pr}`))).says).toBe('submitted');
	}
});

test('rounds are counted per intent, and only the answer to the question starts them again', async () => {
	let w = await claimed();
	for (let n = 1; n <= ROUNDS; n++) {
		expect((await ready(w)).round).toBe(n);
		// Its own withdrawal, or a person's who gives it on, is no new count.
		if (n === 2) {
			await run('intent.delegate', { intent: w.id, to: null }, person);
			await goOn(w);
			w = await repair(w, `given-${w.pr}`);
			continue;
		}
		const other = as(`takes-${w.pr}-${n}`);
		await run('trace.append', { intent: w.id, kind: 'note', title: 'Here' }, other);
		await sql("update trace set at=at-interval '1 day' where session=$1", [other.session]);
		await run('intent.delegate', { intent: w.id, to: null }, other);
		await run('intent.claim', { intent: w.id }, w.builder);
		const head = nextHead();
		await push(w, head);
		w = { ...w, head };
	}
	const reviews = () => told.filter((t) => t.startsWith('Review') && t.includes(w.id)).length;
	expect(reviews()).toBe(ROUNDS);
	for (let n = 0; n < 3; n++) await expect(ready(w)).rejects.toThrow('rounds_used');
	await clock();
	expect(reviews()).toBe(ROUNDS);
	const { asked } = await get(w);
	const answer = { intent: w.id, decision: 'Three more rounds', question: asked.id };
	await run('intent.decide', answer, person);
	expect((await ready(w)).round).toBe(1);
});

test('what decides is read under the lock its writers take: a withdrawal or a READY in between wins', async () => {
	// Everything was read, and before live has its lock somebody else is faster.
	const meanwhile = async (w: Work, change: () => Promise<unknown>) => {
		const { submitReviewed } = await import('../api/ops/submission');
		const db = {
			...ctx.db,
			query: ctx.db.query,
			transaction: async (fn: never) => {
				await change();
				return ctx.db.transaction(fn);
			}
		} as typeof ctx.db;
		const by = { branch: w.branch, pr: w.pr, token: null };
		return submitReviewed({ ...ctx, db }, w.id, { head: w.head }, by);
	};
	const held = async () => {
		const w = await claimed();
		await ready(w);
		const { id: todo } = await run('todo.add', { intent: w.id, title: 'Holds it' });
		await review(w, as(`approves-${w.pr}`));
		return { w, free: () => run('todo.update', { id: todo, done: true }) };
	};
	const first = await held();
	await first.free();
	await expect(
		meanwhile(first.w, () => run('intent.delegate', { intent: first.w.id, to: null }, person))
	).rejects.toThrow('unreviewed_head');
	expect(await changes(first.w)).toEqual([]);

	const second = await held();
	await second.free();
	const head = nextHead();
	await run('intent.claim', { intent: second.w.id }, second.w.builder);
	await expect(
		meanwhile(second.w, async () => {
			await push(second.w, head);
			await ready({ ...second.w, head });
			await push(second.w, second.w.head);
		})
	).rejects.toThrow('unreviewed_head');
	expect(await changes(second.w)).toEqual([]);
	// The newer commit goes its way, and nothing unapprovable stands before later releases.
	await push(second.w, head);
	expect((await review({ ...second.w, head }, as('the-newer'))).says).toBe('submitted');
	expect(await changes(second.w)).toEqual([{ head, state: 'ready' }]);
});

test('taken back after its verification, the same commit is approved again and releases go on', async () => {
	const { REVIEW_MEMBERS, assertApproved } = await import('../api/ops/admission');
	const w = await approved();
	const snapshot = await verify(true, sha(6101));
	const own = async () =>
		(await sql(`select ${REVIEW_MEMBERS} as members`, [snapshot]))[0].members.filter(
			(m: { intent: string }) => m.intent === w.id
		);
	await assertApproved(forge, await own());
	await run('intent.delegate', { intent: w.id, to: null }, person);
	await expect(assertApproved(forge, await own())).rejects.toThrow('unreviewed_head');
	await goOn(w);
	await expect(assertApproved(forge, await own())).rejects.toThrow('unreviewed_head');
	const worker = as(`again-${w.pr}`);
	await run('intent.claim', { intent: w.id, task: taskIn(asks.at(-1)!) }, worker);
	await push(w, nextHead());
	const other = { ...w, head: prs.get(w.pr)!.head, builder: worker };
	await expect(ready(other)).rejects.toThrow('not_after: ');
	await push(w, w.head);
	await ready({ ...w, builder: worker });
	expect((await review(w, as('approves-again'))).says).toBe('submitted');
	await assertApproved(forge, await own());
	expect(await changes(w)).toEqual([{ head: w.head, state: 'verified' }]);
});

test('both roles read one list of questions, and live asks exactly that list', async () => {
	const { readFileSync } = await import('node:fs');
	const worker = readFileSync('cloud/worker.md', 'utf8');
	const part = (from: string) => worker.slice(worker.indexOf(from)).split('\n## ')[0]!;
	const listed = [...part('## The questions').matchAll(/^- `(\w+)`: (.+)$/gm)];
	expect(Object.fromEntries(listed.map(([, key, text]) => [key, text]))).toEqual({ ...QUESTIONS });
	expect(worker.match(/^- `\w+`: /gm)).toHaveLength(listed.length); // once, for both
	const reviewer = part('## Reviewer');
	expect(reviewer).toContain('`Review intent I-<n> (<uuid>) at <40 characters of the commit>.');
	expect(reviewer).toMatch(
		/never claims the intent, edits the branch[\s\S]*merges, signs, deploys/
	);
	expect(part('## Cloud worker')).toContain('intent.ready');
});

test('the approval is read again at signing and deployment, for the same head, record and session', async () => {
	const { REVIEW_MEMBERS, assertApproved } = await import('../api/ops/admission');
	const w = await approved();
	const snapshot = await verify(true, sha(6001));
	const members = async () =>
		(await sql(`select ${REVIEW_MEMBERS} as members`, [snapshot]))[0].members;
	const signedFor = await members();
	const mine = signedFor.filter((m: { intent: string }) => m.intent === w.id);
	expect(mine).toMatchObject([
		{ head: w.head, live: { head: w.head, taken: false, verdict: { data: { verdict: 'ready' } } } }
	]);
	await assertApproved(forge, mine);

	// The branch moved, GitHub says no, or the pull request is gone: no approval any more.
	for (const facts of [
		{ open: { branch: w.branch, head: sha(6002) } },
		{ open: undefined },
		{ queued: true }
	]) {
		prs.set(w.pr, { branch: w.branch, head: w.head, facts });
		await expect(assertApproved(forge, mine)).rejects.toThrow('unreviewed_head');
	}
	prs.set(w.pr, { branch: w.branch, head: w.head });
	await assertApproved(forge, mine);

	// A withdrawal stops every later stage, the card says so, and its approval stays void.
	const own = async () => (await members()).filter((m: { intent: string }) => m.intent === w.id);
	await run('intent.delegate', { intent: w.id, to: null }, person);
	await expect(assertApproved(forge, await own())).rejects.toThrow('unreviewed_head');
	expect((await get(w)).review.says).toStartWith('a person took it back');
	await goOn(w);
	await expect(assertApproved(forge, await own())).rejects.toThrow('unreviewed_head');
	const worker = as(`once-more-${w.pr}`);
	await run('intent.claim', { intent: w.id, task: taskIn(asks.at(-1)!) }, worker);
	await ready({ ...w, builder: worker });
	await review(w, as(`approves-again-${w.pr}`));
	await assertApproved(forge, await own());
	const settledFor = await members();
	const renewed = settledFor.filter((m: { intent: string }) => m.intent === w.id);

	// A verdict changed after the fact is another approval, and so is one by another session.
	const { trace } = await get(w);
	const verdict = trace.find((t: { title: string }) => t.title.startsWith('Review 2')).id;
	for (const change of [
		`data=data||'{"verdict":"findings"}'`,
		`data=data||'{"round":7}'`,
		"session='someone-else'"
	]) {
		const [was] = await sql('select session,data from trace where id=$1', [verdict]);
		await sql(`update trace set ${change} where id=$1`, [verdict]);
		const now = (await members()).filter((m: { intent: string }) => m.intent === w.id);
		expect(now).not.toEqual(renewed);
		await expect(assertApproved(forge, now)).rejects.toThrow('unreviewed_head');
		await sql('update trace set session=$2,data=$3 where id=$1', [
			verdict,
			was.session,
			JSON.stringify(was.data)
		]);
	}
	expect(await members()).toEqual(settledFor);
});

/** What a release through this snapshot holds, as every approval check reads it. */
async function heldBy(snapshot: string) {
	const { REVIEW_MEMBERS } = await import('../api/ops/admission');
	return (await sql(`select ${REVIEW_MEMBERS} as members`, [snapshot]))[0].members;
}
/** On next: staged with the evidence the observer would bring. */
async function staged(tip: string) {
	const snapshot = await verify(true, tip);
	const target = { snapshot, candidate: tip, manifest };
	await saveStage(sql, stageSample(target, ARTIFACT, snapshot), policy, runner, `90${snapshot}`);
	return snapshot;
}

test('a verified commit with a fault is followed by its repair, and the healthy intents go with it', async () => {
	const { assertApproved } = await import('../api/ops/admission');
	const bad = await approved();
	const healthy = await approved();
	// Both build on the faulty one: this is verified with it, the last still waits its turn.
	const onTop = await claimed();
	await run('intent.needs', { intent: onTop.id, needs: [{ intent: healthy.id }] }, onTop.builder);
	const first = await staged(sha(6401));
	await ready(onTop);
	expect((await review(onTop, as('on-top'))).says).toBe('submitted');
	const dependent = await claimed();
	await run(
		'intent.needs',
		{ intent: dependent.id, needs: [{ intent: bad.id }] },
		dependent.builder
	);
	await ready(dependent);
	expect((await review(dependent, as('dependent'))).says).toBe('submitted');
	await assertApproved(forge, await heldBy(first));

	// An agent cannot stop what others wait in. A person can.
	await expect(run('intent.delegate', { intent: bad.id, to: null }, bad.builder)).rejects.toThrow(
		'person_only'
	);
	await assertApproved(forge, await heldBy(first));
	await run('intent.delegate', { intent: bad.id, to: null, note: 'It loses a row' }, person);
	await expect(assertApproved(forge, await heldBy(first))).rejects.toThrow('unreviewed_head');
	await goOn(bad);
	const worker = as(`mends-${bad.pr}`);
	await run('intent.claim', { intent: bad.id, task: taskIn(asks.at(-1)!) }, worker);

	// Only a commit that contains the verified one may follow it.
	const stray = { ...bad, head: nextHead(), builder: worker };
	await push(bad, stray.head);
	await expect(ready(stray)).rejects.toThrow('not_after: ');
	const mended = { ...bad, head: nextHead(), builder: worker };
	parents.set(mended.head, [bad.head]);
	await push(bad, mended.head);
	await ready(mended);
	// Until the repair is verified nothing with the faulty commit alone is signed.
	await expect(assertApproved(forge, await heldBy(first))).rejects.toThrow('unreviewed_head');
	expect((await review(mended, as('approves-repair'))).says).toBe('submitted');
	expect(await changes(bad)).toEqual([{ head: mended.head, state: 'ready' }]);
	await expect(assertApproved(forge, await heldBy(first))).rejects.toThrow('unreviewed_head');

	const second = await staged(sha(6402));
	const members = await heldBy(second);
	expect(members.map((m: { head: string }) => m.head)).toEqual(
		expect.arrayContaining([bad.head, healthy.head, onTop.head, mended.head])
	);
	await assertApproved(forge, members);
	// The one that needed it follows with the repaired commit, without a new review.
	const third = await staged(sha(6403));
	await assertApproved(forge, await heldBy(third));
	expect(await changes(dependent)).toEqual([{ head: dependent.head, state: 'verified' }]);

	// A person signs it for real, and both commits of the one intent are on the card.
	const key = await register(sql, person.id, 'key-of-repair');
	const pending = await run('release.pending', {}, person);
	expect(
		pending.intents
			.filter((i: { id: string }) => i.id === bad.id)
			.map((i: { head: string }) => i.head)
	).toEqual([bad.head, mended.head]);
	const { id: release, digest } = pending;
	const { challenge } = await run('release.challenge', { release, digest }, person);
	await run('release.sign', { release, response: key(challenge) }, person);
	const [{ receipt }] = await sql('select receipt from delivery.release where snapshot=$1', [
		third
	]);
	await sql('select delivery.observe($1,$2,$3,$4)', [third, sha(6403), ARTIFACT, receipt]);
	const [card] = await sql('select phase,head from delivery.board where intent=$1', [bad.id]);
	expect(card).toEqual({ phase: 'live', head: mended.head });
});

test('a READY that another submission of the intent overtakes is refused, not put beside it', async () => {
	const w = await claimed();
	await ready(w);
	const { id: todo } = await run('todo.add', { intent: w.id, title: 'Holds it' });
	await review(w, as(`overtakes-${w.pr}`));
	await run('intent.claim', { intent: w.id }, w.builder);
	const head = nextHead();
	await push(w, head);
	const { readyOps } = await import('../api/ops/ready');
	await run('todo.update', { id: todo, done: true }, w.builder);
	let first = true;
	const db = {
		...ctx.db,
		query: ctx.db.query,
		transaction: async (fn: never) => {
			if (first) {
				first = false;
				await push(w, w.head);
				await pass();
				await push(w, head);
			}
			return ctx.db.transaction(fn);
		}
	} as typeof ctx.db;
	const input = { intent: w.id, head, what: 'newer', answers: ANSWERS };
	await expect(readyOps[0]!.run({ ...ctx, db, user: w.builder }, input)).rejects.toThrow(
		'conflict: live verified another commit'
	);
	expect(await changes(w)).toEqual([{ head: w.head, state: 'ready' }]);
});

test('a repair that fails, or is taken back as well, releases nothing', async () => {
	const { assertApproved } = await import('../api/ops/admission');
	const w = await approved();
	const first = await staged(sha(6501));
	const mended = { ...w, head: nextHead() };
	parents.set(mended.head, [w.head]);
	await run('intent.claim', { intent: w.id }, w.builder);
	await push(w, mended.head);
	await ready(mended);
	const second = async () =>
		heldBy((await sql('select max(id)::text as id from delivery.snapshot'))[0].id);
	await review(mended, as(`repairs-${w.pr}`));
	await verify(false, sha(6502));
	expect(await changes(w)).toEqual([{ head: mended.head, state: 'failed' }]);
	await expect(assertApproved(forge, await heldBy(first))).rejects.toThrow('unreviewed_head');
	// Mended once more: it still follows the verified one, and then it is verified itself.
	const again = { ...w, head: nextHead() };
	parents.set(again.head, [mended.head, w.head]);
	await run('intent.claim', { intent: w.id }, w.builder);
	await push(w, again.head);
	await ready(again);
	await review(again, as(`repairs-again-${w.pr}`));
	await staged(sha(6503));
	await assertApproved(forge, await second());
	await run('intent.delegate', { intent: w.id, to: null }, person);
	await expect(assertApproved(forge, await second())).rejects.toThrow('unreviewed_head');
});

type Db = typeof ctx.db;
/** ctx whose next transaction finds that somebody else was faster. */
const overtaken = (user: User, change: () => Promise<unknown>) => {
	let first = true;
	const transaction = async (fn: never) => {
		if (first) {
			first = false;
			await change();
		}
		return ctx.db.transaction(fn);
	};
	return { ...ctx, user, db: { ...ctx.db, query: ctx.db.query, transaction } } as typeof ctx;
};
let keys = 0;
/** The owner's signature as the board gives it: on what is pending, with a real passkey assertion. */
async function signing() {
	const key = await register(sql, person.id, `owner-${++keys}`);
	const { id: release, digest } = await run('release.pending', {}, person);
	const { challenge } = await run('release.challenge', { release, digest }, person);
	const input = { release, response: key(challenge), renew: false };
	const { releaseOps } = await import('../api/ops/release');
	const op = releaseOps.find((o) => o.name === 'release.sign')!;
	return (as: typeof ctx = { ...ctx, user: person }) => op.run(as, input as never);
}
const receiptOf = async (snapshot: string) =>
	(
		await sql('select receipt,signed_payload from delivery.release where snapshot=$1', [snapshot])
	)[0];
/** The host asks live once more before it installs, as delivery/deploy-host.ts does. */
async function installs(snapshot: string) {
	const { deploymentReview } = await import('../api/ops/deploy-review');
	const { confirmReview } = await import('../delivery/deploy-host');
	const { receipt, signed_payload } = await receiptOf(snapshot);
	await confirmReview(
		{ review: (req: Request) => deploymentReview(req, true, ctx, forge) },
		{ ...signed_payload, runner, signature: receipt },
		WEBHOOK,
		new AbortController().signal,
		true
	);
	const tip = signed_payload.candidate;
	await sql('select delivery.observe($1,$2,$3,$4)', [snapshot, tip, ARTIFACT, receipt]);
}
/** A repair on top of what is verified, pushed and ready to be said READY. */
async function followUp(w: Work): Promise<Work> {
	const next = { ...w, head: nextHead() };
	parents.set(next.head, [w.head]);
	await run('intent.claim', { intent: w.id }, w.builder);
	await push(w, next.head);
	return next;
}

test('whoever is first wins: a READY before the signature voids it, and the follow-up goes on', async () => {
	const w = await approved();
	const snapshot = await staged(sha(6601));
	const sign = await signing();
	let next = w;
	// GitHub has answered, and the READY lands before live signs.
	const late = overtaken(person, async () => {
		next = await followUp(w);
		await ready(next);
	});
	await expect(sign(late)).rejects.toThrow('stale_review');
	expect((await receiptOf(snapshot)).receipt).toBeNull();
	expect((await review(next, as('of-the-follow-up'))).says).toBe('submitted');
	await staged(sha(6602));
	const again = await signing();
	await again();
	const [{ latest }] = await sql('select max(snapshot)::text as latest from delivery.release');
	await installs(latest);
	expect(await sql('select phase from delivery.board where intent=$1', [w.id])).toEqual([
		{ phase: 'live' }
	]);
});

test('after the signature nothing can void it: each says so, and the release installs', async () => {
	const w = await approved();
	const other = await approved();
	// Live asked how it goes on before the signature. The last word would make the review void.
	const third = await approved();
	const snapshot = await staged(sha(6612));
	const { askPerson } = await import('../api/ops/self-drive');
	await ctx.db.transaction((q) => askPerson({ ...ctx, user: person, db: q } as never, third.id));
	const sign = await signing();
	await sign();
	const { asked } = await get(third);
	const says = (decision: string) =>
		run('intent.decide', { intent: third.id, decision, question: asked.id }, person);
	await expect(says('Stop here')).rejects.toThrow('signed: ');
	await says('Three more rounds');
	const payload = (await receiptOf(snapshot)).signed_payload;

	const next = await followUp(w); // pushed as well: the branch is at another commit now
	await expect(ready(next)).rejects.toThrow('signed: ');
	await push(w, w.head);
	await expect(ready({ ...w })).rejects.toThrow(/signed: |submitted: /);
	await push(w, next.head);
	for (const user of [person, w.builder, asMaia(person, `Take ${(await get(w)).name} back`)])
		await expect(run('intent.delegate', { intent: w.id, to: null }, user)).rejects.toThrow(
			/signed: |person_only/
		);
	await expect(review(w, person)).rejects.toThrow(/signed: |reviewed: /);
	// A question is asked and shown. It holds nothing.
	await run('intent.ask', { intent: other.id, question: 'Is that all?' }, other.builder);
	expect((await get(other)).review.says).toContain('the release does not wait for it');
	await installs(snapshot);
	expect((await receiptOf(snapshot)).signed_payload).toEqual(payload);
	for (const { id } of [w, other, third])
		expect(await sql('select phase from delivery.board where intent=$1', [id])).toEqual([
			{ phase: 'live' }
		]);
});

test("a question on a submitted intent holds nobody's release, a person's withdrawal does", async () => {
	const w = await approved();
	const healthy = await approved();
	const { assertApproved } = await import('../api/ops/admission');
	const snapshot = await staged(sha(6621));
	await run('intent.ask', { intent: w.id, question: 'Shall I add a page?' }, w.builder);
	await assertApproved(forge, await heldBy(snapshot));
	expect((await get(w)).review).toMatchObject({ on: 'person', step: 'submitted' });
	await run('intent.delegate', { intent: w.id, to: null }, person);
	await expect(assertApproved(forge, await heldBy(snapshot))).rejects.toThrow('unreviewed_head');
	expect((await get(healthy)).review.says).toBe('submitted');
});

for (const [ending, n] of [
	['runs out of time', 6630],
	['ends green', 6650]
] as const)
	test(`a dependent whose check ${ending} after its need was followed still goes live with it`, async () => {
		const need = await approved();
		await verify(true, sha(n + 1));
		const onTop = await claimed();
		await run('intent.needs', { intent: onTop.id, needs: [{ intent: need.id }] }, onTop.builder);
		await ready(onTop);
		expect((await review(onTop, as('depends-on-it'))).says).toBe('submitted');
		// Its verification runs while the repair of what it needs is submitted.
		const [{ snapshot }] = await sql('select id::text as snapshot from delivery.take()');
		await sql("select delivery.compose($1,'{}',$2,$3,'{}')", [snapshot, sha(n + 2), manifest]);
		const next = await followUp(need);
		await ready(next);
		expect((await review(next, as('follows-the-need'))).says).toBe('submitted');
		if (ending === 'ends green') {
			const [{ run_id }] = await sql('select run_id from delivery.snapshot where id=$1', [
				snapshot
			]);
			// Live may have sent it off by itself meanwhile.
			if (!run_id) await assign(sql, snapshot, runner);
			const key = '2'.repeat(64);
			const target = { snapshot, candidate: sha(n + 2), manifest };
			await finishBatch(sql, target, policy, '4'.repeat(64), { [key]: true }, [{ key, value: 1 }]);
		} else
			await sql("update delivery.snapshot set deadline=now()-interval '1 minute' where id=$1", [
				snapshot
			]);
		const states = async () =>
			[...(await changes(need)), ...(await changes(onTop))].map((c) => c.state);
		await staged(sha(n + 3));
		if ((await states()).includes('ready')) await staged(sha(n + 4));
		expect(await states()).toEqual(['verified', 'verified']);
		const { assertApproved } = await import('../api/ops/admission');
		const [{ latest }] = await sql('select max(id)::text as latest from delivery.snapshot');
		await assertApproved(forge, await heldBy(latest));
		await (await signing())();
		await installs(latest);
		for (const { id } of [need, onTop])
			expect(await sql('select phase from delivery.board where intent=$1', [id])).toEqual([
				{ phase: 'live' }
			]);
	});

test('a repair changes no check proposals while an earlier commit is verified and not live', async () => {
	const { propose, withdraw } = await import('../api/ops/gate-changes');
	const w = await approved();
	await staged(sha(6661));
	const next = await followUp(w);
	const refused = async () => {
		const gate = crypto.randomUUID();
		const t = { ...ctx, user: w.builder } as never;
		await expect(propose(t, w.id, [{ gate, def_hash: null }])).rejects.toThrow('revision_pinned');
		await expect(withdraw(t, w.id, gate)).rejects.toThrow('revision_pinned');
	};
	await refused();
	await ready(next);
	expect((await review(next, as('repairs-it'))).says).toBe('submitted');
	await refused();
	// The repair is red. The first commit is still in the verified tree, with the checks it had.
	await verify(false, sha(6662));
	expect((await changes(w)).map((c) => c.state)).toContain('failed');
	await refused();
});

/** The links of a record about an intent, as any admin agent may ask for them. */
async function relinked(record: string, intent: string, other: string) {
	const stranger = as(`relinks-${++keys}`);
	for (const [op, to] of [
		['ref.remove', intent],
		['ref.add', other]
	] as const)
		for (const user of [stranger, person])
			await expect(run(op, { from: record, rel: 'about', to }, user)).rejects.toThrow('record: ');
}
const recordsOf = (intent: string, which: string) =>
	sql(
		`select t.id from trace t join ref r on r.from_id = t.id and r.rel = 'about' where r.to_id = $1 and ${which} order by t.seq`,
		[intent]
	) as Promise<{ id: string }[]>;

test('no record that decides something is unlinked or linked elsewhere, whoever asks', async () => {
	const w = await approved();
	const other = await claimed();
	await run('intent.ask', { intent: w.id, question: 'Keep it?' }, w.builder);
	const { asked } = await get(w);
	await run('intent.decide', { intent: w.id, decision: 'Yes', question: asked.id }, person);
	await run('intent.delegate', { intent: w.id, to: null }, person);
	const facts = await recordsOf(
		w.id,
		"t.data->>'fact' in ('ready', 'review', 'submitted', 'taken')"
	);
	expect(facts).toHaveLength(4);
	const question = await recordsOf(w.id, "t.data->>'question' is not null");
	expect(question).toHaveLength(2);
	// Who built it is read from its claims: they keep a builder from reviewing its own work.
	const claims = await recordsOf(w.id, "t.title like 'Claimed by %'");
	expect(claims.length).toBeGreaterThan(0);
	for (const { id } of [...facts, ...question, ...claims]) await relinked(id, w.id, other.id);
	// A plain note may name one more intent. It decides nothing.
	const { id: note } = await run(
		'trace.append',
		{ intent: other.id, kind: 'note', title: 'Seen' },
		other.builder
	);
	await run('ref.add', { from: note, rel: 'about', to: w.id }, other.builder);
});

test("nobody's note takes the place of the question live asked", async () => {
	const w = await approved();
	const { askPerson } = await import('../api/ops/self-drive');
	await ctx.db.transaction((q) => askPerson({ ...ctx, user: person, db: q } as never, w.id));
	const { asked } = await get(w);
	const [{ needs_decision: words }] = await sql('select needs_decision from intent where id=$1', [
		w.id
	]);
	await run(
		'trace.append',
		{ intent: w.id, kind: 'blocked', title: `Needs a decision: ${words}` },
		w.builder
	);
	expect((await get(w)).asked.id).toBe(asked.id);
	await run('intent.decide', { intent: w.id, decision: 'Stop here', question: asked.id }, person);
	expect(await recordsOf(w.id, "t.data->>'fact' = 'stop'")).toHaveLength(1);
});

test('an agent cannot archive an intent whose commit is verified and not live', async () => {
	const w = await approved();
	await staged(sha(6671));
	const next = await followUp(w);
	await ready(next);
	expect((await review(next, as('repairs-again'))).says).toBe('submitted');
	await verify(false, sha(6672));
	const archive = (user: User) =>
		run('intent.move', { intent: w.id, state: 'archived', why: 'Not wanted' }, user);
	await expect(archive(as('tidies-up'))).rejects.toThrow('person_only');
	expect((await get(w)).state).toBe('working');
	// What was never verified is archived as before.
	const idle = await claimed();
	await run('intent.move', { intent: idle.id, state: 'archived' }, idle.builder);
});

test('whatever voids an approval and whatever relies on one locks its intents first', async () => {
	const FACTS = /data->>'fact'|delivery\.change|delivery\.release|'(fact|READY)|needs_decision ?=/i;
	/** What each does inside its transactions, shortened to the lock and the first look at a fact. */
	const watched = (user: User) => {
		const seen: string[][] = [];
		const db = {
			...ctx.db,
			query: ctx.db.query,
			transaction: (fn: (t: Db) => Promise<unknown>) =>
				ctx.db.transaction((t) => {
					const mine: string[] = [];
					seen.push(mine);
					return fn({
						...t,
						query: (q: string, p?: unknown[]) => {
							if (/FROM intent WHERE id[\s\S]*FOR UPDATE/i.test(q))
								mine.push(`lock ${JSON.stringify(p)}`);
							// The queue of starts drops what needs no builder any more. It relies on no approval.
							else if (q.includes('UPDATE forge_outbox d')) return t.query(q, p);
							else if (FACTS.test(q) || FACTS.test(JSON.stringify(p ?? []))) mine.push('fact');
							return t.query(q, p);
						}
					} as never);
				})
		} as Db;
		return { c: { ...ctx, user, db }, seen };
	};
	const op = async (module: string, name: string) =>
		Object.values(await import(`../api/ops/${module}`))
			.filter(Array.isArray)
			.flat()
			.find((o) => o.name === name) as { run: (c: unknown, i: unknown) => Promise<unknown> };
	const locksFirst = async (
		what: string,
		user: User,
		ids: string[],
		act: (c: unknown) => Promise<unknown>
	) => {
		const { c, seen } = watched(user);
		await act(c);
		const relies = seen.filter((s) => s.includes('fact'));
		expect(relies.length, what).toBeGreaterThan(0);
		for (const s of relies) {
			expect(s[0], what).toStartWith('lock');
			for (const id of ids) expect(s[0], what).toContain(id);
		}
	};
	const need = await approved();
	await verify(true, sha(6641));
	const w = await claimed();
	await run('intent.needs', { intent: w.id, needs: [{ intent: need.id }] }, w.builder);
	const i = { intent: w.id, head: w.head };
	const [readyOp, reviewOp] = [
		await op('ready', 'intent.ready'),
		await op('review', 'intent.review')
	];
	await locksFirst('READY', w.builder, [w.id], (c) =>
		readyOp.run(c, { ...i, what: 'x', answers: ANSWERS })
	);
	const { id: todo } = await run('todo.add', { intent: w.id, title: 'Holds it' });
	await locksFirst('verdict', as('locks'), [w.id], (c) =>
		reviewOp.run(c, { ...i, verdict: 'ready', summary: TRIED, task: taskFor(w) })
	);
	await run('todo.update', { id: todo, done: true });
	const { submitReviewed } = await import('../api/ops/submission');
	// Its needs decide too, so whoever changes them is kept out as well.
	await locksFirst('admission', person, [w.id, need.id], (c) =>
		submitReviewed(
			c as typeof ctx,
			w.id,
			{ head: w.head },
			{ branch: w.branch, pr: w.pr, token: null }
		)
	);
	const asks = await op('questions', 'intent.ask');
	await locksFirst('question', w.builder, [w.id], (c) =>
		asks.run(c, { intent: w.id, question: 'Really?' })
	);
	await staged(sha(6642));
	const all = [need.id, w.id];
	const key = await register(sql, person.id, `locks-${++keys}`);
	const { id: release, digest } = await run('release.pending', {}, person);
	let challenge = '';
	const challenges = await op('release', 'release.challenge');
	await locksFirst('challenge', person, all, async (c) => {
		({ challenge } = (await challenges.run(c, { release, digest, renew: false })) as never);
	});
	const signs = await op('release', 'release.sign');
	await locksFirst('signature', person, all, (c) =>
		signs.run(c, { release, response: key(challenge), renew: false })
	);
	const back = await approved();
	const gives = await op('delegate', 'intent.delegate');
	await locksFirst('withdrawal', person, [back.id], (c) =>
		gives.run(c, { intent: back.id, to: null })
	);
});

test('findings are no approval for anyone, not by hand and not for the next head', async () => {
	const w = await claimed();
	await ready(w);
	await review(w, as('says-no'), { verdict: 'findings', summary: `${TRIED} It fails.` });
	const hand = as('by-hand');
	await run('intent.claim', { intent: w.id }, hand);
	const submit = (head: string) => run('intent.submit', { intent: w.id, head }, hand);
	// Even where a person approved on GitHub, live's own findings for that head stand.
	prs.set(w.pr, {
		branch: w.branch,
		head: w.head,
		facts: { approved: { branch: w.branch, head: w.head, review: 'github' } }
	});
	await expect(submit(w.head)).rejects.toThrow('unreviewed_head');
	const head = nextHead();
	await push(w, head);
	await expect(submit(head)).rejects.toThrow('unreviewed_head');
	expect(await changes(w)).toEqual([]);
});

test('an approval is for its own commit: another one on the same branch is not approved by it', async () => {
	const w = await claimed();
	await ready(w);
	const { id: todo } = await run('todo.add', { intent: w.id, title: 'Keeps it outside' });
	await review(w, as('approves-this-one'));
	const hand = as('brings-another');
	await run('intent.claim', { intent: w.id }, hand);
	await run('todo.update', { id: todo, done: true }, hand);
	const head = nextHead();
	await push(w, head);
	await expect(run('intent.submit', { intent: w.id, head }, hand)).rejects.toThrow(
		'unreviewed_head'
	);
	await pass();
	expect(await changes(w)).toEqual([]);
});

test('by hand no more is submitted than live would: a question, and a branch that is none', async () => {
	const w = await claimed();
	await ready(w);
	const { id: todo } = await run('todo.add', { intent: w.id, title: 'Holds it' });
	await review(w, as('says-yes'));
	const hand = as('hand-in');
	await run('intent.claim', { intent: w.id }, hand);
	await run('todo.update', { id: todo, done: true }, hand);
	const submit = () => run('intent.submit', { intent: w.id, head: w.head }, hand);
	await run('intent.ask', { intent: w.id, question: 'Really?' }, hand);
	await expect(submit()).rejects.toThrow('not_ready');
	const { asked } = await get(w);
	await run('intent.decide', { intent: w.id, decision: 'Yes', question: asked.id }, person);
	await run('intent.update', { intent: w.id, branch: 'next' }, hand);
	await expect(submit()).rejects.toThrow('bad_branch');
	expect((await pass()).submitted).toBe(0);
	expect((await get(w)).review.says).toContain('its branch is not a feature branch');
	await run('intent.update', { intent: w.id, branch: w.branch }, hand);
	expect((await submit()).revision_state).toBe('ready');
});
