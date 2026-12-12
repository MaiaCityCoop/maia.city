// Installed on the trusted operator host. Never load a CLI, package script,
// deployment policy or migration program from the supplied archive.
import { execFile } from 'node:child_process';
import {
	copyFileSync,
	existsSync,
	lstatSync,
	mkdirSync,
	readFileSync,
	readdirSync,
	realpathSync,
	symlinkSync,
	unlinkSync,
	writeFileSync
} from 'node:fs';
import { hostname } from 'node:os';
import { join, resolve } from 'node:path';
import { parseEnv, promisify } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';
import { Pool } from 'pg';
import { LIVE_API_URL, LIVE_ORIGIN, NEXT_API_URL, REPOSITORY, STAGING_ORIGIN } from '../api/urls';
import { withDeploymentPreflight } from './authorization';
import { verifyApi, verifyDeployment } from './deploy';

type Target = 'next' | 'live';
type Vars = Record<string, string>;
type Command = {
	cmd: 'git' | 'neon' | 'bun';
	args: string[];
	cwd: string;
	env: Vars;
	signal: AbortSignal;
};
export type Host = {
	root: string;
	settings: NodeJS.ProcessEnv;
	execute: (request: Command) => Promise<string>;
	read: (url: string, signal: AbortSignal) => Promise<Response>;
	wait: (signal: AbortSignal) => Promise<void>;
};
const project = 'summer-wind-84184820';
const oid = /^[a-f0-9]{40}$/;
const path = '/usr/local/bin:/usr/bin:/bin';
const target = (env: Target) => {
	const live = env === 'live';
	const api = live ? LIVE_API_URL : NEXT_API_URL;
	const branch = new URL(api).hostname.split('-api.')[0];
	const domain = new URL(live ? LIVE_ORIGIN : STAGING_ORIGIN).hostname;
	const repo = live ? REPOSITORY : REPOSITORY.split('/')[0] + '/' + domain;
	return { live, api, branch, domain, url: 'https://github.com/' + repo + '.git' };
};

function required(settings: NodeJS.ProcessEnv, key: string) {
	const value = settings[key];
	if (!value?.trim()) throw Error('Missing host setting ' + key);
	return value;
}

function hostGuard(settings: NodeJS.ProcessEnv, env: Target) {
	if (
		(env !== 'live' && env !== 'next') ||
		settings.MAIA_DEPLOY_HOST !== hostname() ||
		settings.MAIA_DEPLOY_TARGET !== env ||
		settings.CI ||
		settings.GITHUB_ACTIONS ||
		settings.ACTIONS_ID_TOKEN_REQUEST_TOKEN ||
		settings.MAIA_DB ||
		settings.AUTH_MODE
	)
		throw Error('Untrusted deployment host');
	const runner = required(settings, 'MAIA_DEPLOY_RUNNER');
	if (!oid.test(runner)) throw Error('Invalid runner');
	return runner;
}

// Strictly separate target runtime, database, Neon control plane and Pages credentials.
export function deploymentRuntime(settings: NodeJS.ProcessEnv, env: Target): Vars {
	const names = ['POLAR_API_KEY', 'POSTMARK_SERVER_TOKEN'];
	if (env === 'live')
		names.push(
			'BETTER_AUTH_SECRET',
			'REDPILL_API_KEY',
			'ZERNIO_API_KEY',
			'ZERNIO_WEBHOOK_SECRET',
			'MAIA_GITHUB_WEBHOOK_SECRET',
			'SUPADATA_API_KEY'
		);
	return {
		...Object.fromEntries(
			names.map((name) => [name, required(settings, 'MAIA_' + env.toUpperCase() + '_' + name)])
		),
		POLAR_SERVER: env === 'live' ? 'production' : 'sandbox',
		POLAR_ORGANIZATION_ID:
			env === 'live'
				? 'e1f13412-d5df-477a-8935-6c0abfaf46fb'
				: '838af8c7-f755-41e6-88e1-4a51d55c5293'
	};
}

