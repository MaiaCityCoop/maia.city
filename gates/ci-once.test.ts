import { beforeAll, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWK } from 'jose';
import type { CiClaims } from '../api/ci';
import { claims, recordingForge } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

let verify: (claims: Record<string, unknown>) => Promise<CiClaims>;
const commits = new Map<string, { tree: string; parents: string[] }>();
const { forge, posted: checks } = recordingForge({
	commit: async (sha: string) => {
		const c = commits.get(sha);
		if (!c) throw new Error('unknown commit');
		return c;
	}
});
const { ci, sql } = useLocal('gate-cionce', { forge });

beforeAll(async () => {
	const { CI_AUDIENCE, CI_ISSUER, verifyCiToken } = await import('../api/ci');
	const { publicKey, privateKey } = await generateKeyPair('RS256');
	const jwk: JWK = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' };
	const keys = createLocalJWKSet({ keys: [jwk] });
	verify = async (claims) =>
		verifyCiToken(
			`Bearer ${await new SignJWT(claims)
				.setProtectedHeader({ alg: 'RS256', kid: 'k1' })
				.setIssuer(CI_ISSUER)
				.setAudience(CI_AUDIENCE)
				.setIssuedAt()
				.setExpirationTime('5m')
				.sign(privateKey)}`,
			keys
		);
});

let n = 0;
function commit(tree: string, parents: string[] = []) {
	const sha = (++n).toString(16).padStart(40, 'c');
	commits.set(sha, { tree: tree.padEnd(40, '0'), parents });
	return sha;
}
const WF = 'MaiaCityCoop/maia.city/.github/workflows';
const ciRun = (sha: string, more: Record<string, unknown> = {}) => ({
	repository: 'MaiaCityCoop/maia.city',
	job_workflow_ref: `${WF}/ci.yml@refs/heads/main`,
	event_name: 'push',
	ref: 'refs/heads/main',
	sha,
	run_id: `ci${sha}`,
	...more
});
const runnerPush = (sha: string, branch: 'main' | 'next'): CiClaims =>
	claims.main(sha, { branch, runId: `g${sha}` });
const posted = (sha: string) =>
	checks.filter((c) => c.sha === sha && c.name === 'maia ci').map((c) => c.conclusion);

test('CI on main is trusted for its pass; CI anywhere else is not', async () => {
	const sha = 'a'.repeat(40);
	expect(await verify(ciRun(sha))).toMatchObject({ sha, ref: 'refs/heads/main', runner: 'ci' });
	for (const event_name of ['workflow_dispatch', 'schedule'])
		expect((await verify(ciRun(sha, { event_name }))).runner).toBe('ci');
	const refused = [
		ciRun(sha, { event_name: 'pull_request', ref: 'refs/pull/7/merge' }),
		ciRun(sha, { job_workflow_ref: `${WF}/ci.yml@refs/pull/7/merge`, ref: 'refs/pull/7/merge' }),
		ciRun(sha, { event_name: 'merge_group', ref: `refs/heads/gh-readonly-queue/main/pr-7-${sha}` }),
		ciRun(sha, { ref: 'refs/heads/next', job_workflow_ref: `${WF}/ci.yml@refs/heads/next` }),
		ciRun(sha, { job_workflow_ref: `${WF}/ci.yml@refs/heads/feature`, ref: 'refs/heads/feature' })
	];
	for (const c of refused) await expect(verify(c)).rejects.toThrow(/untrusted/);
});

test("CI's token reaches only ci.passed, and the gate runner's never does", async () => {
	const m = commit('only');
	const fromCi = await verify(ciRun(m));
	await expect(ci('gate.plan', {}, fromCi)).rejects.toThrow(/forbidden/);
	await expect(ci('gate.finish', {}, fromCi)).rejects.toThrow(/forbidden/);
	await expect(ci('ci.passed', {}, runnerPush(m, 'main'))).rejects.toThrow(/forbidden/);
	// The run cannot claim a tree: the input is empty.
	await expect(ci('ci.passed', { tree: 'x' }, fromCi)).rejects.toThrow(/bad_input/);
});

test('a CI pass on main is posted on that commit, the next promotion head', async () => {
	const m = commit('t1', [commit('t0')]);
	const r = await ci('ci.passed', {}, await verify(ciRun(m)));
	expect(r).toMatchObject({ commit: m, tree: 't1'.padEnd(40, '0') });
	expect(posted(m)).toEqual(['success']);
});

test('a push to next carries the pass to its merge commit when the tree matches', async () => {
	const m = commit('t2', [commit('t1')]);
	await ci('ci.passed', {}, await verify(ciRun(m)));
	const nx = commit('t2', [commit('told'), m]);
	expect((await ci('ci.carry', {}, runnerPush(nx, 'next'))).pass).toBe(true);
	expect(posted(nx)).toEqual(['success']);
});

test('a tree CI never passed gets a failing check, and carry is for next only', async () => {
	const nx = commit('untested', [commit('t2')]);
	expect((await ci('ci.carry', {}, runnerPush(nx, 'next'))).pass).toBe(false);
	expect(posted(nx)).toEqual(['failure']);
	await expect(ci('ci.carry', {}, runnerPush(commit('t2'), 'main'))).rejects.toThrow(/next_only/);
});

type Wf = {
	on: { pull_request?: { branches: string[] } };
	permissions?: Record<string, string>;
	jobs: Record<
		string,
		{ needs?: string | string[]; if?: string; permissions?: Record<string, string> }
	>;
};
const wf = (f: string) =>
	Bun.YAML.parse(readFileSync(new URL(`../.github/workflows/${f}`, import.meta.url), 'utf8')) as Wf;

test('CI runs on PRs into main only, and a separate job reports the pass from main', () => {
	const w = wf('ci.yml');
	expect(w.on.pull_request?.branches).toEqual(['main']);
	expect(w.permissions?.['id-token']).toBeUndefined();
	expect(w.jobs.ci.permissions?.['id-token']).toBeUndefined();
	const report = Object.values(w.jobs).find((j) => j.permissions?.['id-token'] === 'write');
	expect(report?.needs).toEqual('ci');
	expect(report?.if ?? '').toContain('refs/heads/main');
	const runner = readFileSync(new URL('../scripts/gate-runner.ts', import.meta.url), 'utf8');
	expect(runner).toContain("'ci.carry'");
});

test('an initialized Live stream rejects both fresh CI pass and carry callbacks', async () => {
	const policy = '1'.repeat(64),
		sha = 'b'.repeat(40);
	await sql('insert into delivery.policy values($1,array[$1::delivery.digest])', [policy]);
	await sql('insert into delivery.stream(verified,policy,runner) values($1,$2,$1)', [sha, policy]);
	const count = checks.length;
	await expect(ci('ci.passed', {}, await verify(ciRun(sha)))).rejects.toThrow('snapshot_authority');
	await expect(ci('ci.carry', {}, runnerPush(sha, 'next'))).rejects.toThrow('snapshot_authority');
	expect(checks).toHaveLength(count);
});
