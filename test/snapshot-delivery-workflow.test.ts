import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { claims } from './helpers/fixtures';
import { REPOSITORY } from '../api/urls';

const file = readFileSync('.github/workflows/delivery.yml', 'utf8');
const setup = readFileSync('.github/actions/delivery-setup/action.yml', 'utf8');
const flow = Bun.YAML.parse(file) as any;
const tools = (Bun.YAML.parse(setup) as any).runs.steps;
const sha = 'a'.repeat(40);

test('the first manual dispatch pins its own trusted workflow and operation before any credentials', () => {
	expect(Object.keys(flow.on)).toEqual(['workflow_dispatch']);
	expect(flow.permissions).toEqual({});
	expect(file + setup).not.toMatch(/id-token:|write-all|MAIA_BOT_|REDPILL_API_KEY/);
	const pin = flow.jobs.pin.steps[0].run;
	const env = {
		GITHUB_REPOSITORY: REPOSITORY,
		GITHUB_EVENT_NAME: 'workflow_dispatch',
		GITHUB_REF: 'refs/heads/main',
		GITHUB_SHA: sha,
		GITHUB_WORKFLOW_SHA: sha,
		GITHUB_RUN_ATTEMPT: '1',
		GITHUB_WORKFLOW_REF: REPOSITORY + '/.github/workflows/delivery.yml@refs/heads/main',
		MAIA_OPERATION: 'inspect',
		MAIA_RUNNER: sha
	};
	const run = (patch: NodeJS.ProcessEnv) =>
		spawnSync('bash', ['-c', pin], { env: { ...env, ...patch } }).status;
	for (const op of ['inspect', 'policy', 'publish', 'next', 'live'])
		expect(run({ MAIA_OPERATION: op })).toBe(0);
	for (const patch of [
		{ MAIA_OPERATION: 'skip' },
		{ MAIA_RUNNER: sha.toUpperCase() },
		{ GITHUB_REF: 'refs/heads/next' },
		{ GITHUB_RUN_ATTEMPT: '2' },
		{ GITHUB_WORKFLOW_SHA: 'b'.repeat(40) },
		{ GITHUB_REPOSITORY: 'other/fork' },
		{ GITHUB_EVENT_NAME: 'push' }
	])
		expect(run(patch)).not.toBe(0);
	for (const input of [
		'operation',
		'runner',
		'base',
		'review',
		'policy',
		'snapshot',
		'artifact',
		'verifier'
	])
		expect(flow.env['MAIA_' + input.toUpperCase()]).toBe('${{ inputs.' + input + ' }}');
});

test('operator credentials are isolated from setup, scoped to their target and never passed to PRs', () => {
	expect(Object.keys(flow.jobs).sort()).toEqual(['live', 'next', 'pin', 'publish', 'review']);
	expect(JSON.stringify(flow.env) + setup + JSON.stringify(flow.jobs.pin)).not.toContain(
		'secrets.'
	);
	for (const name of ['review', 'publish', 'next', 'live']) {
		const job = flow.jobs[name];
		const deploy = name === 'next' || name === 'live';
		expect(job.needs).toBe('pin');
		expect(job.if).toContain("github.ref == 'refs/heads/main'");
		expect(job.permissions).toEqual({
			contents: name === 'publish' || name === 'live' ? 'write' : 'read',
			...(deploy ? { actions: 'read', attestations: 'read' } : {})
		});
		expect(job.environment).toBe(deploy ? name : undefined);
		expect(job.steps[0]).toEqual({
			uses: 'actions/checkout@v4',
			with: { 'fetch-depth': 0, 'persist-credentials': name === 'publish' }
		});
		expect(job.steps[1].uses).toBe('./.github/actions/delivery-setup');
		expect(JSON.stringify(job.steps.slice(0, -1))).not.toContain('secrets.');
		const step = job.steps.at(-1);
		expect(step.run).toBe('bun --no-env-file delivery/operator.ts');
		expect(step.env.NEON_API_KEY).toBe('${{ secrets.NEON_API_KEY }}');
		expect(step.env.MAIA_PAGES_TOKEN).toBe(
			name === 'live' ? '${{ github.token }}' : undefined
		);
		expect(step.env.NEXT_PAGES_DEPLOY_KEY).toBe(
			name === 'next' ? '${{ secrets.NEXT_PAGES_DEPLOY_KEY }}' : undefined
		);
		if (deploy) {
			const prefix = 'MAIA_' + name.toUpperCase() + '_';
			expect(step.env[prefix + 'POLAR_API_KEY']).toBe('${{ secrets.POLAR_API_KEY }}');
			expect(step.env[prefix + 'POSTMARK_SERVER_TOKEN']).toBe('${{ secrets.POSTMARK_MAIL_KEY }}');
		} else expect(Object.keys(step.env).sort()).toEqual(['NEON_API_KEY', 'RUNNER_ENVIRONMENT']);
	}
	expect(tools[1].with['bun-version']).toBe('1.4.4');
	expect(tools[3].run).toContain('bun install --frozen-lockfile --ignore-scripts');
	expect(tools[3].run).toContain('neon@9.15.3');
});

