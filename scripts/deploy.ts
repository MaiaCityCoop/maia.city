// The deploy of one environment, run by .github/workflows/deploy.yml (next) and promote.yml (live):
//   bun --no-env-file scripts/deploy.ts build <next|live>   the API bundle and the static site
//   bun --no-env-file scripts/deploy.ts api <next|live>     migrations, API, health
//   bun --no-env-file scripts/deploy.ts site <next|live>    publishes the site, once `api` is through
//   bun --no-env-file scripts/deploy.ts ship <next|live>    both, one after the other
// Secrets come in as env from the GitHub environment and are never printed. Values pulled from
// Neon (the database URL, the Realtime secret) are masked in the log before anything runs.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseEnv } from 'node:util';
import { retry } from '../api/retry';
import {
	LIVE_API_URL,
	LIVE_ORIGIN,
	LIVE_REALTIME_URL,
	NEXT_API_URL,
	NEXT_REALTIME_URL,
	STAGING_ORIGIN
} from '../api/urls';

export type Env = 'next' | 'live';
export const PROJECT = 'summer-wind-84184820';
const NEON_CLI_VERSION = '9.15.3';
const ROOT = resolve(import.meta.dir, '..');
const NEON = join(ROOT, 'tools/neon-cli/node_modules/.bin/neon');

/** Everything that differs between the two environments. Secrets by name only. */
export const TARGETS = {
	next: {
		api: NEXT_API_URL,
		realtime: NEXT_REALTIME_URL,
		app: STAGING_ORIGIN,
		pages: { repo: 'MaiaCityCoop/next.maia.city', cname: 'next.maia.city', auth: 'ssh' },
		polar: { server: 'sandbox', org: '838af8c7-f755-41e6-88e1-4a51d55c5293' },
		/** Runtime settings of the function: name on the function <- name of the GitHub secret. */
		secrets: { POLAR_API_KEY: 'POLAR_API_KEY', POSTMARK_SERVER_TOKEN: 'POSTMARK_MAIL_KEY' },
		/** Handed over once they are set; without them what they are for says so. */
		optional: { FAL_KEY: 'FAL_API_KEY', REDPILL_API_KEY: 'REDPILL_API_KEY' },
		pghost: 'MAIA_NEXT_PGHOST'
	},
	live: {
		api: LIVE_API_URL,
		realtime: LIVE_REALTIME_URL,
		app: LIVE_ORIGIN,
		pages: { repo: 'MaiaCityCoop/maia.city', cname: 'maia.city', auth: 'token' },
		polar: { server: 'production', org: 'e1f13412-d5df-477a-8935-6c0abfaf46fb' },
		secrets: {
			POLAR_API_KEY: 'POLAR_API_KEY',
			POSTMARK_SERVER_TOKEN: 'POSTMARK_MAIL_KEY',
			BETTER_AUTH_SECRET: 'BETTER_AUTH_SECRET',
			ZERNIO_API_KEY: 'ZERNIO_API_KEY',
			ZERNIO_WEBHOOK_SECRET: 'ZERNIO_WEBHOOK_SECRET',
			SUPADATA_API_KEY: 'SUPADATA_API_KEY'
		},
		optional: {},
		pghost: 'MAIA_LIVE_PGHOST'
	}
} as const;

/** The Neon branch id is the API host's first label: https://<branch id>-api.<suffix>. */
export const branchOf = (env: Env) => new URL(TARGETS[env].api).hostname.split('-api.')[0];

/**
 * The site's public settings. Every site asks its own API: live's answers no page but its own.
 * Accounts are the exception; they live on live for all, and next's API trusts live's tokens.
 */
export const siteEnv = (env: Env): Record<string, string> => ({
	PUBLIC_ENV_NAME: env,
	PUBLIC_API_URL: TARGETS[env].api,
	PUBLIC_AUTH_URL: LIVE_API_URL,
	PUBLIC_SIGNIN: 'passkey',
	PUBLIC_LIVE_APP_URL: LIVE_ORIGIN + '/',
	PUBLIC_REALTIME_URL: TARGETS[env].realtime
});

type Vars = Record<string, string | undefined>;
const base = (): Vars => ({
	PATH: process.env.PATH,
	HOME: process.env.HOME,
	LANG: 'C',
	CI: 'true'
});

