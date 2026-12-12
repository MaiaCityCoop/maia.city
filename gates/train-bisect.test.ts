// G-28 (I-24) A red train on next holds back only its guilty intent. After a promotion, a
// smoke check runs against next's deployed API; the train is the main commits the promotion
// merge carried; the guilty intent goes back to working while the rest of the train rides on.
// v-next (I-321): the revert of the blamed commit is live's: state.red_train sends it to the
// outbox, so no workflow job reverts and the gate runner writes no guilty_* outputs.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let runOp: (name: string, input: unknown, user: any) => Promise<any>;
let runCiOp: (name: string, input: unknown, ci: any) => Promise<any>;
useLocal('gate-train', { env: { MAIA_COMMIT: 'c'.repeat(40) } });
let api: ReturnType<typeof Bun.serve>;
const admin = { id: 'u-admin', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };

beforeAll(async () => {
	({ runOp, runCiOp } = await import('../api/ops'));
	const app = (await import('../api/index')).app;
	api = Bun.serve({ port: 0, fetch: (req) => app.fetch(req) });
});
afterAll(async () => {
	api?.stop(true);
});

test('the smoke check passes on a healthy API serving the commit, and names what fails', async () => {
	const { smoke } = await import('../scripts/smoke');
	const url = `http://localhost:${api.port}`;
	expect(await smoke(url, 'c'.repeat(40))).toEqual([]);
	expect(await smoke(url, 'd'.repeat(40))).toEqual(['health']);
	const dead = await smoke('http://localhost:9', 'c'.repeat(40));
	expect(dead.length).toBeGreaterThanOrEqual(3);
	expect(dead).toContain('health');
});

const git = (dir: string, ...args: string[]) => {
	const p = Bun.spawnSync(['git', ...args], {
		cwd: dir,
		env: {
			PATH: process.env.PATH ?? '',
			HOME: dir,
			GIT_AUTHOR_NAME: 't',
			GIT_AUTHOR_EMAIL: 't@t',
			GIT_COMMITTER_NAME: 't',
			GIT_COMMITTER_EMAIL: 't@t'
		}
	});
	if (p.exitCode !== 0) throw new Error(p.stderr.toString());
	return p.stdout.toString().trim();
};

test('the train is the main commits the promotion merge carried', async () => {
	const { trainRange } = await import('../scripts/train');
	const dir = mkdtempSync(join(tmpdir(), 'maia-train-'));
	git(dir, 'init', '-q', '-b', 'main');
	const commit = (n: number) => {
		writeFileSync(join(dir, 'n.txt'), String(n));
		git(dir, 'add', '.');
		git(dir, 'commit', '-qm', `Change ${n} (#${n})`);
		return git(dir, 'rev-parse', 'HEAD');
	};
	const promoted = commit(1);
	git(dir, 'branch', 'next');
	const train = [commit(2), commit(3), commit(4)];
	git(dir, 'checkout', '-q', 'next');
	git(dir, 'merge', '-q', '--no-ff', '-m', 'Merge pull request #9 from main', 'main');
	expect(trainRange(dir, 'HEAD')).toEqual({ good: promoted, bad: train[2] });
	// A push to next that is not a promotion merge carries no train.
	writeFileSync(join(dir, 'hotfix.txt'), 'x');
	git(dir, 'add', '.');
	git(dir, 'commit', '-qm', 'Direct commit');
	expect(trainRange(dir, 'HEAD')).toBeNull();
});

const push = (ref: string) => ({ sha: 'e'.repeat(40), ref, pr: null, event: 'push', runId: 'r' });

test('a red train sends only the guilty intent back to working; the rest stay', async () => {
	const intents = [];
	for (const pr of [301, 302, 303]) {
		const i = await runOp('intent.create', { title: `Train ${pr}`, state: 'working' }, admin);
		await runOp('intent.update', { intent: i.id, pr_number: pr }, admin);
		await runCiOp(
			'state.merged',
			{ pr },
			{ ...push('refs/heads/main'), sha: String(pr).padEnd(40, 'a') }
		);
		intents.push(i.id);
	}
	await fails(
		runCiOp(
			'state.red_train',
			{ pr: 302, sha: 'f'.repeat(40), checks: ['mcp'] },
			push('refs/heads/main')
		),
		'next_only'
	);
	const r = await runCiOp(
		'state.red_train',
		{ pr: 302, sha: 'f'.repeat(40), checks: ['mcp'] },
		push('refs/heads/next')
	);
	expect(r.moved).toHaveLength(1);
	const [a, b, c] = await Promise.all(
		intents.map((id) => runOp('intent.get', { intent: id }, admin))
	);
	expect([a.state, b.state, c.state]).toEqual(['merged', 'working', 'merged']);
	const blocked = b.trace.find((t: { kind: string }) => t.kind === 'blocked');
	expect(blocked.title).toContain('Red on next');
	expect(blocked.summary).toContain(`git revert ${'f'.repeat(40)}`);
});

async function fails(p: Promise<unknown>, code: string) {
	const e = await p.then(
		() => null,
		(err: Error) => err
	);
	expect(e?.message ?? 'no error').toContain(code);
}

test('a red train on next is reverted by live, not by a workflow job', () => {
	const wf = Bun.YAML.parse(readFileSync('.github/workflows/gate-runner.yml', 'utf8')) as any;
	expect(wf.jobs.revert).toBeUndefined();
	const ci = readFileSync('api/ops/ci.ts', 'utf8');
	const train = ci.slice(ci.indexOf("name: 'state.red_train'"));
	expect(train).toContain('await blamed(ctx, pr, sha, checks)');
	expect(readFileSync('scripts/gate-runner.ts', 'utf8')).not.toContain('guilty_');
});