test('the actual deployment step downloads only a successful matching verifier run and demands provenance', () => {
	const root = mkdtempSync(join(tmpdir(), 'maia-verifier-'));
	const metadata = {
		id: 123,
		repository: { full_name: REPOSITORY },
		head_repository: { full_name: REPOSITORY },
		head_sha: sha,
		head_branch: 'main',
		path: '.github/workflows/verify-snapshot.yml',
		event: 'workflow_dispatch',
		run_attempt: 1,
		status: 'completed',
		conclusion: 'success'
	};
	const verify = tools.at(-1);
	expect(verify.if).toBe("env.MAIA_OPERATION == 'next' || env.MAIA_OPERATION == 'live'");
	try {
		writeFileSync(
			join(root, 'gh'),
			`#!/bin/bash
set -eu
case "$1" in
api) [[ "$2" == "repos/$GITHUB_REPOSITORY/actions/runs/123" ]] || exit 1
  echo "$META" ;;
run) [[ "$*" == "run download 123 --repo $GITHUB_REPOSITORY --name snapshot-evidence --dir $RUNNER_TEMP/evidence" ]] || exit 1
  printf fixture > "$RUNNER_TEMP/evidence/release.tar" ;;
attestation) [[ "$2" == verify && "$*" == *"--source-digest $GITHUB_SHA --signer-digest $GITHUB_SHA --deny-self-hosted-runners"* ]] || exit 1
  exit "$VERDICT" ;;
*) exit 1 ;;
esac
`,
			{ mode: 0o700 }
		);
		const attempt = (change: object, env: NodeJS.ProcessEnv = {}) => {
			const dir = mkdtempSync(join(root, 'run-'));
			const result = spawnSync('bash', ['-c', verify.run], {
				env: {
					PATH: root + ':' + process.env.PATH,
					RUNNER_TEMP: dir,
					GITHUB_REPOSITORY: REPOSITORY,
					GITHUB_SHA: sha,
					MAIA_VERIFIER: '123',
					MAIA_ARTIFACT: createHash('sha256').update('fixture').digest('hex'),
					META: JSON.stringify({ ...metadata, ...change }),
					VERDICT: '0',
					...env
				}
			});
			return [result.status, existsSync(join(dir, 'evidence/release.tar'))];
		};
		expect(attempt({})).toEqual([0, true]);
		for (const change of [
			{ id: 124 },
			{ head_sha: 'b'.repeat(40) },
			{ head_branch: 'next' },
			{ run_attempt: 2 },
			{ status: 'queued' },
			{ conclusion: 'failure' },
			{ path: 'other.yml' },
			{ event: claims.main(sha).event },
			{ head_repository: { full_name: 'fork/project' } }
		])
			expect(attempt(change)).toEqual([1, false]);
		expect(attempt({}, { MAIA_VERIFIER: '../other' })).toEqual([1, false]);
		expect(attempt({}, { MAIA_ARTIFACT: 'f'.repeat(64) })).toEqual([1, true]);
		expect(attempt({}, { VERDICT: '1' })).toEqual([1, true]);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});
