// I-458: the contract and the observer start beside the deployment. A wait ends in what it waited
// for or in a red job, never in a guess, and only success in this very run counts.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { neededJobs, servesNext, succeeded, until } from '../delivery/wait';

const sha = 'a'.repeat(40);
const run = (file: string, ref = 'main') =>
	`MaiaCityCoop/maia.city/.github/workflows/${file}@refs/heads/${ref}`;
const job = (name: string, conclusion: string | null = 'success', head_sha = sha) => ({
	name,
	status: conclusion ? 'completed' : 'in_progress',
	conclusion,
	head_sha
});
/** A clock that only moves when someone sleeps. */
const clock = () => {
	let at = 0;
	return { now: () => at, sleep: async (ms: number) => void (at += ms) };
};

test('a wait ends with its answer, with the failure it hears of, or red when its time is up', async () => {
	let asked = 0;
	const third = async () => (++asked === 3 ? 'served' : undefined);
	expect(await until(third, 10_000, 2_000, clock())).toBe('served');
	asked = -99;
	await expect(until(third, 10_000, 2_000, clock())).rejects.toThrow('Waited too long');
	expect(asked).toBe(-94);
	const failed = async () => {
		throw Error('Job next ended as failure');
	};
	await expect(until(failed, 10_000, 2_000, clock())).rejects.toThrow('ended as failure');
});

test('the observer needs the deploy job of this run, and on next its contract', () => {
	const next = neededJobs(run('delivery.yml'), false);
	const live = neededJobs(run('delivery.yml'), true);
	expect(next).toEqual(['next', 'observe / contract / contract']);
	expect(live).toEqual(['live']);
	const contract = next[1];
	expect(succeeded([job('next'), job(contract), job('live', 'skipped')], next, sha)).toBe(true);
	expect(succeeded([job('live'), job('next', 'skipped')], live, sha)).toBe(true);
	// Not started, not listed or not ended is no success.
	for (const jobs of [[], [job('next')], [job(contract)], [job('next', null), job(contract)]])
		expect(succeeded(jobs, next, sha)).toBe(false);
	for (const ended of ['failure', 'cancelled', 'skipped', 'timed_out', 'neutral']) {
		expect(() => succeeded([job('next', ended), job(contract)], next, sha)).toThrow('Job next');
		expect(() => succeeded([job('next'), job(contract, ended)], next, sha)).toThrow('contract');
		expect(() => succeeded([job('live', ended)], live, sha)).toThrow('Job live');
	}
	expect(() => succeeded([job('live', 'success', 'b'.repeat(40))], live, sha)).toThrow(
		'Unexpected'
	);
	expect(() => succeeded([job('live'), job('live')], live, sha)).toThrow('Unexpected');
	// By hand an observation is a run of its own: it deployed nothing, and next still has a contract.
	expect(neededJobs(run('stage-snapshot.yml'), false)).toEqual(['contract / contract']);
	expect(neededJobs(run('stage-snapshot.yml'), true)).toEqual([]);
	for (const other of [undefined, '', run('ci.yml'), run('delivery.yml', 'feature')])
		expect(() => neededJobs(other, true)).toThrow('Unknown delivery run');
});

test('the contract starts only when next serves exactly this commit', async () => {
	const health = { ready: true, env: 'next', commit: sha };
	const served = (body: object, status = 200) =>
		servesNext(sha, (async () => Response.json(body, { status })) as unknown as typeof fetch);
	expect(await served(health)).toBe(true);
	for (const other of [{ commit: 'b'.repeat(40) }, { ready: false }, { env: 'live' }])
		expect(await served({ ...health, ...other })).toBeUndefined();
	expect(await served(health, 503)).toBeUndefined();
	const offline = (async () => {
		throw Error('offline');
	}) as unknown as typeof fetch;
	expect(await servesNext(sha, offline)).toBeUndefined();
	await expect(servesNext('main', offline)).rejects.toThrow('Missing candidate');
});

test('the observer waits before it checks or proves anything, and no step may be skipped', () => {
	const yaml = (file: string) =>
		Bun.YAML.parse(readFileSync(`.github/workflows/${file}.yml`, 'utf8')) as any;
	const { observe, contract } = yaml('stage-snapshot').jobs;
	expect(observe.if).toBe("github.ref == 'refs/heads/main'");
	expect(observe.permissions).toEqual({
		contents: 'read',
		actions: 'read',
		attestations: 'read',
		'id-token': 'write'
	});
	expect(JSON.stringify(observe)).not.toContain('secrets.');
	const order = ['provenance.ts', 'wait.ts run', 'check-auth.ts', 'observe.ts'];
	const at = order.map((name) =>
		observe.steps.findIndex((s: { run?: string }) => s.run?.includes(name))
	);
	expect(at[0]).toBeGreaterThan(0);
	expect(at).toEqual([...at].sort((a, b) => a - b));
	for (const step of observe.steps) {
		expect(step.if).toBeUndefined();
		expect(step['continue-on-error']).toBeUndefined();
	}
	// The contract cannot ask for an identity, and tests nothing before next serves the candidate.
	expect(contract.permissions).toEqual({ contents: 'read' });
	const called = yaml('neon-contract');
	expect(called.permissions).toEqual({ contents: 'read' });
	expect(called.jobs.contract.permissions).toBeUndefined();
	const { run: script } = called.jobs.contract.steps.at(-1);
	expect(script).toMatch(
		/unset NEON_API_KEY[\s\S]*\n\s*bun --no-env-file delivery\/wait\.ts next\n\s*CONTRACT_TARGET=neon/
	);
	// Each wait gives up before GitHub ends its job.
	const limits = [...readFileSync('delivery/wait.ts', 'utf8').matchAll(/(\d+) \* minute/g)];
	const [next, whole] = limits.map((m) => Number(m[1]));
	expect(next).toBeLessThan(called.jobs.contract['timeout-minutes']);
	expect(whole).toBeLessThan(observe['timeout-minutes']);
});

test('the wait itself ends red without its run, without its candidate and without an order', () => {
	const start = (argument: string, env: Record<string, string> = {}) =>
		Bun.spawnSync([process.execPath, '--no-env-file', 'delivery/wait.ts', argument], {
			env: { PATH: '/nonexistent', ...env }
		}).exitCode;
	expect(start('')).not.toBe(0);
	expect(start('next')).not.toBe(0);
	expect(start('run')).not.toBe(0);
	expect(start('run', { GITHUB_WORKFLOW_REF: run('delivery.yml') })).not.toBe(0);
});
