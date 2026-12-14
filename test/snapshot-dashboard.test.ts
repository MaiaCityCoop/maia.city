import { expect, test } from 'bun:test';
import { columnOf, activity } from '../src/lib/stages';
import { liveRelease } from './helpers/live-release';
const { activate, start, run, sql, signature, ctx, actors } = liveRelease('snapshot-dashboard');
const counts = async () => (await run('dashboard.summary')).intents as Record<string, number>;
const views = async (intent: string) => {
	const { BOARD_SQL } = await import('../api/ops/intents');
	const match = (row: { id: string }) => row.id === intent;
	const card = (await sql(BOARD_SQL)).find(match);
	const listed = (await run('intent.list')).find(match);
	const detail = await run('intent.get', { intent });
	return { card, listed, detail };
};
async function activateWithHistory() {
	const before = await counts();
	const history: { id: string; state: string }[] = [];
	for (const state of ['merged', 'proposal', 'shipping', 'live']) {
		const [{ id }] = await sql(
			'INSERT INTO intent (id,title,state) VALUES (gen_random_uuid(),$1,$2) RETURNING id',
			[`Old ${state}`, state]
		);
		history.push({ id, state });
	}
	const { id } = history[1];
	const previous = await run('intent.changes', { intent: id });
	const check = async () => {
		for (const { id, state } of history) {
			const { card, listed, detail } = await views(id);
			const phase = state === 'live' ? null : 'needs reconciliation';
			for (const row of [card, listed, detail])
				expect(row).toMatchObject({ state, phase, revision_state: null });
			expect(columnOf(card, false)).toBe(state === 'live' ? 'live' : 'working');
			if (phase) expect(activity(card, false)).toBe('Needs reconciliation');
		}
		expect(await counts()).toEqual({
			...before,
			working: (before.working ?? 0) + 3,
			live: (before.live ?? 0) + 1
		});
		expect(await run('release.pending')).toBeNull();
	};
	await check();
	await activate();
	await check();
	expect(
		await run('intent.changes', {
			intent: id,
			since: new Date(previous.at).toISOString(),
			revision_cursor: previous.revision_cursor
		})
	).toMatchObject({ changed: false, phase: 'needs reconciliation', revision_head: null });
}

async function assignment(j: { id: string; candidate: string }, other: string, goal: string) {
	// Simulate an existing assignment that survived PR linkage.
	await sql("update intent set goal=$2,delegate_to='claude',delegated_at=now() where id=$1", [
		j.id,
		goal
	]);
	await sql(
		"insert into pr_facts(pr_number,head_sha,facts) select pr_number,$2,'{}' from intent where id=$1",
		[j.id, j.candidate]
	);
	return async (active: boolean) => {
		const { openPrs } = await import('../api/ops/stall-sweep');
		const { card, listed, detail } = await views(j.id);
		const delegate_to = active ? 'claude' : null;
		expect(card.delegate_to).toBe(delegate_to);
		for (const row of [listed, detail])
			expect(row).toMatchObject({ delegate_to, delegated_at: active ? expect.anything() : null });
		expect((await run('intent.overlaps', { intent: other })).overlaps).toHaveLength(active ? 1 : 0);
		expect(Object.hasOwn(await run('intent.pr_status'), j.id)).toBe(active);
		expect((await openPrs(ctx)).some((r) => r.id === j.id)).toBe(active);
	};
}

