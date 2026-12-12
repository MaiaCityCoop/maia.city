// The gate runner end to end, against a local API and locally signed OIDC tokens:
// plan, hash-locked sources written over the workspace, run, report, verdict, exit code.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWK } from 'jose';
import { activeGate, retiredGate } from './helpers/active-gate';
import { b64, claims, gateDef } from './helpers/fixtures';
import { useLocal } from './helpers/local';

// A person: retiring gates and swapping their tests is a person's decision (I-53).
const { run, ci, actors } = useLocal('runner');
const admin = actors.admin;
let api: ReturnType<typeof Bun.serve>;
let tokens: ReturnType<typeof Bun.serve>;
/** What the stand-in OIDC endpoint signs: a PR run unless a test says otherwise. */
let oidc: Record<string, string> = {
	event_name: 'pull_request',
	ref: 'refs/pull/90/merge',
	sha: 'b'.repeat(40)
};

beforeAll(async () => {
	// Test files share one process: no forge left over from another file.
	(await import('../api/forge')).setForge(null);
	const { CI_AUDIENCE, CI_ISSUER, CI_RUNNER_WORKFLOW } = await import('../api/ci');
	const app = (await import('../api/index')).app;

	// Stands in for GitHub's OIDC endpoint: a PR run of the pinned runner. I-410: the API is handed
	// the local keys with each request, as GitHub's would be when deployed.
	const { publicKey, privateKey } = await generateKeyPair('RS256');
	const jwk: JWK = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' };
	const ciKeys = createLocalJWKSet({ keys: [jwk] });
	api = Bun.serve({ port: 0, fetch: (req) => app.fetch(req, { ciKeys }) });
	tokens = Bun.serve({
		port: 0,
		fetch: async () =>
			Response.json({
				value: await new SignJWT({
					repository: 'MaiaCityCoop/maia.city',
					job_workflow_ref: CI_RUNNER_WORKFLOW,
					...oidc,
					// Each runner process is its own run: the judge pins a plan per run (I-76).
					run_id: String(++runs)
				})
					.setProtectedHeader({ alg: 'RS256', kid: 'k1' })
					.setIssuer(CI_ISSUER)
					.setAudience(CI_AUDIENCE)
					.setIssuedAt()
					.setExpirationTime('5m')
					.sign(privateKey)
			})
	});
});
afterAll(() => {
	api?.stop(true);
	tokens?.stop(true);
});

let runs = 0;
const src = (s: string) => ({ base64: b64(s) });
const MEASURED = 'measured';

/**
 * This job's own GitHub context never reaches the runner under test: each test says which run it
 * plays. Inherited, a push to main made every runner here a main run, red only after the merge.
 */
const OWN = Object.fromEntries(
	Object.entries(process.env).filter(([name]) => !name.startsWith('GITHUB_'))
);

/** Async, so this process's API can answer the runner while it runs. */
async function runner(ws: string, env: Record<string, string> = {}) {
	const p = Bun.spawn(['bun', 'scripts/gate-runner.ts', ws], {
		stdout: 'pipe',
		stderr: 'pipe',
		env: {
			...OWN,
			MAIA_GATE_API: `http://localhost:${api.port}`,
			ACTIONS_ID_TOKEN_REQUEST_URL: `http://localhost:${tokens.port}/token?x=1`,
			ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'request-token',
			...env
		}
	});
	const [out, err, code] = await Promise.all([
		new Response(p.stdout).text(),
		new Response(p.stderr).text(),
		p.exited
	]);
	return { code, out: out + err };
}

