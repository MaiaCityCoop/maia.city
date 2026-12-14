import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { bind, digest, plan, sourceHash, type Bound } from '../api/gates/snapshot';
import { gateDef } from './helpers/fixtures';
import { useLocal } from './helpers/local';
import { register as passkey } from './helpers/release-key';

const { run, sql, ctx, actors } = useLocal('snapshot-policy');
const base = 'a'.repeat(40);
const authority = () => sql('select verified,policy,runner from delivery.stream');
const state = async (id: string) =>
	(await sql('select state,def_hash from gate where id=$1', [id]))[0];
/** The signed review; the words beside it are outside the digest. */
const pending = async () => {
	const review = await run('policy.pending');
	if (!review) return null;
	const { about, ...signed } = review;
	expect(about.gates.map((g: { id: string }) => g.id).sort()).toEqual(
		signed.changes.map((c: { id: string }) => c.id).sort()
	);
	return signed;
};
const challenge = ({ id, digest }: { id: string; digest: string }) =>
	run('policy.challenge', { id, digest });
const request = async (
	intent: string | null,
	runner: string,
	policy: string,
	rollback: string | null = null,
	verified = base
) => {
	const [{ id }] = await sql('select delivery.request_policy($1::uuid,$2,$3,$4,$5::uuid) as id', [
		intent,
		verified,
		runner,
		policy,
		rollback
	]);
	return id as string;
};

async function propose(label: string, prior: Bound[] = []) {
	const path = `gates/policy-${label}.test.ts`;
	const { id: intent } = await run('intent.create', {
		title: `Install ${label}`,
		state: 'working'
	});
	const def = gateDef(path, { scope: prior.length ? 'global' : 'referenced' });
	const gate = await run('gate.define', { ...def, intent });
	const source = sourceHash(Buffer.from(def.source.base64, 'base64'));
	const check = bind(
		{ runner: 'test', source, rule: def.rule, tolerance: 0, baseline: null },
		path
	);
	const obligations = [...prior, check];
	const proposal = plan(obligations, obligations);
	const { register } = await import('../api/ops/snapshot');
	await register(ctx.db.pool, proposal);
	return { intent, gate, check, policy: proposal.policy, runner: label.repeat(40) };
}

async function ceremony(id: string, mode: string) {
	const review = await pending();
	expect(review).toMatchObject({ id, mode, base });
	expect(review.digest).toMatch(/^[0-9a-f]{64}$/);
	const key = await passkey(sql, actors.admin.id, `policy-${id}`);
	const options = await challenge(review);
	expect(options.userVerification).toBe('required');
	expect(options.digest).toBe(review.digest);
	expect(options.challenge).toBe(
		createHash('sha256')
			.update(Buffer.from(review.digest + options.nonce, 'hex'))
			.digest('base64url')
	);
	const input = { id, response: key(options.challenge) };
	return { review, key, input };
}

async function approve(input: { id: string; response: object }, runner: string, policy: string) {
	const review = await pending();
	const { receipt } = await run('policy.sign', input);
	expect(receipt).toMatch(/^[a-f0-9]{64}$/);
	const [row] = await sql(
		'select receipt,nonce,signed_by,credential_id,assertion,signed_payload from delivery.policy_request where id=$1 and signed_at is not null',
		[input.id]
	);
	expect(row).toMatchObject({
		receipt,
		signed_by: actors.admin.id,
		credential_id: `policy-${input.id}`,
		assertion: input.response,
		signed_payload: review
	});
	const { digest: reviewed, ...payload } = row.signed_payload;
	expect(digest('live-policy', payload)).toBe(reviewed);
	expect(
		digest('policy-approval', [
			reviewed,
			row.nonce,
			actors.admin.id,
			row.credential_id,
			input.response
		])
	).toBe(receipt);
	expect(await sql('select snapshot from delivery.release')).toEqual([]);
	expect(await authority()).toEqual([{ verified: base, runner, policy }]);
	expect(await pending()).toBeNull();
	await expect(run('policy.sign', input)).rejects.toThrow('stale_policy');
}

