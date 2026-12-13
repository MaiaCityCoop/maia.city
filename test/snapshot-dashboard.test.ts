import { expect, test } from 'bun:test';
import { liveRelease } from './helpers/live-release';
const { activate, start, run, sql, signature, ctx, actors } = liveRelease('snapshot-dashboard');
test('the board counts each intent and observation frees only the deployed claim', async () => {
	const { CLAIMS_SQL } = await import('../api/ops/intents');
	const { keepHeld } = await import('../api/ops/held');
	await activate();
	const other = await run('intent.create', { title: 'Unrelated work', state: 'working' });
	const claim = (intent: string) => run('intent.claim', { intent }, actors.agent);
	const detail = (intent: string) => run('intent.get', { intent });
	await claim(other.id);
	const unrelated = (await detail(other.id)).claim;
	expect(unrelated.session).toBe(actors.agent.session);
	const counts = async () => (await run('dashboard.summary')).intents as Record<string, number>;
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
	await added('merged');
	await j.observe();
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