test('the board counts each intent and observation frees only the deployed claim', async () => {
	const { CLAIMS_SQL } = await import('../api/ops/intents');
	const { keepHeld } = await import('../api/ops/held');
	await activateWithHistory();
	const goal = '## Touches\n- api/example.ts';
	const other = await run('intent.create', { title: 'Unrelated work', state: 'working', goal });
	const claim = (intent: string) => run('intent.claim', { intent }, actors.agent);
	const detail = (intent: string) => run('intent.get', { intent });
	await claim(other.id);
	const unrelated = (await detail(other.id)).claim;
	expect(unrelated.session).toBe(actors.agent.session);
	const baseline = await counts();
	const added = async (column: string) => {
		expect(await counts()).toEqual({ ...baseline, [column]: (baseline[column] ?? 0) + 1 });
	};
	const { id: intent } = await run('intent.create', { title: 'Claim me' });
	await added('idea');
	await run('intent.claim', { intent });
	await added('working');
	await sql("update claim set expires_at=now()-interval '1 minute' where intent_id=$1", [intent]);
	await added('idea');
	await run('intent.move', { intent, state: 'archived' });
	expect(await counts()).toEqual(baseline);
	const j = await start('c');
	const coordination = await assignment(j, other.id, goal);
	const {
		claim: { token }
	} = await claim(j.id);
	const held = async () => (await sql(CLAIMS_SQL)).some((row) => row.intent_id === j.id);
	await added('merged');
	await j.finish();
	await added('merged');
	await j.attest();
	await added('proposal');
	expect(await held()).toBe(true);
	expect((await detail(j.id)).claim).toMatchObject({ token, session: actors.agent.session });
	await run('release.sign', await signature());
	await expect(j.observe('f'.repeat(40))).rejects.toThrow('unexpected deployment');
	expect(await held()).toBe(true);
	await added('shipping');
	await coordination(true);
	await j.observe();
	await coordination(false);
	expect(await sql('select delegate_to from intent where id=$1', [j.id])).toEqual([
		{ delegate_to: 'claude' }
	]);
	expect(await sql('select state from intent where id=$1', [j.id])).toEqual([{ state: 'working' }]);
	await added('live');
	expect((await detail(other.id)).claim).toEqual(unrelated);
	expect(await held()).toBe(false);
	expect(await detail(j.id)).toMatchObject({ phase: 'live', claim: null });
	await expect(claim(j.id)).rejects.toThrow('not_claimable: live');
	await expect(run('intent.heartbeat', { intent: j.id, token }, actors.agent)).rejects.toThrow(
		'not_claimable: live'
	);
	await expect(run('intent.release', { intent: j.id, token }, actors.agent)).rejects.toThrow(
		'not_holder'
	);
	// Same MCP session can still renew its unrelated lease. The observed one stays fenced.
	await sql("update claim set expires_at=now()-interval '1 minute' where intent_id=$1", [other.id]);
	await keepHeld(actors.agent, ctx);
	expect((await detail(other.id)).claim).toMatchObject({
		token: unrelated.token,
		session: actors.agent.session
	});
	expect(
		await sql(
			'select holder,token::int as token,expires_at<=now() as expired from claim where intent_id=$1',
			[j.id]
		)
	).toEqual([{ holder: null, token, expired: true }]);
	expect(await held()).toBe(false);
});

test('a shared edit renews only active leases, while the session can revive its lapsed lease', async () => {
	const { keepHeld } = await import('../api/ops/held');
	const ids: string[] = [];
	for (const title of ['First lease', 'Second lease']) {
		const { id } = await run('intent.create', { title });
		await run('intent.claim', { intent: id, lease_s: 60 }, actors.agent);
		ids.push(id);
	}
	const [expired, active] = ids.sort();
	await sql("update claim set expires_at=now()-interval '1 minute' where intent_id=$1", [expired]);
	const leases = () =>
		sql(
			`select expires_at<=now() as lapsed, expires_at>now()+interval '5 minutes' as extended
			 from claim where intent_id=any($1::uuid[]) and holder=$2 order by intent_id`,
			[ids, actors.agent.session]
		);
	const lapsed = { lapsed: true, extended: false };
	const renewed = { lapsed: false, extended: true };
	expect(await leases()).toEqual([lapsed, { lapsed: false, extended: false }]);
	await run(
		'trace.append',
		{ about: [active, expired], kind: 'note', title: 'Shared checkpoint' },
		actors.agent
	);
	expect(await leases()).toEqual([lapsed, renewed]);
	await keepHeld(actors.agent, ctx);
	expect(await leases()).toEqual([renewed, renewed]);
});

test('a card only ever moves right on its way to live', async () => {
	const { COLUMNS, columnOf } = await import('../src/lib/stages');
	const way = ['building', 'verifying', 'ready to sign', 'deploying', 'live'].map((phase) =>
		COLUMNS.indexOf(columnOf({ state: 'working', phase }, false) as (typeof COLUMNS)[number])
	);
	expect(way).toEqual([1, 3, 4, 5, 6]);
	// I-462: READY brings it to Reviewing, findings keep it there, and no failed check takes it back.
	const stays = [
		{ state: 'working', reviewing: 'ready' },
		{ state: 'working', reviewing: 'approved' },
		{ state: 'working', reviewing: 'ready', phase: 'building', revision_state: 'ready' },
		{ state: 'working', reviewing: 'ready', phase: 'building', revision_state: 'failed' }
	] as const;
	expect(stays.map((i) => columnOf(i, false))).toEqual(['reviewing', 'merged', 'merged', 'merged']);
	// Work that was begun is no idea again when its claim ends.
	expect(columnOf({ state: 'idea', worked: true }, false)).toBe('working');
	expect(columnOf({ state: 'idea' }, false)).toBe('idea');
});