/** Runs a command with only the given env; on failure names the step, never its env. */
function run(step: string, cmd: string[], env: Vars, quiet = false, cwd = ROOT): string {
	const result = spawnSync(cmd[0], cmd.slice(1), {
		cwd,
		env: { ...base(), ...env } as NodeJS.ProcessEnv,
		encoding: 'utf8',
		timeout: 600_000,
		maxBuffer: 64 * 1024 * 1024,
		stdio: ['ignore', quiet ? 'pipe' : 'inherit', quiet ? 'pipe' : 'inherit']
	});
	if (result.status !== 0) throw Error(`${step} failed (exit ${result.status ?? result.signal})`);
	return result.stdout ?? '';
}

function need(name: string): string {
	const value = process.env[name]?.trim();
	if (!value) throw Error('Missing setting ' + name);
	return value;
}

const mask = (value: string) => process.env.GITHUB_ACTIONS && console.log('::add-mask::' + value);
const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

export function build(env: Env, commit: string) {
	run('API bundle', ['bun', 'run', 'build:fn'], {});
	run('Engine', ['bun', 'run', 'engine'], {});
	run('Site build', ['bun', 'run', 'build'], { ...siteEnv(env), MAIA_COMMIT: commit });
	writeFileSync(join(ROOT, 'build/.nojekyll'), '');
}

/** The direct (unpooled) database of this environment, on the host the GitHub variable names. */
export function checkDatabase(value: string, expected: string): string {
	if (!URL.canParse(value)) throw Error('Unexpected Neon database');
	const url = new URL(value);
	if (
		!['postgresql:', 'postgres:'].includes(url.protocol) ||
		!url.username ||
		!url.password ||
		url.hostname.includes('-pooler.') ||
		url.hostname !== expected ||
		!url.pathname.slice(1)
	)
		throw Error('Unexpected Neon database');
	url.searchParams.set('sslmode', 'verify-full');
	return url.toString();
}

export type Pulled = { database: string; realtime: string };

/** Checks what `neon env pull` wrote: the right branch, its API, its database host. */
export function checkPulled(env: Env, vars: Vars, settings: Vars): Pulled {
	const branch = branchOf(env);
	if (
		vars.NEON_BRANCH !== env ||
		vars.NEON_BRANCH_ID !== branch ||
		`https://${branch}-api${vars.NEON_FUNCTION_HOST_SUFFIX}` !== TARGETS[env].api
	)
		throw Error('Neon branch identity mismatch');
	const expected = settings[TARGETS[env].pghost]?.trim() ?? '';
	if (!expected || (env === 'next' && expected === settings.MAIA_LIVE_PGHOST?.trim()))
		throw Error('Missing or wrong database host variable for ' + env);
	const database = checkDatabase(vars.DATABASE_URL_UNPOOLED ?? '', expected);
	const realtime = vars.NEON_REALTIME_SECRET?.trim() ?? '';
	if (!realtime) throw Error('Missing Realtime secret');
	return { database, realtime };
}

const neonEnv = (): Vars => ({ NEON_API_KEY: need('NEON_API_KEY') });

