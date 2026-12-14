import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { requireActions } from './actions';
import { LIVE_API_URL, LIVE_ORIGIN, NEXT_API_URL, REPOSITORY, STAGING_ORIGIN } from '../api/urls';
export type Target = 'next' | 'live';
export type Vars = Record<string, string>;
export const target = (env: Target) => {
	const live = env === 'live';
	const api = live ? LIVE_API_URL : NEXT_API_URL;
	const branch = new URL(api).hostname.split('-api.')[0];
	const domain = new URL(live ? LIVE_ORIGIN : STAGING_ORIGIN).hostname;
	const repo = live ? REPOSITORY : REPOSITORY.split('/')[0] + '/' + domain;
	return {
		live,
		api,
		branch,
		domain,
		url: live ? `https://github.com/${repo}.git` : `git@github.com:${repo}.git`
	};
};

export function required(settings: NodeJS.ProcessEnv, key: string) {
	const value = settings[key];
	if (!value?.trim()) throw Error('Missing host setting ' + key);
	return value;
}

// https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/githubs-ssh-key-fingerprints
const githubHost =
	'github.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl\n';

// Only remote Git operations get Pages credentials. Keep key material out of
// the site, command arguments, process environment and Neon workspace.
export function pagesAccess(settings: NodeJS.ProcessEnv, env: Target) {
	const { live, url } = target(env);
	const secret = required(settings, live ? 'MAIA_PAGES_TOKEN' : 'NEXT_PAGES_DEPLOY_KEY');
	return async <T>(root: string, use: (url: string, vars: Vars) => Promise<T>) => {
		if (live)
			return use(url, {
				GIT_CONFIG_COUNT: '1',
				GIT_CONFIG_KEY_0: `http.${url}.extraheader`,
				GIT_CONFIG_VALUE_0:
					'Authorization: Basic ' + Buffer.from(`x-access-token:${secret}`).toString('base64')
			});
		const dir = mkdtempSync(join(root, 'pages-'));
		try {
			const options = { flag: 'wx', mode: 0o600 };
			writeFileSync(join(dir, 'identity'), secret.trim() + '\n', options);
			writeFileSync(join(dir, 'hosts'), githubHost, options);
			return await use(url, {
				MAIA_SSH_DIR: dir,
				GIT_SSH_VARIANT: 'ssh',
				GIT_SSH_COMMAND:
					'/usr/bin/ssh -F /dev/null -o BatchMode=yes -o StrictHostKeyChecking=yes ' +
					'-o GlobalKnownHostsFile=/dev/null -o UserKnownHostsFile="$MAIA_SSH_DIR/hosts" ' +
					'-o HostKeyAlgorithms=ssh-ed25519 -o UpdateHostKeys=no -o IdentityAgent=none ' +
					'-o IdentitiesOnly=yes -i "$MAIA_SSH_DIR/identity"'
			});
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	};
}

// Start a cloud worker on Live (I-459). A missing one never holds back a delivery.
const OPTIONAL_LIVE = ['', '_2', '_3'].map((n) => 'MAIA_CLOUD_WORKER_FIRE_TOKEN' + n);

// Strictly separate target runtime, database, Neon control plane and Pages credentials.
export function deploymentRuntime(settings: NodeJS.ProcessEnv, env: Target): Vars {
	const names = ['POLAR_API_KEY', 'POSTMARK_SERVER_TOKEN'];
	if (env === 'live')
		names.push(
			'BETTER_AUTH_SECRET',
			'ZERNIO_API_KEY',
			'ZERNIO_WEBHOOK_SECRET',
			'MAIA_GITHUB_WEBHOOK_SECRET',
			'SUPADATA_API_KEY'
		);
	return {
		...Object.fromEntries(
			names.map((name) => [name, required(settings, 'MAIA_' + env.toUpperCase() + '_' + name)])
		),
		...Object.fromEntries(
			(env === 'live' ? OPTIONAL_LIVE : []).flatMap((name) => {
				const value = settings['MAIA_LIVE_' + name]?.trim();
				return value ? [[name, value]] : [];
			})
		),
		POLAR_SERVER: env === 'live' ? 'production' : 'sandbox',
		POLAR_ORGANIZATION_ID:
			env === 'live'
				? 'e1f13412-d5df-477a-8935-6c0abfaf46fb'
				: '838af8c7-f755-41e6-88e1-4a51d55c5293'
	};
}

export function deploymentSettings(settings: NodeJS.ProcessEnv, env: Target) {
	if (
		(env !== 'live' && env !== 'next') ||
		settings.MAIA_DB !== undefined ||
		settings.AUTH_MODE !== undefined
	)
		throw Error('Untrusted deployment host');
	const runner = requireActions(settings, env);
	const { live, api } = target(env);
	const secrets = deploymentRuntime(settings, env);
	const neonKey = required(settings, 'NEON_API_KEY');
	const pages = pagesAccess(settings, env);
	const liveDb = required(settings, 'MAIA_LIVE_PGHOST');

	return { runner, live, api, secrets, neonKey, pages, liveDb };
}