test('the runner judges a PR with the locked sources, not the workspace copies', async () => {
	const intent = await run('intent.create', { title: 'Runner' });
	await run('intent.update', { intent: intent.id, pr_number: 90 });
	await activeGate(
		admin,
		gateDef('gates/truth.test.ts', {
			title: 'Truth holds',
			scope: 'global',
			source: src(`import { test, expect } from 'bun:test';\ntest('t', () => expect(1).toBe(1));\n`)
		})
	);
	const small = (rule: string) =>
		gateDef('gates/size.ts', {
			title: 'Small number',
			runner: 'metric',
			rule,
			strength: MEASURED,
			source: src('console.log(42)\n')
		});
	const m = await activeGate(admin, small('<= 50'));
	await run('intent.require', { intent: intent.id, gate: m.id });

	// The PR tries to weaken both gates in its workspace: the runner must ignore that.
	const ws = mkdtempSync(join(tmpdir(), 'maia-ws-'));
	Bun.spawnSync(['mkdir', '-p', join(ws, 'gates')]);
	writeFileSync(join(ws, 'gates/size.ts'), 'console.log(1)\n');
	writeFileSync(join(ws, 'gates/truth.test.ts'), 'throw new Error("weakened")\n');

	const pr = { PR_HEAD_SHA: 'a'.repeat(40) };
	const r = await runner(ws, pr);
	expect(r.out).toContain('PASS  ');
	expect(r.out).toContain('Small number: 42 (<= 50)');
	expect(r.code, r.out).toBe(0);
	expect(readFileSync(join(ws, 'gates/size.ts'), 'utf8')).toBe('console.log(42)\n');

	const g = await run('gate.get', { id: m.id });
	expect([g.verdicts[0].value, g.verdicts[0].pass, g.verdicts[0].pr_number]).toEqual([
		42,
		true,
		90
	]);
	expect(g.verdicts[0].commit_sha).toBe('b'.repeat(40));

	const missing = await runner(ws, { PR_HEAD_SHA: '' });
	expect(missing.code).toBe(1);
	expect(missing.out).toContain('head_sha is required on a PR');
	// A stricter version that 42 does not meet: the runner exits 1.
	await activeGate(admin, { ...small('<= 40'), id: m.id });
	const r2 = await runner(ws, pr);
	expect(r2.out).toContain('FAIL  G-');
	expect(r2.code).toBe(1);
}, 60_000);

const git = (dir: string, ...args: string[]) =>
	Bun.spawnSync(['git', ...args], {
		cwd: dir,
		env: {
			PATH: process.env.PATH ?? '',
			HOME: dir,
			GIT_AUTHOR_NAME: 't',
			GIT_AUTHOR_EMAIL: 't@t',
			GIT_COMMITTER_NAME: 't',
			GIT_COMMITTER_EMAIL: 't@t'
		}
	})
		.stdout.toString()
		.trim();

test('a red main blames the PR that broke it and hands its intent back (I-10)', async () => {
	// Earlier tests' gates stay active; retire them so only this gate decides.
	for (const g of await run('gate.list')) await retiredGate(admin, g.id);
	const g = await activeGate(
		admin,
		gateDef('gates/broken.ts', {
			title: 'Nothing broken',
			runner: 'metric',
			scope: 'global',
			rule: '== 0',
			strength: MEASURED,
			source: src(
				"import { existsSync } from 'node:fs';\nconsole.log(existsSync('broken') ? 1 : 0);\n"
			)
		})
	);

	// main: a green start, then PRs #201..#204, where #202 breaks the gate.
	const ws = mkdtempSync(join(tmpdir(), 'maia-red-'));
	git(ws, 'init', '-q', '-b', 'main');
	const shas: string[] = [];
	for (let n = 200; n <= 204; n++) {
		writeFileSync(join(ws, 'n.txt'), String(n));
		if (n === 202) writeFileSync(join(ws, 'broken'), '');
		git(ws, 'add', '.');
		git(ws, 'commit', '-qm', n === 200 ? 'Start' : `Change ${n} (#${n})`);
		shas.push(git(ws, 'rev-parse', 'HEAD'));
	}
	const push = (sha: string) => claims.main(sha, { runId: 'r' });
	await ci('gate.report', { gate_id: g.id, def_hash: g.def_hash, value: 0 }, push(shas[0]));

	// The intent of #202 landed and is delivered.
	const intent = await run('intent.create', {
		title: 'Breaks main',
		goal: '## First principles\ng',
		research: 'r'
	});
	await run('todo.add', { intent: intent.id, title: 't' });
	await run('intent.require', { intent: intent.id, gate: g.id });
	await run('intent.move', { intent: intent.id, state: 'working' });
	await run('intent.update', { intent: intent.id, pr_number: 202 });
	await ci('state.merged', { pr: 202 }, push(shas[2]));

	oidc = { event_name: 'push', ref: 'refs/heads/main', sha: shas[4] };
	const outputs = join(mkdtempSync(join(tmpdir(), 'maia-out-')), 'github_output');
	writeFileSync(outputs, '');
	const r = await runner(ws, {
		GITHUB_REF: 'refs/heads/main',
		GITHUB_SHA: shas[4],
		GITHUB_OUTPUT: outputs
	});
	expect(r.out).toContain(`Red on main: blamed ${shas[2].slice(0, 7)} "Change 202 (#202)"`);
	expect(r.code).toBe(1);
	const i = await run('intent.get', { intent: intent.id });
	// I-321: no job outputs for a revert job: live opens the revert itself (state.red's outbox write).
	expect(readFileSync(outputs, 'utf8')).toBe('');
	expect(i.state).toBe('working');
	expect(i.trace.find((t: { kind: string }) => t.kind === 'blocked').summary).toContain(
		`git revert ${shas[2]}`
	);
	// The probes were not reported: main's only red verdict is the run's own.
	const v = (await run('gate.get', { id: g.id })).verdicts;
	expect(v.map((x: { commit_sha: string }) => x.commit_sha)).toEqual([shas[4], shas[0]]);
}, 60_000);

