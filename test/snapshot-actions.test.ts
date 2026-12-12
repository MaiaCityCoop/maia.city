import { dispatch, proposal, verifyOrigin } from '../delivery/operator';
import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { requireActions, trustedCheckout } from '../delivery/actions';

const sha = 'a'.repeat(40);
const settings = {
	CI: 'true',
	GITHUB_ACTIONS: 'true',
	RUNNER_ENVIRONMENT: 'github-hosted',
	GITHUB_REPOSITORY: 'MaiaCityCoop/maia.city',
	GITHUB_REF: 'refs/heads/main',
	GITHUB_SHA: sha,
	GITHUB_WORKFLOW_REF: 'MaiaCityCoop/maia.city/.github/workflows/delivery.yml@refs/heads/main',
	GITHUB_WORKFLOW_SHA: sha,
	GITHUB_EVENT_NAME: 'workflow_dispatch',
	GITHUB_RUN_ATTEMPT: '1',
	MAIA_OPERATION: 'inspect'
};

test('a first manual dispatch on the exact trusted main revision can perform only the selected operation', () => {
	for (const operation of ['policy', 'publish', 'next', 'live', 'inspect'] as const) {
		const env = { ...settings, MAIA_OPERATION: operation };
		expect(requireActions(env, operation)).toBe(sha);
		expect(() => requireActions(env, operation === 'live' ? 'next' : 'live')).toThrow('Untrusted');
	}
	for (const key of Object.keys(settings))
		expect(() => requireActions({ ...settings, [key]: undefined }, 'inspect')).toThrow('Untrusted');
	for (const patch of [
		{ RUNNER_ENVIRONMENT: 'self-hosted' },
		{ GITHUB_RUN_ATTEMPT: '2' },
		{ GITHUB_REPOSITORY: 'fork/maia.city' },
		{ GITHUB_REF: 'refs/heads/review' },
		{ GITHUB_EVENT_NAME: 'push' },
		{ GITHUB_EVENT_NAME: 'pull_request_target' },
		{ GITHUB_WORKFLOW_REF: settings.GITHUB_WORKFLOW_REF.replace('delivery', 'other') },
		{ GITHUB_WORKFLOW_REF: settings.GITHUB_WORKFLOW_REF.replace('main', 'next') },
		{ GITHUB_WORKFLOW_SHA: 'b'.repeat(40) },
		...[sha.toUpperCase(), sha.slice(0, 39), '0'.repeat(40)].map((s) => ({
			GITHUB_SHA: s,
			GITHUB_WORKFLOW_SHA: s
		}))
	])
		expect(() => requireActions({ ...settings, ...patch }, 'inspect')).toThrow('Untrusted');
});

test('unexpected credential names fail closed without reading or echoing credential values', () => {
	for (const key of [
		'ACTIONS_ID_TOKEN_REQUEST_TOKEN',
		'ACTIONS_ID_TOKEN_REQUEST_URL',
		'GH_TOKEN',
		'GITHUB_TOKEN',
		'MAIA_BOT_APP_ID',
		'MAIA_BOT_PRIVATE_KEY',
		'GITHUB_APP_TOKEN',
		'MAIA_PAGES_TOKEN',
		'NEXT_PAGES_DEPLOY_KEY'
	]) {
		const env = Object.defineProperty({ ...settings }, key, {
			get() {
				throw new Error('credential accessed');
			}
		});
		expect(() => requireActions(env, 'inspect')).toThrow('Unexpected delivery credentials');
	}
	for (const [operation, key] of [
		['live', 'MAIA_PAGES_TOKEN'],
		['next', 'NEXT_PAGES_DEPLOY_KEY']
	] as const) {
		const env: NodeJS.ProcessEnv = Object.defineProperty(
			{ ...settings, MAIA_OPERATION: operation },
			key,
			{
				get() {
					throw new Error('credential accessed');
				}
			}
		);
		expect(requireActions(env, operation)).toBe(sha);
		for (const other of ['policy', 'publish', 'next', 'live'] as const)
			if (other !== operation) {
				env.MAIA_OPERATION = other;
				expect(() => requireActions(env, other)).toThrow('Unexpected delivery credentials');
			}
	}
});

test('trusted checkout rejects another revision, aliases, dirty index, hidden edits and untracked files', () => {
	const root = realpathSync(mkdtempSync(join(tmpdir(), 'maia-actions-')));
	const git = (...args: string[]) =>
		execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
	try {
		git('init', '-q');
		const file = join(root, 'runner.ts');
		writeFileSync(file, 'reviewed');
		git('add', 'runner.ts');
		git(
			'-c',
			'user.name=Fixture',
			'-c',
			'user.email=test@example.invalid',
			'commit',
			'-qm',
			'trusted'
		);
		const commit = git('rev-parse', 'HEAD');
		const verify = () => trustedCheckout(root, commit);
		expect(verify).not.toThrow();
		expect(() => trustedCheckout(root, sha)).toThrow();
		const nested = join(root, 'nested');
		mkdirSync(nested);
		expect(() => trustedCheckout(nested, commit)).toThrow();
		symlinkSync(root, join(nested, 'link'));
		expect(() => trustedCheckout(join(nested, 'link'), commit)).toThrow();
		expect(verify).toThrow();
		rmSync(nested, { force: true, recursive: true });
		writeFileSync(file, 'edited');
		expect(verify).toThrow();
		git('update-index', '--assume-unchanged', 'runner.ts');
		expect(git('status', '--porcelain')).toBe('');
		expect(verify).toThrow();
		git('update-index', '--no-assume-unchanged', 'runner.ts');
		git('add', 'runner.ts');
		expect(verify).toThrow();
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test('operator pins both origin directions, main and approved base before proposing', () => {
	const env = {
		...settings,
		MAIA_RUNNER: sha,
		MAIA_BASE: sha,
		MAIA_POLICY: '1'.repeat(64),
		MAIA_REVIEW: 'I-439'
	};
	expect(dispatch(env)).toEqual({ operation: 'inspect', runner: sha });
	expect(() => dispatch(settings)).toThrow('pin');
	const remote = 'https://github.com/MaiaCityCoop/maia.city';
	const origin =
		(push = remote, main = sha) =>
		(...args: string[]) =>
			args[0] === 'rev-parse' ? main : args.includes('--push') ? push : remote;
	verifyOrigin(origin(remote + '.git'), sha);
	for (const url of [remote + '2', remote + '\n' + remote, 'file:///tmp/origin'])
		expect(() => verifyOrigin(origin(url), sha)).toThrow('origin');
	expect(() => verifyOrigin(origin(remote, '0'.repeat(40)), sha)).toThrow('Stale');
	expect(proposal(env, sha)).toMatchObject({ intent: 'I-439', base: sha });
	const stream = { verified: 'b'.repeat(40), policy: env.MAIA_POLICY, runner: sha };
	expect(() => proposal(env, sha, stream)).toThrow('pins');
	expect(() => proposal({ ...env, MAIA_BASE: stream.verified }, sha)).toThrow('pins');
	const id = 'ffb7ab14-5345-4db4-bf98-a1d7bc2f2872';
	expect(() => proposal({ ...env, MAIA_REVIEW: id }, sha)).toThrow('review');
	expect(
		proposal({ ...env, MAIA_BASE: stream.verified, MAIA_REVIEW: id }, sha, stream)
	).toMatchObject({ rollback: id });
});
