import { strict as assert } from 'node:assert';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { scannerTree } from './helpers/scanner-tree';
import { reviewPins } from '../delivery/operator';
import { digest } from '../api/gates/snapshot';
import { gateDef } from './helpers/fixtures';
import { test } from 'bun:test';
import { tmpdir } from 'node:os';
import { register } from './helpers/release-key';
import { useLocal } from './helpers/local';
const { ctx, run, sql, actors } = useLocal('policy-cli');
test('only stage reviewed, committed sources and explicitly retired obligations', async () => {
	const dir = mkdtempSync(join(tmpdir(), 'policy-check-'));
	try {
		const { policyPlan } = await import('../api/ops/policy-plan');
		const { inspect } = await import('../delivery/inspect');
		const { stagePolicy } = await import('../delivery/policy');
		const git = (...args: string[]) =>
			execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
		const path = 'gates/basic.test.ts';
		const gate = gateDef(path, { scope: 'referenced' });
		const added = gateDef('gates/new.test.ts', { scope: 'global' });
		for (const name of [...scannerTree, path, added.spec.path]) {
			const f = join(dir, name);
			mkdirSync(dirname(f), { recursive: true });
			const source = [gate, added].find((g) => g.spec.path === name)?.source;
			writeFileSync(f, source ? Buffer.from(source.base64, 'base64') : '{}');
		}
		git('init', '-q');
		git('add', '--all');
		const base = git(
			'-c',
			'user.name=Fixture',
			'-c',
			'user.email=fixture@example.invalid',
			'commit-tree',
			git('write-tree'),
			'-m',
			'fixture'
		);
		git('update-ref', 'HEAD', base);
		const { id: intent } = await run('intent.create', { title: 'Review', state: 'working' });
		const first = await run('gate.define', { ...gate, intent });
		const reviewed = await policyPlan(ctx, intent);
		const request = { intent, base, runner: base, policy: reviewed.policy };
		await assert.rejects(
			stagePolicy(ctx, dir, { ...request, policy: '1'.repeat(64) }),
			/Review does not/
		);

		const staged = await stagePolicy(ctx, dir, request);
		assert(staged.id);
		assert.equal(staged.checks, 1);
		const approve = async (review: typeof staged, mode: string, previous: typeof staged | null) => {
			const { digest: hash, ...payload } = review;
			assert.equal(hash, digest('live-policy', payload));
			assert.equal(review.mode, mode);
			assert.equal(review.previous, previous?.policy ?? null);
			assert.equal(review.predecessor, previous?.id ?? null);
			const { about, ...shown } = await run('policy.pending');
			assert.deepEqual(JSON.parse(JSON.stringify(review)), shown);
			assert.equal(about.gates.length, review.changes.length);
			const privateReview = {
				...review,
				challenge_user: actors.admin.id,
				credential_id: 'private'
			};
			assert.deepEqual(reviewPins(privateReview), {
				id: review.id,
				base,
				runner: base,
				policy: review.policy,
				previous: previous?.policy ?? null,
				mode,
				checks: review.checks,
				changes: review.changes.length,
				digest: hash
			});
			const key = await register(sql, actors.admin.id, 'policy-cli-' + mode);
			const { challenge } = await run('policy.challenge', { id: review.id, digest: hash });
			assert.deepEqual(await run('policy.pending'), { ...review, about });
			const { receipt } = await run('policy.sign', { id: review.id, response: key(challenge) });
			assert.deepEqual(
				(
					await sql('select signed_payload from delivery.policy_request where id=$1', [review.id])
				)[0].signed_payload,
				review
			);
			const status = await inspect(ctx.db.pool);
			assert.equal(status.policyReceipt?.request, review.id);
			assert.equal(status.policyReceipt?.receipt, receipt);
			assert.deepEqual(status.stream, { verified: base, runner: base, policy: review.policy });
		};
		assert.equal(staged.changes.length, 1);
		assert.equal(staged.changes[0]?.after, first.def_hash);
		assert.match(staged.changes[0]!.name, /^G-[0-9]+$/);
		assert.deepEqual(await sql('select verified from delivery.stream'), []);
		assert.equal(
			(await sql('select id from delivery.policy_request where signed_at is null'))[0].id,
			staged.id
		);
		await assert.rejects(
			stagePolicy(ctx, dir, { ...request, intent: undefined, rollback: staged.id }),
			/signed predecessor/
		);
		writeFileSync(join(dir, path), 'changed');
		await assert.rejects(stagePolicy(ctx, dir, request), /Changed input/);

		writeFileSync(join(dir, path), Buffer.from(gate.source.base64, 'base64'));
		assert.equal((await inspect(ctx.db.pool)).policyReceipt, null);
		await approve(staged, 'install', null);
		const { id: second } = await run('intent.create', { title: 'Second', state: 'working' });
		const replacement = await run('gate.define', { ...added, intent: second });
		const carried = reviewed.protected[0]!;
		const next = await policyPlan(ctx, second);
		assert.equal(next.required.length, 2);
		assert(next.required.includes(carried.key));
		const preview = await run('gate.preview', { intent: second });
		assert(
			preview.gates.some(
				(row: string[]) =>
					row[2] === path && row[8] === first.def_hash && row[9] === carried.check.source
			)
		);
		// A mismatched signed mount must never be replaced implicitly by the local gate.
		const move = (location: string) =>
			sql('update delivery.obligation set location=$1 where key=$2', [location, carried.key]);
		await move('gates/moved.test.ts');
		await assert.rejects(policyPlan(ctx, second), /policy_drop_requires_change/);
		await move(path);
		assert.equal((await policyPlan(ctx, second)).policy, next.policy);
		await run('gate.retire', { id: first.id, intent: second });
		const replacementPlan = await policyPlan(ctx, second);
		assert.equal(replacementPlan.required.length, 1);
		const rotation = await stagePolicy(ctx, dir, {
			...request,
			intent: second,
			policy: replacementPlan.policy
		});
		assert.deepEqual(
			rotation.changes.map(({ id, before, after }) => [id, before, after]),
			[
				[first.id, first.def_hash, null],
				[replacement.id, null, replacement.def_hash]
			]
		);
		await approve(rotation, 'rotate', staged);
		const undo = await stagePolicy(ctx, dir, {
			...request,
			intent: undefined,
			rollback: staged.id
		});
		assert.equal(undo.rollback, staged.id);
		assert.deepEqual(
			undo.changes,
			rotation.changes.map((change) => ({ ...change, before: change.after, after: change.before }))
		);
		await approve(undo, 'rollback', rotation);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