function pull(env: Env): Pulled {
	const version = run('Neon CLI version', [NEON, '--version'], {}, true);
	if (!/^(?:neon(?:ctl)?\s+)?9\.15\.3$/.test(version.trim())) throw Error('Unexpected Neon CLI');
	const dir = mkdtempSync(join(tmpdir(), 'maia-neon-'));
	const file = join(dir, env + '.env');
	try {
		writeFileSync(file, '', { flag: 'wx', mode: 0o600 });
		const fields =
			'NEON_BRANCH,NEON_BRANCH_ID,NEON_FUNCTION_HOST_SUFFIX,DATABASE_URL_UNPOOLED,NEON_REALTIME_SECRET';
		run(
			'Neon env pull',
			[
				NEON,
				'env',
				'pull',
				'--project-id',
				PROJECT,
				'--branch',
				branchOf(env),
				'--env',
				fields,
				'--file',
				file
			],
			neonEnv(),
			true
		);
		const vars = parseEnv(readFileSync(file, 'utf8'));
		if (vars.DATABASE_URL_UNPOOLED) mask(new URL(vars.DATABASE_URL_UNPOOLED).password);
		if (vars.NEON_REALTIME_SECRET) mask(vars.NEON_REALTIME_SECRET);
		return checkPulled(env, vars, process.env);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

/** The function's runtime settings, read from the GitHub secrets under their own names. */
export function runtime(env: Env, settings: Vars = process.env): Vars {
	const t = TARGETS[env];
	const out: Vars = { POLAR_SERVER: t.polar.server, POLAR_ORGANIZATION_ID: t.polar.org };
	for (const [name, secret] of Object.entries(t.secrets)) {
		const value = settings[secret]?.trim();
		if (!value) throw Error('Missing secret ' + secret);
		out[name] = value;
	}
	for (const [name, secret] of Object.entries(t.optional)) {
		const value = settings[secret]?.trim();
		if (value) out[name] = value;
	}
	return out;
}

function migrate(env: Env, db: Pulled, secrets: Vars) {
	const live = env === 'live';
	run('Migrations', ['bun', '--no-env-file', 'api/migrate.ts'], {
		NEON_BRANCH: env,
		API_URL: TARGETS[env].api,
		DATABASE_URL: db.database,
		NEON_REALTIME_SECRET: db.realtime,
		...(live
			? {
					BETTER_AUTH_SECRET: secrets.BETTER_AUTH_SECRET,
					POSTMARK_SERVER_TOKEN: secrets.POSTMARK_SERVER_TOKEN,
					ZERNIO_API_KEY: secrets.ZERNIO_API_KEY
				}
			: {})
	});
}

function deployApi(env: Env, db: Pulled, secrets: Vars, commit: string, bundle: string) {
	run(
		'Neon deploy',
		[NEON, 'deploy', '--project-id', PROJECT, '--branch', branchOf(env), '--no-env-pull', '-y'],
		{
			...neonEnv(),
			...secrets,
			// neon.ts: next runs its jobs hourly.
			MAIA_ENV: env,
			NEON_REALTIME_SECRET: db.realtime,
			MAIA_COMMIT: commit,
			MAIA_BUNDLE: bundle,
			// The CLI asks whether the build is done every two seconds unless told otherwise.
			NEON_FUNCTIONS_POLL_INTERVAL_MS: '500'
		}
	);
}

type Health = Record<string, unknown>;
/** /health?ready=1 of a deployed API that runs this commit and bundle. */
export function healthy(env: Env, h: Health, commit: string, bundle: string): boolean {
	return (
		h.ok === true &&
		h.ready === true &&
		h.env === env &&
		h.commit === commit &&
		h.bundle === bundle &&
		h.accountSystem === (env === 'live') &&
		h.invariants === 0 &&
		h.authUrl === LIVE_API_URL
	);
}

/**
 * Neon's old version answers for up to two minutes after a deploy, so one right answer may be
 * luck: this waits for five in a row, two seconds apart, for at most eight minutes.
 */
export async function untilHealthy(
	env: Env,
	commit: string,
	bundle: string,
	read: (url: string) => Promise<Response> = (url) =>
		fetch(url, { redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(5000) }),
	sleep?: (ms: number) => Promise<void>
) {
	let streak = 0;
	await retry(
		async () => {
			const response = await read(TARGETS[env].api + '/health?ready=1').catch((e: Error) => {
				console.log(`health: no answer (${e.message})`);
				return undefined;
			});
			const body = response?.status === 200 ? ((await response.json()) as Health) : {};
			streak = healthy(env, body, commit, bundle) ? streak + 1 : 0;
			if (streak < 5) throw Error(`health: ${streak} of 5 (commit ${String(body.commit ?? '-')})`);
		},
		{ attempts: 240, baseMs: 2000, maxMs: 2000, minMs: () => 2000, deadlineMs: 480_000, sleep }
	);
}

const GITHUB_HOST =
	'github.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl\n';

/** Git credentials for the Pages push only: live's job token, or next's deploy key. */
function pagesAuth(env: Env, dir: string): { url: string; vars: Vars } {
	const { repo, auth } = TARGETS[env].pages;
	if (auth === 'token') {
		const token = need('PAGES_TOKEN');
		const url = `https://github.com/${repo}.git`;
		const basic = Buffer.from(`x-access-token:${token}`).toString('base64');
		mask(basic);
		return {
			url,
			vars: {
				GIT_CONFIG_COUNT: '1',
				GIT_CONFIG_KEY_0: `http.${url}.extraheader`,
				GIT_CONFIG_VALUE_0: 'Authorization: Basic ' + basic
			}
		};
	}
	const options = { flag: 'wx', mode: 0o600 } as const;
	writeFileSync(join(dir, 'identity'), need('NEXT_PAGES_DEPLOY_KEY') + '\n', options);
	writeFileSync(join(dir, 'hosts'), GITHUB_HOST, options);
	return {
		url: `git@github.com:${repo}.git`,
		vars: {
			GIT_SSH_COMMAND:
				'ssh -F /dev/null -o BatchMode=yes -o StrictHostKeyChecking=yes ' +
				`-o UserKnownHostsFile=${join(dir, 'hosts')} -o IdentitiesOnly=yes -i ${join(dir, 'identity')}`
		}
	};
}

/** One fast-forward commit of build/ plus CNAME on the Pages repository's gh-pages. */
function publishSite(env: Env, commit: string) {
	const site = join(ROOT, 'build');
	const secrets = mkdtempSync(join(tmpdir(), 'maia-pages-'));
	try {
		const { url, vars } = pagesAuth(env, secrets);
		const git = (step: string, args: string[], auth = false) =>
			run(
				step,
				['git', '-c', 'core.hooksPath=/dev/null', ...args],
				{
					GIT_DIR: join(secrets, 'git'),
					GIT_WORK_TREE: site,
					GIT_TERMINAL_PROMPT: '0',
					...(auth ? vars : {})
				},
				true,
				site
			).trim();
		writeFileSync(join(site, 'CNAME'), TARGETS[env].pages.cname + '\n');
		git('Pages init', ['init', '--quiet']);
		git('Pages fetch', ['fetch', '--no-tags', '--depth=1', url, 'refs/heads/gh-pages'], true);
		const parent = git('Pages base', ['rev-parse', 'FETCH_HEAD']);
		git('Pages add', ['add', '--force', '--all', '.']);
		const tree = git('Pages tree', ['write-tree']);
		const message = `Publish ${env} ${commit}`;
		const id = ['-c', 'user.name=Maia City', '-c', 'user.email=delivery@maia.city'];
		const next = git('Pages commit', [...id, 'commit-tree', tree, '-p', parent, '-m', message]);
		git('Pages push', ['push', url, `${next}:refs/heads/gh-pages`], true);
		console.log(`site: ${TARGETS[env].app} at ${next}`);
	} finally {
		rmSync(secrets, { recursive: true, force: true });
	}
}

async function shipApi(env: Env, commit: string) {
	const secrets = runtime(env);
	const bundle = sha256(readFileSync(join(ROOT, 'dist/fn/index.mjs')));
	const db = pull(env);
	console.log(`::group::migrations (${env})`);
	migrate(env, db, secrets);
	console.log('::endgroup::');
	console.log(`::group::API deploy (${env}, bundle ${bundle})`);
	deployApi(env, db, secrets, commit, bundle);
	console.log('::endgroup::');
	await untilHealthy(env, commit, bundle);
	console.log(`api: ${TARGETS[env].api} serves ${commit}`);
}

export async function ship(env: Env, commit: string) {
	await shipApi(env, commit);
	// People use the site: it goes out only once the API it needs answers.
	publishSite(env, commit);
}

if (import.meta.main) {
	const [step, env] = process.argv.slice(2);
	const commit = process.env.GITHUB_SHA ?? '';
	try {
		if (env !== 'next' && env !== 'live')
			throw Error('Usage: deploy.ts <build|api|site|ship> <next|live>');
		if (!/^[0-9a-f]{40}$/.test(commit)) throw Error('GITHUB_SHA must name the commit');
		if (step === 'build') build(env, commit);
		else if (step === 'api') await shipApi(env, commit);
		else if (step === 'site') publishSite(env, commit);
		else if (step === 'ship') await ship(env, commit);
		else throw Error('Unknown step ' + step);
	} catch (e) {
		console.error(`::error::deploy ${step} ${env}: ${(e as Error).message}`);
		process.exit(1);
	}
}