test('test gates run together: clean files pass in one process, a red one is measured alone', async () => {
	oidc = { event_name: 'pull_request', ref: 'refs/pull/90/merge', sha: 'c'.repeat(40) };
	const one = (name: string, ok: boolean) =>
		gateDef(`gates/together-${name}.test.ts`, {
			title: `Together ${name}`,
			scope: 'global',
			source: src(
				`import { test, expect } from 'bun:test';\ntest('t', () => expect(1).toBe(${ok ? 1 : 2}));\n`
			)
		});
	const [a, b, red] = [
		await activeGate(admin, one('a', true)),
		await activeGate(admin, one('b', true)),
		await activeGate(admin, one('red', false))
	];
	const ws = mkdtempSync(join(tmpdir(), 'maia-ws-'));
	Bun.spawnSync(['mkdir', '-p', join(ws, 'gates')]);

	const r = await runner(ws);
	expect(r.code).toBe(1);
	const newest = async (id: string) => (await run('gate.get', { id })).verdicts[0];
	// The red file made its lane's process exit 1, so that lane's gates were measured alone; the
	// verdicts are the same either way: each file's own.
	expect([(await newest(a.id)).pass, (await newest(b.id)).pass]).toEqual([true, true]);
	expect([(await newest(red.id)).pass, (await newest(red.id)).value]).toEqual([false, 0]);
	expect((await newest(a.id)).commit_sha).toBe('c'.repeat(40));
}, 120_000);

test('a missing metric cannot pass a zero limit or tighten a baseline', async () => {
	oidc = { event_name: 'pull_request', ref: 'refs/pull/90/merge', sha: 'e'.repeat(40) };
	const metric = (name: string, program: string) =>
		activeGate(
			admin,
			gateDef(`gates/${name}.ts`, {
				title: name,
				scope: 'global',
				runner: 'metric',
				rule: '== 0',
				strength: MEASURED,
				source: src(program)
			})
		);
	const valid = await metric('real-zero', 'console.log(0)');
	const empty = await metric('no-output', 'console.error("no observation")');
	const failed = await metric('failed-measure', 'console.log(0); process.exit(1)');
	const ws = mkdtempSync(join(tmpdir(), 'maia-no-measure-'));
	const result = await runner(ws);
	const evidence = async (id: string) => (await run('gate.get', { id })).verdicts;
	expect((await evidence(valid.id))[0]).toMatchObject({ pass: true, value: 0 });
	expect(await evidence(empty.id)).toHaveLength(0);
	expect(await evidence(failed.id)).toHaveLength(0);
	expect(result.code).toBe(1);
}, 60_000);

test('a proof without a source is explicitly unmeasured in a local preview', async () => {
	const { checkGates, summary } = await import('../scripts/gates-changed');
	const ws = mkdtempSync(join(tmpdir(), 'maia-proof-'));
	const preview = {
		intent: 'I-406',
		columns: ['name', 'runner', 'path', 'rule', 'source'],
		gates: [['G-413', 'proof', 'lean/Missing.lean', '== 1', '123456789abc']]
	};
	const checked = await checkGates(ws, [preview]);
	expect(checked).toMatchObject([{ name: 'G-413', status: 'unsourced' }]);
	expect(summary(checked, preview.intent).at(-1)).toContain('1 not measured');
});