async function installPolicy() {
	expect(await pending()).toBeNull();
	const first = await propose('b');
	const install = await request(first.intent, first.runner, first.policy);
	const review = await pending();
	expect(review).toMatchObject({
		policy: first.policy,
		runner: first.runner,
		previous: null,
		checks: 1
	});
	expect(review.changes).toContainEqual(expect.objectContaining({ after: first.gate.def_hash }));
	expect((await run('policy.pending')).about).toEqual({
		intent: { name: expect.stringMatching(/^I-\d+$/), title: 'Install b', description: '' },
		checks: null,
		gates: [{ id: first.gate.id, title: 'gates/policy-b.test.ts', before: null, after: '== 1' }]
	});
	expect(await authority()).toEqual([]);
	await expect(challenge({ ...review, digest: '0'.repeat(64) })).rejects.toThrow('stale_review');
	await expect(challenge(review)).rejects.toThrow('no_passkeys');
	const { key, input: obsolete } = await ceremony(install, 'install');
	await sql(
		"update delivery.policy_request set challenge_expires=now()-interval '1 second' where id=$1",
		[install]
	);
	await expect(run('policy.sign', obsolete)).rejects.toThrow('no_challenge');
	expect(await authority()).toEqual([]);
	const options = await challenge(review);
	const input = { id: install, response: key(options.challenge) };
	for (const user of [actors.agent, actors.traveler]) {
		const reason = user.agent ? 'humans_only' : 'forbidden';
		await expect(
			run('policy.challenge', { id: install, digest: review.digest }, user)
		).rejects.toThrow(reason);
		await expect(run('policy.sign', input, user)).rejects.toThrow(reason);
	}
	await expect(
		run('policy.sign', input, { ...actors.admin, id: 'another-admin' })
	).rejects.toThrow();
	await expect(run('policy.sign', obsolete)).rejects.toThrow('bad_signature');
	await expect(
		run('policy.sign', { id: install, response: key(options.challenge, 'https://wrong.example') })
	).rejects.toThrow('bad_signature');
	await sql(
		"insert into forge_outbox(key,kind,adapter,body,not_before) values('pending','fire','claudeTasks','{\"kind\":\"fire\"}','infinity')"
	);
	await expect(run('policy.sign', input)).rejects.toThrow('legacy effects pending');
	expect(await authority()).toEqual([]);
	expect((await state(first.gate.id)).state).toBe('draft');
	expect(await sql('select counter from passkey')).toEqual([{ counter: 0 }]);
	await sql("update forge_outbox set sent_at=now() where key='pending'");
	// A pre-cutover PR lease may already have reached GitHub. The same
	// signature must roll back without consuming the counter or changing policy.
	await sql(`insert into forge_outbox(key,kind,adapter,body,not_before)
 values('pr:old','pr','github','{"kind":"pr","branch":"old","title":"Old","body":"","draft":false}',now()+interval '1 minute')`);
	await expect(run('policy.sign', input)).rejects.toThrow('legacy effects pending');
	expect(await authority()).toEqual([]);
	expect((await state(first.gate.id)).state).toBe('draft');
	expect(await sql('select counter from passkey')).toEqual([{ counter: 0 }]);
	// Fixture simulates a confirmed external receipt after operator reconciliation.
	await sql("update forge_outbox set sent_at=now() where key='pr:old'");
	await approve(input, first.runner, first.policy);
	expect(await state(first.gate.id)).toEqual({ state: 'active', def_hash: first.gate.def_hash });

	return { ...first, install };
}
type Installed = Awaited<ReturnType<typeof installPolicy>>;
async function rotatePolicy(first: Installed) {
	const second = await propose('c', [first.check]);
	const replaced = await request(second.intent, second.runner, second.policy);
	const prior = await ceremony(replaced, 'rotate');
	const rotation = await request(second.intent, second.runner, second.policy);
	expect(rotation).not.toBe(replaced);
	await expect(run('policy.sign', prior.input)).rejects.toThrow('stale_policy');
	await expect(challenge(prior.review)).rejects.toThrow('stale_policy');
	const rotate = await ceremony(rotation, 'rotate');
	expect(rotate.review).toMatchObject({ previous: first.policy, policy: second.policy, checks: 2 });
	const unchanged = async () => {
		expect(await authority()).toEqual([
			{ verified: base, runner: first.runner, policy: first.policy }
		]);
		expect((await state(second.gate.id)).state).toBe('draft');
		expect(
			await sql('select receipt from delivery.policy_request where id=$1', [rotation])
		).toEqual([{ receipt: null }]);
	};
	await sql('update delivery.stream set verified=$1', ['d'.repeat(40)]);
	await expect(run('policy.sign', rotate.input)).rejects.toThrow('stale_policy_base');
	await sql('update delivery.stream set verified=$1', [base]);
	await unchanged();
	await sql('update gate_change set def_hash=null where intent_id=$1', [second.intent]);
	await expect(run('policy.sign', rotate.input)).rejects.toThrow('policy_changed');
	await unchanged();
	await sql('update gate_change set def_hash=$1 where intent_id=$2', [
		second.gate.def_hash,
		second.intent
	]);
	await sql('update delivery.obligation set location=$1 where key=$2', [
		'gates/replaced.test.ts',
		second.check.key
	]);
	await expect(run('policy.sign', rotate.input)).rejects.toThrow();
	await unchanged();
	await sql('update delivery.obligation set location=$1 where key=$2', [
		second.check.path,
		second.check.key
	]);
	await approve(rotate.input, second.runner, second.policy);
	expect(await state(second.gate.id)).toEqual({ state: 'active', def_hash: second.gate.def_hash });
	return { ...second, rotation };
}