function files(root: string): string[] {
	return readdirSync(root, { recursive: true, encoding: 'utf8' })
		.filter((name) => {
			const item = lstatSync(join(root, name));
			if (!item.isDirectory() && !item.isFile()) throw Error('Unexpected migration entry');
			return item.isFile();
		})
		.sort();
}
function trustedMigrations(prepared: string, trusted: string) {
	const source = join(prepared, 'db'),
		installed = join(trusted, 'db');
	const names = files(source);
	if (
		names.join('\n') !== files(installed).join('\n') ||
		names.some(
			(name) => !readFileSync(join(source, name)).equals(readFileSync(join(installed, name)))
		)
	)
		throw Error('Unreviewed database payload');
}

function checkDatabase(value: string, expected: string) {
	const url = new URL(value);
	if (
		!['postgresql:', 'postgres:'].includes(url.protocol) ||
		!url.username ||
		!url.password ||
		!/^ep-[a-z0-9-]+\.c-\d+\.eu-central-1\.aws\.neon\.tech$/.test(url.hostname) ||
		url.hostname.includes('-pooler.') ||
		url.hostname !== expected ||
		!url.pathname.slice(1) ||
		(url.port && url.port !== '5432') ||
		url.hash ||
		[...url.searchParams.keys()].some((k) => !['sslmode', 'channel_binding'].includes(k))
	)
		throw Error('Unexpected Neon database');
	url.searchParams.set('sslmode', 'verify-full');
	return url.toString();
}

// Poll at a fixed cadence while the previous version is draining. Only a
// successful probe may finish the wait. Abort leftover requests on exit.
export async function untilReady<T>(
	probe: (signal: AbortSignal) => Promise<T>,
	host: Pick<Host, 'wait'>,
	signal: AbortSignal
) {
	const stop = new AbortController();
	const active = AbortSignal.any([signal, stop.signal]);
	const { promise, resolve } = Promise.withResolvers<T>();
	try {
		for (let i = 0; i < 90; i++) {
			active.throwIfAborted();
			void probe(active).then(resolve, () => {});
			const result = await Promise.race([promise.then((value) => ({ value })), host.wait(active)]);
			if (result) {
				active.throwIfAborted();
				return result.value;
			}
		}
		throw Error('Deployment did not become ready');
	} finally {
		stop.abort();
	}
}

