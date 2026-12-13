import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { REPOSITORY } from '../api/urls';

const main = 'refs/heads/main';
const workflow = REPOSITORY + '/.github/workflows/delivery.yml@' + main;
const operations = ['inspect', 'policy', 'publish', 'next', 'live'] as const;
const revision = /^(?!0{40}$)[a-f0-9]{40}$/;

// This checks the context of a protected GitHub job. It never authenticates an
// external caller. Keep the environment restrictions and Live authorization.
export function requireActions(
	settings: NodeJS.ProcessEnv,
	operation: (typeof operations)[number]
) {
	const sha = settings.GITHUB_SHA;
	if (
		!operations.includes(operation) ||
		settings.MAIA_OPERATION !== operation ||
		settings.CI !== 'true' ||
		settings.GITHUB_ACTIONS !== 'true' ||
		settings.RUNNER_ENVIRONMENT !== 'github-hosted' ||
		settings.GITHUB_EVENT_NAME !== 'workflow_dispatch' ||
		settings.GITHUB_RUN_ATTEMPT !== '1' ||
		settings.GITHUB_REPOSITORY !== REPOSITORY ||
		settings.GITHUB_REF !== main ||
		settings.GITHUB_WORKFLOW_REF !== workflow ||
		!sha ||
		!revision.test(sha) ||
		settings.GITHUB_WORKFLOW_SHA !== sha
	)
		throw Error('Untrusted delivery workflow');
	// Check the names only. Do not copy, log or dereference credential values.
	for (const key of Object.getOwnPropertyNames(settings)) {
		if (
			/^(?:ACTIONS_ID_TOKEN_REQUEST_|MAIA_BOT_|(?:MAIA_)?(?:GH|GITHUB)_APP_|(?:MAIA_)?(?:GH|GITHUB|APP|BOT)_TOKEN$|APP_PRIVATE_KEY$)/i.test(
				key
			) ||
			(key === 'MAIA_PAGES_TOKEN' && operation !== 'live') ||
			(key === 'NEXT_PAGES_DEPLOY_KEY' && operation !== 'next')
		)
			throw Error('Unexpected delivery credentials');
	}
	return sha;
}

// No inherited Git overrides, credentials, hooks or paths outside this checkout.
export function trustedCheckout(root: string, sha: string) {
	const git = (...args: string[]) => {
		const result = spawnSync(
			'git',
			['-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false', ...args],
			{
				cwd: root,
				encoding: 'utf8',
				timeout: 60000,
				stdio: ['ignore', 'pipe', 'ignore'],
				env: {
					PATH: '/usr/local/bin:/usr/bin:/bin',
					GIT_CONFIG_NOSYSTEM: '1',
					GIT_CONFIG_GLOBAL: '/dev/null',
					GIT_NO_REPLACE_OBJECTS: '1',
					GIT_OPTIONAL_LOCKS: '0',
					GIT_TERMINAL_PROMPT: '0'
				}
			}
		);
		if (result.status !== 0) throw Error('Trusted checkout unavailable');
		return result.stdout.trimEnd();
	};
	if (
		!revision.test(sha) ||
		realpathSync(root) !== root ||
		git('rev-parse', '--show-toplevel') !== root ||
		git('rev-parse', 'HEAD') !== sha ||
		git('status', '--porcelain', '--untracked-files=all', '--ignore-submodules=none') ||
		git('ls-files', '-v', '-z')
			.split('\0')
			.some((entry) => entry && !entry.startsWith('H '))
	)
		throw Error('Trusted checkout changed');
	return git;
}

export function verifyOrigin(git: (...args: string[]) => string, runner: string) {
	const origin = 'https://github.com/' + REPOSITORY;
	for (const flags of [[], ['--push']]) {
		const url = git('remote', 'get-url', '--all', ...flags, 'origin');
		if (url !== origin && url !== origin + '.git') throw Error('Unexpected origin');
	}
	if (git('rev-parse', 'refs/remotes/origin/main') !== runner) throw Error('Stale runner');
}