test('only an admin passkey can install an unchanged policy, rotate it and reverse the last rotation on a quiet base', async () => {
	const first = await installPolicy();
	const { install } = first;
	const second = await rotatePolicy(first);
	const { rotation } = second;
	await expect(request(null, first.runner, first.policy, crypto.randomUUID())).rejects.toThrow(
		'invalid rollback'
	);
	await expect(request(null, first.runner, first.policy, rotation)).rejects.toThrow();
	await expect(request(null, second.runner, first.policy, install)).rejects.toThrow();
	await expect(
		request(null, first.runner, first.policy, install, 'e'.repeat(40))
	).rejects.toThrow();
	// Even if the operator supplies the current cursor, an older approval cannot follow it.
	const moved = 'e'.repeat(40);
	await sql('update delivery.stream set verified=$1', [moved]);
	await expect(request(null, first.runner, first.policy, install, moved)).rejects.toThrow();
	await sql('update delivery.stream set verified=$1', [base]);
	const rollback = await request(null, first.runner, first.policy, install);
	// A queued request cannot be retargeted to a newer stream, even if a fresh
	// passkey assertion covers the changed request bytes.
	await sql('update delivery.stream set verified=$1', [moved]);
	await sql('update delivery.policy_request set base=$1 where id=$2', [moved, rollback]);
	const forged = await pending();
	const key = await passkey(sql, actors.admin.id, 'retargeted');
	const options = await challenge(forged);
	await expect(
		run('policy.sign', { id: rollback, response: key(options.challenge) })
	).rejects.toThrow('invalid_rollback');
	expect(await authority()).toEqual([
		{ verified: moved, runner: second.runner, policy: second.policy }
	]);
	await sql('update delivery.stream set verified=$1', [base]);
	await sql('update delivery.policy_request set base=$1 where id=$2', [base, rollback]);

	const undo = await ceremony(rollback, 'rollback');
	expect(undo.review).toMatchObject({ previous: second.policy, policy: first.policy, checks: 1 });
	expect(undo.review.changes).toContainEqual(
		expect.objectContaining({ before: second.gate.def_hash, after: null })
	);
	const [{ id }] = await sql('select delivery.admit(gen_random_uuid(),$1,$2)::text as id', [
		base,
		'e'.repeat(64)
	]);
	await expect(run('policy.sign', undo.input)).rejects.toThrow('delivery_busy');
	expect(await authority()).toEqual([
		{ verified: base, runner: second.runner, policy: second.policy }
	]);
	expect((await state(second.gate.id)).state).toBe('active');
	await sql("update delivery.change set state='superseded' where id=$1", [id]);
	await approve(undo.input, first.runner, first.policy);
	expect((await state(second.gate.id)).state).toBe('retired');
	expect(await state(first.gate.id)).toEqual({ state: 'active', def_hash: first.gate.def_hash });
});
