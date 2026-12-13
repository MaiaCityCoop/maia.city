// I-319: the op behind GET /pr/<n> (scripts/wait-pr.ts) answers one PR's stored snapshot, only to
// its declared system principal: a person or an agent reads PRs through intent.changes instead.
import { beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';

const fixture = useLocal('pr-snapshot-op');
beforeAll(async () => {
	await fixture.ctx.db.query(
		`INSERT INTO pr_facts (pr_number, head_sha, facts) VALUES (7, $1, $2)`,
		['b'.repeat(40), JSON.stringify({ conflict: false, review: false, queued: false, checks: [] })]
	);
});

test('pipeline.pr answers the stored snapshot, or null, as the PR reader only', async () => {
	const { runSystem, runOp } = await import('../api/ops');
	expect(await runSystem('prs', 'pipeline.pr', { pr: 7 })).toMatchObject({
		head_sha: 'b'.repeat(40)
	});
	expect(await runSystem('prs', 'pipeline.pr', { pr: 8 })).toBeNull();
	await expect(runSystem('github', 'pipeline.pr', { pr: 7 })).rejects.toThrow();
	const admin = { id: 'u-a', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false } as const;
	await expect(runOp('pipeline.pr', { pr: 7 }, admin as never)).rejects.toThrow();
});

test('Live requires an exact head and a conflict-free green membership with fulfilled dependencies', async () => {
	const { sql, run } = fixture;
	const { runSystem } = await import('../api/ops');
	const revision = async () =>
		(
			(await runSystem('prs', 'pipeline.pr', { pr: 7 })) as
				| import('../api/shared').PrSnapshot
				| null
		)?.revision;
	const { id } = await run('intent.create', { title: 'Head', state: 'working' });
	await run('intent.update', { intent: id, pr_number: 7 });
	const head = 'b'.repeat(40),
		digest = 'c'.repeat(64);
	const [{ change }] = await sql(
		"insert into delivery.change(intent,head,review,state) values($1,$2,$3,'verified') returning id as change",
		[id, head, digest]
	);
	expect(await revision()).toBeNull();
	await sql(
		"insert into delivery.snapshot(base,policy,members,candidate,manifest,artifact,proof,state) values($1,$2,array[$3::bigint],$1,$2,$2,$2,'green')",
		[head, digest, change]
	);
	expect(await revision()).toBe('verified');
	await sql('update delivery.snapshot set conflicts=members');
	expect(await revision()).toBeNull();
	await sql("update delivery.snapshot set conflicts='{}'");
	await sql('update delivery.change set needs=array[999::bigint]');
	expect(await revision()).toBe('blocked');
	await sql("update delivery.change set needs='{}',state='paused'");
	expect(await revision()).toBe('paused');
	await sql('update pr_facts set head_sha=$1 where pr_number=7', ['a'.repeat(40)]);
	expect(await revision()).toBeNull();
});
