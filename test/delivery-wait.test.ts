// I-458: the contract and the observer start beside the deployment. A wait ends in what it waited
// for or in a red job, never in a guess, and only success in this very run counts.
import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { LIVE_API_URL } from '../api/urls';
import { neededJobs, servesNext, succeeded, until, WAIT_MINUTES, waitFor } from '../delivery/wait';
import { releaseFixture } from './helpers/release-fixture';

const sha = 'a'.repeat(40);
const run = (file: string, ref = 'main') =>
	`MaiaCityCoop/maia.city/.github/workflows/${file}@refs/heads/${ref}`;
const job = (name: string, conclusion: string | null = 'success', head_sha = sha) => ({
	name,
	status: conclusion ? 'completed' : 'in_progress',
	conclusion,
	head_sha,
	run_attempt: 1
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
	const again = { ...job('live'), run_attempt: 2 };
	expect(() => succeeded([again], live, sha)).toThrow('Unexpected');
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
	// A wait outlasts the slowest deploy job GitHub allows, and gives up before its own job ends.
	const delivery = yaml('delivery').jobs;
	for (const deploy of [delivery.next, delivery.live])
		expect(WAIT_MINUTES).toBeGreaterThan(deploy['timeout-minutes']);
	for (const waiting of [called.jobs.contract, observe])
		expect(waiting['timeout-minutes']).toBeGreaterThanOrEqual(WAIT_MINUTES + 5);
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

/** GitHub's CLI, answering only the one question it may be asked: a new answer each time. */
function github(answers: (object[] | string)[]) {
	const dir = mkdtempSync(join(tmpdir(), 'maia-gh-'));
	answers.forEach((answer, n) => {
		const text = typeof answer === 'string' ? answer : JSON.stringify({ jobs: answer });
		writeFileSync(join(dir, `answer-${n}`), text);
	});
	writeFileSync(
		join(dir, 'gh'),
		`#!/bin/bash
[[ "$*" == "api repos/MaiaCityCoop/maia.city/actions/runs/77/attempts/1/jobs?per_page=100" ]] || exit 1
n=$(cat "$DIR/asked" 2>/dev/null || echo 0)
echo $((n + 1)) > "$DIR/asked"
[[ -f "$DIR/answer-$n" ]] || n=${answers.length - 1}
if [[ "$(cat "$DIR/answer-$n")" == hang ]]; then exec sleep 5; fi
exec cat "$DIR/answer-$n"
`,
		{ mode: 0o700 }
	);
	const env = {
		PATH: `${dir}:/usr/bin:/bin`,
		DIR: dir,
		GITHUB_WORKFLOW_REF: run('delivery.yml'),
		GITHUB_RUN_ID: '77',
		GITHUB_SHA: sha,
		SIGNATURE: 'signed'
	};
	const asked = () => Number(readFileSync(join(dir, 'asked'), 'utf8'));
	return { env, asked, [Symbol.dispose]: () => rmSync(dir, { recursive: true, force: true }) };
}

test("the observer's wait asks GitHub until this run's deploy job succeeded, and only that job", async () => {
	const running = [job('live', null)];
	const done = [job('live')];
	{
		// No answer, junk, an answer without jobs, a job of a similar name: none of them is success.
		using gh = github(['hang', 'junk', '{}', [job('observe / live')], running, done]);
		expect(await waitFor('run', gh.env, { clock: clock(), askMs: 1_000 })).toBe(true);
		expect(gh.asked()).toBe(6);
	}
	for (const ended of ['failure', 'cancelled', 'skipped']) {
		using gh = github([running, [job('live', ended)]]);
		await expect(waitFor('run', gh.env, { clock: clock() })).rejects.toThrow('ended as ' + ended);
	}
	using second = github([[{ ...job('live'), run_attempt: 2 }]]);
	await expect(waitFor('run', second.env, { clock: clock() })).rejects.toThrow('Unexpected job');
	// The step itself: green on success, red on a failure.
	const step = (answers: object[][]) => {
		using gh = github(answers);
		return Bun.spawnSync([process.execPath, '--no-env-file', 'delivery/wait.ts', 'run'], {
			env: gh.env
		}).exitCode;
	};
	expect(step([done])).toBe(0);
	expect(step([[job('live', 'failure')]])).not.toBe(0);
});

test('a wait that runs out of time is red, for the contract and for the observer', async () => {
	const offline = (async () => {
		throw Error('offline');
	}) as unknown as typeof fetch;
	const waiting = waitFor('next', { CANDIDATE: sha }, { read: offline, clock: clock() });
	await expect(waiting).rejects.toThrow('Waited too long');
	using gh = github([[job('live', null)]]);
	// Each look at the clock is a minute: the real questions to the stand-in stay few.
	let at = 0;
	const hurried = { now: () => (at += 60_000), sleep: async () => {} };
	await expect(waitFor('run', gh.env, { clock: hurried })).rejects.toThrow('Waited too long');
	expect(gh.asked()).toBeGreaterThanOrEqual(WAIT_MINUTES - 2);
});

test('the observer proves itself only after a steady exact release that is closed to strangers', () => {
	const dir = mkdtempSync(join(tmpdir(), 'maia-observe-'));
	try {
		const archive = releaseFixture(sha);
		const at = (path: string) => join(dir, path);
		for (const path of ['evidence', 'runner/api']) mkdirSync(at(path), { recursive: true });
		writeFileSync(at('evidence/release.tar'), archive);
		for (const path of ['neon.ts', 'api/jobs.ts']) writeFileSync(at('runner/' + path), 'export {}');
		const digest = (bytes: string | Buffer) => createHash('sha256').update(bytes).digest('hex');
		releaseFixture(sha, (files) =>
			writeFileSync(at('site'), files.get('build/build-manifest.txt')!)
		);
		const observe = (served: string, live = false, env: Record<string, string> = {}) => {
			writeFileSync(at('log'), '');
			const health = {
				ok: true,
				ready: true,
				env: live ? 'live' : 'next',
				commit: sha,
				bundle: digest('export default 1'),
				accountSystem: live,
				invariants: 0,
				authUrl: LIVE_API_URL
			};
			const preload = resolve('test/helpers/served-release.ts');
			const { exitCode } = Bun.spawnSync(
				[process.execPath, '--no-env-file', '--preload', preload, resolve('delivery/observe.ts')],
				{
					cwd: dir,
					env: {
						PATH: process.env.PATH ?? '',
						SNAPSHOT: '7',
						CANDIDATE: sha,
						MANIFEST: 'b'.repeat(64),
						ARTIFACT: digest(archive),
						VERIFIER: '42',
						...(live ? { SIGNATURE: 'c'.repeat(64) } : {}),
						ACTIONS_ID_TOKEN_REQUEST_URL: 'https://token.invalid/?x=1',
						ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'test',
						SERVED: served,
						HEALTH: JSON.stringify(health),
						SITE: at('site'),
						LOG: at('log'),
						...env
					}
				}
			);
			return [exitCode, readFileSync(at('log'), 'utf8').trim().split('\n')] as const;
		};
		const strangers = ['anonymous /mcp', 'anonymous /api/op/intent.list'];
		const steady = ['x', 'x', 'x', 'x', 'x', ...strangers, 'x', 'token'];
		expect(observe('x')).toEqual([0, [...steady, '/ci/snapshot.stage']]);
		expect(observe('x', true)).toEqual([0, [...steady, '/ci/snapshot.observe']]);
		// One old or missing answer starts the count again.
		expect(observe('xxxxoxxex')).toEqual([0, [...'xxxxoxxe', ...steady, '/ci/snapshot.stage']]);
		// Also the look after the check counts: an old answer there begins the whole window anew.
		expect(observe('xxxxxox')).toEqual([
			0,
			[...'xxxxx', ...strangers, 'o', ...steady, '/ci/snapshot.stage']
		]);
		// An open door, or a release that never holds, ends red and never asks for an identity.
		for (const [served, env] of [
			['x', { OPEN: '/mcp' }],
			['x', { OPEN: '/api/op/intent.list' }],
			['o', {}],
			['xo'.repeat(200), {}]
		] as const) {
			const [code, log] = observe(served, false, { ...env });
			expect(code).not.toBe(0);
			expect(log).not.toContain('token');
			expect(log.join()).not.toContain('/ci/');
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}, 30_000);
