import { afterEach, expect, test } from 'bun:test';
import { columnOf, type Column } from '../src/lib/stages';
import { useLocal } from './helpers/local';
import { gateDef, recordingForge } from './helpers/fixtures';
const { actors, provide, ctx, run, sql } = useLocal('snapshot-intake');
afterEach(async () => {
	provide('forge', null);
});
test('one run per reviewed revision and the board follows failed, signed and observed delivery', async () => {
	const { toFacts } = await import('../api/forge');
	const head = 'a'.repeat(40),
		branch = 'codex/approved',
		candidate = 'b'.repeat(40),
		manifest = 'c'.repeat(64);
	const pr = {
		mergeable: 'MERGEABLE',
		reviewDecision: 'APPROVED',
		isInMergeQueue: false,
		autoMergeRequest: null,
		baseRefName: 'main',
		headRefName: branch,
		headRefOid: head,
		isDraft: false,
		isCrossRepository: false,
		state: 'OPEN',
		reviews: { nodes: [{ id: 'review1', state: 'APPROVED', commit: { oid: head } }] },
		commits: { nodes: [] }
	};
	for (const change of [
		{ isDraft: true },
		{ isInMergeQueue: true },
		{ isInMergeQueue: undefined },
		{ autoMergeRequest: { enabledAt: 'now' } },
		{ autoMergeRequest: undefined },
		{ state: 'CLOSED' },
		{ isCrossRepository: true },
		{ baseRefName: 'next' },
		{ headRefOid: candidate },
		{ reviews: { nodes: [] } },
		{ reviews: { nodes: [{ id: 'old', state: 'APPROVED', commit: { oid: candidate } }] } },
		{
			reviewDecision: null,
			reviews: {
				nodes: [...pr.reviews.nodes, { id: 'no', state: 'CHANGES_REQUESTED', commit: null }]
			}
		},
		{ reviewDecision: 'REVIEW_REQUIRED' },
		{ reviewDecision: 'CHANGES_REQUESTED' }
	])
		expect(toFacts({ ...pr, ...change } as typeof pr).approved).toBeUndefined();
	// GitHub decides nothing while the branch asks for no approval. The approval itself counts.
	expect(toFacts({ ...pr, reviewDecision: null }).approved).toEqual({
		branch,
		head,
		review: 'review1'
	});
	let changePr = false,
		reclaim = false;
	const sent: unknown[] = [];
	provide(
		'forge',
		recordingForge({
			pulls: async () => {
				if (reclaim) await sql('update claim set token=token+1 where intent_id=$1', [intent]);
				if (changePr) await sql('update intent set pr_number=855 where pr_number=854');
				return {
					854: toFacts(pr)
				};
			},
			dispatch: async (target) => {
				sent.push(target);
				return String(122 + sent.length);
			}
		}).forge
	);
	const { id: intent } = await run('intent.create', {
		title: 'Admit one change',
		state: 'working'
	});
	await run('intent.update', { intent, branch, pr_number: 854 });
	await expect(run('intent.submit', { intent, head })).rejects.toThrow('not_holder');
	await run('intent.claim', { intent });
	const other = await run('intent.create', { title: 'Unrelated idea' });
	// A second session needs the cumulative verified commit, not a member's PR head.
	const runner = '4'.repeat(40);
	let base: { verified: string; runner: string; snapshot: string | null } | null = null;
	const checkBase = async () => {
		const input = { intent: other.id };
		const { brief } = await run('intent.claim', input, actors.agent);
		expect(brief.delivery_base).toEqual(base);
		expect((await run('intent.get', input, actors.agent)).delivery_base).toEqual(base);
		return brief.delivery_base;
	};
	await checkBase();
	await expect(run('intent.submit', { intent, head: candidate })).rejects.toThrow(
		'unreviewed_head'
	);
	await expect(run('intent.submit', { intent, head })).rejects.toThrow('not_admitted');
	for (const state of ['merged', 'proposal', 'shipping', 'live']) {
		await expect(run('intent.create', { title: 'Manual override', state })).rejects.toThrow(
			'delivery_state_owned'
		);
		await expect(run('intent.move', { intent, state })).rejects.toThrow('delivery_state_owned');
	}
	// Seed history directly. No public operation can create a delivery record.
	const [history] = await sql(
		"insert into intent(id,title,state) values(gen_random_uuid(),'Before activation','live') returning id"
	);
	const needHistory = (level: 'merged' | 'live') =>
		run('intent.needs', { intent, needs: [{ intent: history.id, level }] });
	for (const level of ['merged', 'live'] as const) {
		await needHistory(level);
		expect((await run('intent.waits'))[intent]).toMatch(/^I-\d+/);
	}
	await sql('insert into delivery.policy values($1,array[$2::delivery.digest])', [
		'1'.repeat(64),
		'2'.repeat(64)
	]);
	await sql('insert into delivery.stream(verified,policy,runner) values($1,$2,$3)', [
		'3'.repeat(40),
		'1'.repeat(64),
		runner
	]);
	base = { verified: '3'.repeat(40), runner, snapshot: null };
	await checkBase();
	const { keepTicks } = await import('../api/ops/actor-ticks');
	await keepTicks(ctx);
	const ticks = (
		await sql("select kind from actor_message where type='tick' and handled_at is null")
	).map((r) => r.kind);
	expect(ticks).toContain('thumbnails');
	expect(ticks).not.toContain('nightly');
	expect(ticks).not.toContain('pipeline');
	const { BOARD_SQL } = await import('../api/ops/intents');
	// Stored delivery labels cannot replace a revision after stream activation.
	const historyWait = async (level: 'merged' | 'live') => {
		await needHistory(level);
		await expect(run('intent.submit', { intent, head })).rejects.toThrow('open_work');
		expect(await sql('select id from delivery.change where intent=$1', [intent])).toEqual([]);
		expect((await run('intent.waits'))[intent]).toMatch(/^I-\d+/);
		const card = (await sql(BOARD_SQL)).find((c) => c.id === intent);
		expect(card.waits).toMatchObject([{ level }]);
	};
	await historyWait('merged');
	await historyWait('live');
	await run('intent.needs', { intent, needs: [] });
	const unchanged = (await sql(BOARD_SQL)).find((c) => c.id === other.id);
	expect(unchanged).toMatchObject({ phase: null, revision_state: null });
	const pinned = async () => {
		const refused = { status: 400, code: 'revision_pinned' };
		await expect(run('intent.move', { intent, state: 'archived' })).rejects.toMatchObject(refused);
		for (const edit of [
			{ branch: 'codex/alternate' },
			{ pr_number: 855 },
			{ branch: null },
			{ pr_number: null }
		])
			await expect(run('intent.update', { intent, ...edit })).rejects.toMatchObject(refused);
		expect(await sql('select state,branch,pr_number from intent where id=$1', [intent])).toEqual([
			{ state: 'working', branch, pr_number: 854 }
		]);
		await run('intent.update', { intent, branch, pr_number: 854 });
	};
	// A later PR event cannot rewrite the admitted head.
	const head_sha = 'f'.repeat(40);
	let verified_snapshot: string | null = null;
	let previous: { since: string; revision_cursor: string } | undefined;
	let lastProjection: string | undefined;
	const board = async (phase: string, revision_state: string, column: Column, subject = intent) => {
		const cards = await sql(BOARD_SQL);
		const revisions = cards.filter((c) => c.id === subject);
		expect(revisions).toHaveLength(1);
		expect(revisions[0]).toMatchObject({ phase, revision_state });
		expect(columnOf(revisions[0], true)).toBe(column);
		expect(cards.find((c) => c.id === other.id)).toEqual(unchanged);
		if (subject !== intent) return;
		const projection = {
			phase,
			revision_state,
			revision_head: pr.headRefOid,
			verified_snapshot,
			head_sha
		};
		expect(revisions[0]).toMatchObject(projection);
		expect(await run('intent.get', { intent })).toMatchObject(projection);
		const changes = await run('intent.changes', { intent, ...previous });
		expect(changes).toMatchObject(projection);
		expect(typeof changes.revision_cursor).toBe('string');
		const transition = lastProjection !== JSON.stringify(projection);
		expect(changes.changed).toBe(transition);
		expect(previous?.revision_cursor !== changes.revision_cursor).toBe(transition);
		lastProjection = JSON.stringify(projection);
		previous = {
			since: new Date(changes.at).toISOString(),
			revision_cursor: changes.revision_cursor
		};
		if (['ready', 'checking', 'verified'].includes(revision_state)) await pinned();
	};
	const { drain } = await import('../api/ops/forge-outbox');
	const bundle = 'd'.repeat(64);
	const verify = async (tip: string, pass: boolean, subject = intent) => {
		const [{ snapshot }] = await sql('select id::text as snapshot from delivery.take()');
		await sql("select delivery.compose($1,'{}',$2,$3,'{}')", [snapshot, tip, manifest]);
		await checkBase();
		const before = sent.length;
		await drain(ctx);
		await drain(ctx);
		expect(sent.slice(before)).toEqual([{ snapshot, candidate: tip, manifest }]);
		expect(await sql('select run_id from delivery.snapshot where id=$1', [snapshot])).toEqual([
			{ run_id: String(123 + before) }
		]);
		await board('verifying', 'checking', 'merged', subject);
		// Synthetic verifier output. gates/snapshot-trust.test.ts covers the signed HTTP protocol.
		const key = '2'.repeat(64);
		await sql('select delivery.finish($1,$2,$3,$4,$5,$6,$7)', [
			snapshot,
			tip,
			manifest,
			'e'.repeat(64),
			bundle,
			JSON.stringify({ [key]: pass }),
			JSON.stringify([{ key, value: Number(pass) }])
		]);
		if (pass) base = { verified: tip, runner, snapshot };
		await checkBase();
		return snapshot;
	};
	changePr = true;
	await expect(run('intent.submit', { intent, head })).rejects.toThrow('not_ready');
	changePr = false;
	await run('intent.update', { intent, pr_number: 854 });
	const upstream = await run('intent.create', { title: 'Dependency', state: 'working' });
	await run('intent.needs', { intent, needs: [{ intent: upstream.id }] });
	await expect(run('intent.submit', { intent, head })).rejects.toThrow('open_work');
	const [{ dependency }] = await sql('select delivery.admit($1,$2,$3)::text as dependency', [
		upstream.id,
		'd'.repeat(40),
		manifest
	]);
	const green = await verify('7'.repeat(40), true, upstream.id);
	// A verified label without a successful, conflict-free membership is insufficient.
	await sql("update delivery.snapshot set members='{0}' where id=$1", [green]);
	await expect(run('intent.submit', { intent, head })).rejects.toThrow('open_work');
	await sql("update delivery.snapshot set members=array[$2::bigint], state='red' where id=$1", [
		green,
		dependency
	]);
	await expect(run('intent.submit', { intent, head })).rejects.toThrow('open_work');
	await sql("update delivery.snapshot set state='green', conflicts=members where id=$1", [green]);
	await expect(run('intent.submit', { intent, head })).rejects.toThrow('open_work');
	await sql("update delivery.snapshot set conflicts='{}' where id=$1", [green]);
	await run('intent.needs', { intent, needs: [{ intent: upstream.id, level: 'live' }] });
	await expect(run('intent.submit', { intent, head })).rejects.toThrow('open_work');
	await run('intent.needs', { intent, needs: [{ intent: upstream.id }] });
	expect((await run('intent.waits'))[intent]).toBeUndefined();
	const proposal = await run('gate.define', gateDef('gates/proposed.test.ts', { intent }));
	await expect(run('intent.submit', { intent, head })).rejects.toThrow('policy_review_required');
	expect(await sql('select id from delivery.change where intent=$1', [intent])).toEqual([]);
	await run('gate.withdraw', { intent, id: proposal.id });
	reclaim = true;
	await expect(run('intent.submit', { intent, head })).rejects.toThrow('not_admitted');
	reclaim = false;
	expect(await sql('select id from delivery.change where intent=$1', [intent])).toEqual([]);
	const steps = () => sql("select key from forge_outbox where kind='advance'");
	expect(await steps()).toEqual([]);
	const accepted = await run('intent.submit', { intent, head });
	expect(await steps()).toHaveLength(1); // the submission itself asks for the next step
	await expect(run('gate.define', gateDef('gates/late.test.ts', { intent }))).rejects.toThrow(
		'revision_pinned'
	);
	expect(await run('intent.submit', { intent, head })).toEqual(accepted);
	expect(
		await sql('select needs::text[] from delivery.change where id=$1', [accepted.revision])
	).toEqual([{ needs: [dependency] }]);
	await expect(run('intent.needs', { intent, needs: [] })).rejects.toThrow('revision_pinned');
	await sql("insert into pr_facts(pr_number,head_sha,facts) values(854,$1,'{}')", [head_sha]);
	const follower = await run('intent.create', { title: 'Wait for observation' });
	await run('intent.needs', { intent: follower.id, needs: [{ intent, level: 'live' }] });
	const waiting = async () => (await sql(BOARD_SQL)).find((c) => c.id === follower.id).waits;
	expect(await waiting()).toHaveLength(1);
	await board('building', 'ready', 'merged');
	expect(accepted.revision_state).toBe('ready');
	const [{ collision }] = await sql('select id::text as collision from delivery.take()');
	await sql("select delivery.compose($1,array[$2::bigint],null,null,'{}')", [
		collision,
		accepted.revision
	]);
	expect(await run('intent.submit', { intent, head })).toEqual({
		...accepted,
		revision_state: 'conflict'
	});
	await board('building', 'conflict', 'working');
	pr.reviews.nodes[0].id = 'different-review';
	await expect(run('intent.submit', { intent, head })).rejects.toThrow('new_head_required');
	const retry = '8'.repeat(40);
	pr.headRefOid = retry;
	pr.reviews.nodes = [{ id: 'retry-review', state: 'APPROVED', commit: { oid: retry } }];
	expect(await run('intent.submit', { intent, head: retry })).toMatchObject({
		head: retry,
		revision_state: 'ready'
	});
	await board('building', 'ready', 'merged');
	const red = await verify(candidate, false);
	await board('building', 'failed', 'working');
	const replay = (retry_base: string) => run('intent.submit', { intent, head: retry, retry_base });
	await expect(replay('7'.repeat(40))).rejects.toThrow('retry_unavailable');
	const repair = await run('intent.create', {
		title: 'Repair the verified base',
		state: 'working'
	});
	await sql('select delivery.admit($1,$2,$3)', [repair.id, '2'.repeat(40), manifest]);
	const repaired = '9'.repeat(40);
	await verify(repaired, true, repair.id);
	await expect(replay('7'.repeat(40))).rejects.toThrow('retry_unavailable');
	expect((await run('intent.submit', { intent, head: retry })).revision_state).toBe('failed');
	pr.reviews.nodes[0].id = 'changed';
	await expect(replay(repaired)).rejects.toThrow('new_head_required');
	pr.reviews.nodes[0].id = 'retry-review';
	const { verified } = await checkBase();
	// A person's retry starts a new count of machine time; the hours before it were waiting.
	// I-484: a refused head retries on a new base like a failed one (the same rule admits both).
	await sql(
		"update delivery.change set state='refused',reason='its check change for G-1 is looser',admitted_at=now()-interval '1 day' where head=$1",
		[retry]
	);
	expect(await replay(verified)).toMatchObject({ head: retry, revision_state: 'ready' });
	const [{ age }] = await sql(
		'select extract(epoch from now()-admitted_at)::float as age from delivery.change where head=$1',
		[retry]
	);
	expect(age).toBeLessThan(60);
	await expect(replay(repaired)).rejects.toThrow('retry_unavailable');
	await board('building', 'ready', 'merged');
	await verify('e'.repeat(40), false);
	await expect(replay(repaired)).rejects.toThrow('retry_unavailable');
	expect(await sql('select state from delivery.snapshot where id=$1', [red])).toEqual([
		{ state: 'red' }
	]);

	await run('intent.update', { intent, branch: null, pr_number: null });
	await run('intent.update', { intent, branch, pr_number: 854 });
	const fixed = '5'.repeat(40);
	pr.headRefOid = fixed;
	pr.reviews.nodes = [{ id: 'review2', state: 'APPROVED', commit: { oid: fixed } }];
	const submitFixed = (refresh_review?: string) =>
		run('intent.submit', { intent, head: fixed, refresh_review });
	const initial = await submitFixed();
	await board('building', 'ready', 'merged');
	const tip = '6'.repeat(40);
	const id = await verify(tip, true);
	verified_snapshot = id;
	await board('verifying', 'verified', 'merged');
	const [{ consent }] = await sql('select delivery.stage($1,$2,$3) as consent', [
		id,
		bundle,
		'7'.repeat(64)
	]);
	await board('ready to sign', 'verified', 'proposal');
	// A replacement approval changes the release basis without changing staged evidence.
	const { REVIEW_MEMBERS, assertApproved } = await import('../api/ops/admission');
	const staged = async () =>
		(await sql('select members,consent from delivery.release where snapshot=$1', [id]))[0];
	const effective = async () => {
		const [{ members }] = await sql(`select ${REVIEW_MEMBERS} as members`, [id]);
		return members.filter((m: { intent: string }) => m.intent === intent);
	};
	const original = await staged();
	expect(original.consent).toBe(consent);
	expect(original.members).toContainEqual(
		expect.objectContaining({ intent, review: initial.review })
	);
	const before = await effective();
	expect(before).toMatchObject([{ intent, review: initial.review }]);
	pr.reviews.nodes[0].id = 'replacement';
	await expect(assertApproved(ctx.ports.forge, before)).rejects.toThrow('unreviewed_head');
	await expect(submitFixed()).rejects.toThrow('new_head_required');
	await expect(submitFixed('0'.repeat(64))).rejects.toThrow('refresh_unavailable');
	expect(await effective()).toEqual(before);
	const renewed = await submitFixed(initial.review);
	expect(renewed).toMatchObject({
		revision: initial.revision,
		revision_state: 'verified',
		head: fixed
	});
	expect(renewed.review).not.toBe(initial.review);
	const after = await effective();
	expect(after).toMatchObject([{ intent, review: renewed.review, epoch: 1 }]);
	await assertApproved(ctx.ports.forge, after);
	expect(await submitFixed()).toEqual(renewed);
	// Returning to the original approval cannot restore the first challenge's basis.
	pr.reviews.nodes[0].id = 'review2';
	await expect(submitFixed(initial.review)).rejects.toThrow('refresh_unavailable');
	const restored = await submitFixed(renewed.review);
	expect(restored.review).toBe(initial.review);
	const latest = await effective();
	expect(latest).toMatchObject([{ intent, review: initial.review, epoch: 2 }]);
	expect(latest).not.toEqual(before);
	expect(await staged()).toEqual(original);
	await sql('select delivery.authorize($1,$2,$3)', [id, consent, '8'.repeat(64)]);
	pr.reviews.nodes[0].id = 'after-signature';
	await expect(submitFixed(restored.review)).rejects.toThrow('refresh_unavailable');
	expect(await effective()).toEqual(latest);
	expect(await staged()).toEqual(original);
	await board('deploying', 'verified', 'shipping');
	expect(await waiting()).toHaveLength(1);
	await expect(
		sql('select delivery.observe($1,$2,$3,$4)', [id, candidate, bundle, '9'.repeat(64)])
	).rejects.toThrow('unexpected deployment');
	await board('deploying', 'verified', 'shipping');
	expect(await waiting()).toHaveLength(1);
	await sql('select delivery.observe($1,$2,$3,$4)', [id, tip, bundle, '9'.repeat(64)]);
	await board('live', 'verified', 'live');
	await expect(submitFixed(restored.review)).rejects.toThrow('not_holder');
	await expect(run('intent.claim', { intent })).rejects.toThrow('not_claimable: live');
	expect(await waiting()).toBeNull();
});
