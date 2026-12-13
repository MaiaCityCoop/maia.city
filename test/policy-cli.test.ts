import { strict as assert } from 'node:assert';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { scannerTree } from './helpers/scanner-tree';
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
		for (const name of [...scannerTree, path]) {
			const f = join(dir, name);
			mkdirSync(dirname(f), { recursive: true });
			writeFileSync(f, name === path ? Buffer.from(gate.source.base64, 'base64') : '{}');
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
		assert.equal(staged.required, 1);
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

		const key = await register(sql, actors.admin.id, 'policy-cli');
		const { id, digest } = await run('policy.pending');
		const { challenge } = await run('policy.challenge', { id, digest });
		assert.equal((await inspect(ctx.db.pool)).policyReceipt, null);
		const { receipt } = await run('policy.sign', { id, response: key(challenge) });
		const installed = await inspect(ctx.db.pool);
		assert.equal(installed.policyReceipt?.request, staged.id);
		assert.equal(installed.policyReceipt?.receipt, receipt);
		assert.deepEqual(installed.stream, { verified: base, runner: base, policy: reviewed.policy });
		const { id: second } = await run('intent.create', { title: 'Second', state: 'working' });
		await run('gate.define', {
			...gateDef('gates/new.test.ts', { scope: 'global' }),
			intent: second
		});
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
		assert.equal((await policyPlan(ctx, second)).required.length, 1);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