export async function deployArchive(
	db: Pool,
	env: Target,
	snapshot: string,
	archive: string,
	host: Host
) {
	const { root, settings } = host;
	const runner = hostGuard(settings, env);
	const { live, api, branch, domain, url } = target(env);
	const secrets = deploymentRuntime(settings, env);
	const neonKey = required(settings, 'NEON_API_KEY');
	const token = required(settings, 'MAIA_PAGES_TOKEN');
	const liveDb = required(settings, 'MAIA_LIVE_PGHOST');
	return withDeploymentPreflight(
		db,
		env,
		snapshot,
		archive,
		root,
		async (plan, auth, signal, confirm) => {
			if (auth.runner !== runner || realpathSync(root) !== root)
				throw Error('Untrusted installation');
			trustedMigrations(plan.root, root);
			const site = join(plan.root, 'build');
			if (existsSync(join(site, 'CNAME'))) throw Error('Site overrides deployment domain');
			const work = join(plan.root, 'host');
			mkdirSync(work, { mode: 0o700 });
			const base = { HOME: work, PATH: path, LANG: 'C', CI: 'true' };
			const run = async (cmd: Command['cmd'], args: string[], cwd: string, vars: Vars = {}) => {
				signal.throwIfAborted();
				try {
					return (await host.execute({ cmd, args, cwd, env: { ...base, ...vars }, signal })).trim();
				} catch {
					throw Error('Trusted ' + cmd + ' command failed');
				}
			};
			const git = (args: string[], cwd: string, vars: Vars = {}) =>
				run(
					'git',
					['-c', 'core.hooksPath=/dev/null', '-c', 'http.followRedirects=false', ...args],
					cwd,
					{ GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0', ...vars }
				);
			if (
				(await git(['rev-parse', 'HEAD'], root)) !== runner ||
				(await git(['status', '--porcelain', '--untracked-files=all'], root))
			)
				throw Error('Trusted checkout changed');
			const neon = (args: string[], vars: Vars = {}) =>
				run('neon', args, work, { NEON_API_KEY: neonKey, ...vars });
			if (!/^(?:neon(?:ctl)?\s+)?9\.15\.3$/.test(await neon(['--version'])))
				throw Error('Unexpected Neon CLI');
			const dest = ['--project-id', project, '--branch', branch];
			const pulled = join(work, 'branch.env');
			await neon([
				'env',
				'pull',
				...dest,
				'--services',
				'postgres,realtime,functions',
				'--file',
				pulled
			]);
			const vars = parseEnv(readFileSync(pulled, 'utf8'));
			unlinkSync(pulled);
			if (
				vars.NEON_BRANCH !== env ||
				vars.NEON_BRANCH_ID !== branch ||
				'https://' + branch + '-api' + vars.NEON_FUNCTION_HOST_SUFFIX !== api
			)
				throw Error('Neon branch identity mismatch');
			const database = checkDatabase(
				required(vars, 'DATABASE_URL_UNPOOLED'),
				required(settings, 'MAIA_TARGET_PGHOST')
			);
			if ((new URL(database).hostname === liveDb) !== live) throw Error('Wrong migration target');
			const realtime = required(vars, 'NEON_REALTIME_SECRET');
			// Use only the pinned installation's policy. The wrapper supplies the bundle
			// identity missing from the old CLI --env file and fixes bundling to none.
			mkdirSync(join(work, 'api'));
			copyFileSync(join(root, 'neon.ts'), join(work, 'policy.ts'));
			copyFileSync(join(root, 'api/jobs.ts'), join(work, 'api/jobs.ts'));
			symlinkSync(join(root, 'node_modules'), join(work, 'node_modules'), 'dir');
			mkdirSync(join(work, 'dist/fn'), { recursive: true });
			copyFileSync(join(plan.root, 'dist/fn/index.mjs'), join(work, 'dist/fn/index.mjs'));
			writeFileSync(
				join(work, 'neon.ts'),
				`import policy from './policy';
const api=policy.functions.api;
if(api.bundler!=='none'||api.source!=='./dist/fn')throw Error('Expected prebuilt API');
const env={...api.env};
if(${live}){
 // Only the existing Live function owns the GitHub App credentials.
 const app=Object.keys(env).filter(key=>key.startsWith('MAIA_BOT_'));
 if(app.length!==2)throw Error('Unexpected Live App policy');
 for(const key of app)env[key]={value:undefined,required:false,onUndefined:'skip'};
}
export default {...policy,functions:{api:{...api,env:{...env,MAIA_BUNDLE:{value:process.env.MAIA_BUNDLE,required:true}}}}};`
			);
			// Prepare an ordinary fast-forward Pages commit without checking out remote files.
			const pages = {
				GIT_CONFIG_COUNT: '1',
				GIT_CONFIG_KEY_0: 'http.https://github.com/.extraheader',
				GIT_CONFIG_VALUE_0:
					'Authorization: Basic ' + Buffer.from('x-access-token:' + token).toString('base64')
			};
			const ref = 'refs/heads/gh-pages';
			await git(['init', '--template=', '--quiet'], site);
			await git(
				['fetch', '--no-tags', '--depth=1', '--recurse-submodules=no', url, ref],
				site,
				pages
			);
			const parent = await git(['rev-parse', 'FETCH_HEAD'], site);
			if (!oid.test(parent)) throw Error('Missing Pages base');
			writeFileSync(join(site, 'CNAME'), domain + '\n', { flag: 'wx' });
			await git(['add', '--force', '--', '.'], site);
			const tree = await git(['write-tree'], site);
			if (!oid.test(tree)) throw Error('Invalid site tree');
			const commit = await git(
				[
					'-c',
					'user.name=Maia City',
					'-c',
					'user.email=delivery@maia.city',
					'commit-tree',
					tree,
					'-p',
					parent,
					'-m',
					'Publish ' + env + ' ' + plan.candidate
				],
				site
			);
			if (!oid.test(commit)) throw Error('Invalid Pages commit');
			await confirm();
			await run('bun', ['--no-env-file', 'api/migrate.ts'], root, {
				NEON_BRANCH: env,
				API_URL: api,
				DATABASE_URL: database,
				NEON_REALTIME_SECRET: realtime,
				...(live
					? {
							BETTER_AUTH_SECRET: secrets.BETTER_AUTH_SECRET,
							POSTMARK_SERVER_TOKEN: secrets.POSTMARK_SERVER_TOKEN,
							ZERNIO_API_KEY: secrets.ZERNIO_API_KEY
						}
					: {})
			});
			await confirm();
			await neon(['deploy', ...dest, '--no-env-pull', '-y'], {
				...secrets,
				NEON_REALTIME_SECRET: realtime,
				MAIA_COMMIT: plan.candidate,
				MAIA_BUNDLE: plan.bundle
			});
			const read = (active: AbortSignal) => (url: string) => host.read(url, active);
			await untilReady((active) => verifyApi(plan, env, read(active)), host, signal);
			await confirm();
			if (live) {
				await run('bun', ['--no-env-file', 'scripts/zernio-webhook.ts'], root, {
					ZERNIO_API_KEY: secrets.ZERNIO_API_KEY,
					ZERNIO_WEBHOOK_SECRET: secrets.ZERNIO_WEBHOOK_SECRET
				});
				await confirm();
			}
			await git(['push', '--recurse-submodules=no', url, commit + ':' + ref], site, pages);
			const health = await untilReady(
				(active) => verifyDeployment(plan, env, read(active)),
				host,
				signal
			);
			await confirm();
			return { ...auth, health };
		}
	);
}

async function main() {
	const [action, env, snapshot, archive, ...rest] = process.argv.slice(2);
	if (
		action !== 'apply' ||
		(env !== 'next' && env !== 'live') ||
		!snapshot ||
		!archive ||
		rest.length
	)
		throw Error('Invalid arguments');
	const settings = process.env;
	hostGuard(settings, env);
	const connectionString = checkDatabase(
		required(settings, 'MAIA_COORDINATOR_URL'),
		required(settings, 'MAIA_LIVE_PGHOST')
	);
	const db = new Pool({ connectionString, max: 1, connectionTimeoutMillis: 10000 });
	try {
		const result = await deployArchive(db, env, snapshot, archive, {
			root: resolve(import.meta.dir, '..'),
			settings,
			execute: async ({ cmd, args, cwd, env, signal }) =>
				(
					await promisify(execFile)(cmd, args, {
						cwd,
						env,
						signal,
						timeout: 240000,
						killSignal: 'SIGKILL',
						maxBuffer: 1048576
					})
				).stdout,
			read: (url, signal) =>
				fetch(url, {
					redirect: 'error',
					cache: 'no-store',
					signal: AbortSignal.any([signal, AbortSignal.timeout(5000)])
				}),
			wait: (signal) => sleep(2000, undefined, { signal })
		});
		console.log(JSON.stringify(result));
	} finally {
		await db.end();
	}
}

if (import.meta.main) {
	try {
		await main();
	} catch {
		console.error('Deployment stopped. Check Live authorization and target state before retrying.');
		process.exitCode = 1;
	}
}
