// Run only from the trusted delivery workflow. Never load a CLI, package script,
// deployment policy or migration program from the supplied archive.
import { LIVE_API_URL } from '../api/urls';
import { reviewTarget, reviewProof, authenticReview } from '../api/review-proof';
import { execFile } from 'node:child_process';
import { copyFileSync, mkdirSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Pool } from 'pg';
import { target, deploymentSettings, type pagesAccess, type Vars, type Target } from './target';
import type { Branch } from './neon';
import { stopwatch } from './pace';
import { deployBehindDoor, frontOf, type Front } from './front-door';
import { untilReady } from './wait';

import { withDeploymentPreflight } from './authorization';
import { trustedMigrations, verifyApi, verifyDeployment } from './deploy';

export { untilReady };

type Command = {
	cmd: 'git' | 'neon' | 'bun';
	args: string[];
	cwd: string;
	env: Vars;
	signal: AbortSignal;
};
export type Host = {
	review: (request: Request) => Promise<Response>;
	root: string;
	settings: NodeJS.ProcessEnv;
	/** The target's checked connection, read with the pinned CLI before this delivery began. */
	pull: () => Promise<Branch>;
	execute: (request: Command) => Promise<string>;
	read: (url: string, signal: AbortSignal) => Promise<Response>;
	wait: (signal: AbortSignal) => Promise<void>;
	/** Set where deliveries go through the front door (I-461). */
	front?: Front;
};
const oid = /^[a-f0-9]{40}$/;
const path = '/usr/local/bin:/usr/bin:/bin';
// Work that may overlap. Every part ends before the result is judged, so none outlives the
// workspace it uses, and one failure fails the whole.
async function together(...work: Promise<unknown>[]) {
	for (const part of await Promise.allSettled(work))
		if (part.status === 'rejected') throw part.reason;
}

/**
 * The policy one installation uses: the reviewed neon.ts with one function. A version under a
 * second name gets no schedule, and the name it must be asked by.
 */
export function policySource(live: boolean, slot?: string) {
	const installed = slot
		? `const version={...api,name:'Maia City API ${slot}',env:{...env,MAIA_SLOT:{value:'${slot}',required:true}}};
export default {...policy,functions:{${slot}:version},triggers:{}};`
		: 'export default {...policy,functions:{api:{...api,env}}};';
	return `import policy from './policy';
const api=policy.functions.api;
if(api.bundler!=='none'||api.source!=='./dist/fn')throw Error('Expected prebuilt API');
const env={...api.env};
if(${live}){
 // Only the existing Live function owns the GitHub App and Redpill credentials.
 const app=Object.keys(env).filter(key=>key.startsWith('MAIA_BOT_'));
 if(app.length!==2||!('REDPILL_API_KEY' in env))throw Error('Unexpected Live secret policy');
 for(const key of [...app,'REDPILL_API_KEY'])env[key]={value:undefined,required:false,onUndefined:'skip'};
}
${installed}`;
}

type Deployment = ReturnType<typeof import('./deploy').prepareDeployment>;
type Package = Pick<Deployment, 'root' | 'candidate'>;
async function prepareHost(
	host: Host,
	env: Target,
	plan: Package,
	work: string,
	runner: string,
	signal: AbortSignal,
	neonKey: string,
	liveDb: string
) {
	const { root } = host;
	const { live } = target(env);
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
	const { dest, database, realtime } = await host.pull();
	if ((new URL(database).hostname === liveDb) !== live) throw Error('Wrong migration target');
	if (!realtime?.trim()) throw Error('Missing Realtime secret');
	// Use the pinned installation's policy. The wrapper checks the prebuilt source
	// and preserves credentials held only by the existing Live function.
	mkdirSync(join(work, 'api'));
	copyFileSync(join(root, 'neon.ts'), join(work, 'policy.ts'));
	copyFileSync(join(root, 'api/jobs.ts'), join(work, 'api/jobs.ts'));
	symlinkSync(join(root, 'node_modules'), join(work, 'node_modules'), 'dir');
	mkdirSync(join(work, 'dist/fn'), { recursive: true });
	copyFileSync(join(plan.root, 'dist/fn/index.mjs'), join(work, 'dist/fn/index.mjs'));
	writeFileSync(join(work, 'neon.ts'), policySource(live));

	return { git, run, neon, dest, database, realtime };
}

async function preparePages(
	env: Target,
	plan: Package,
	site: string,
	pages: ReturnType<typeof pagesAccess>,
	git: Awaited<ReturnType<typeof prepareHost>>['git']
) {
	const { domain } = target(env);
	// Prepare an ordinary fast-forward Pages commit without checking out remote files.
	const ref = 'refs/heads/gh-pages';
	await git(['init', '--template=', '--quiet'], site);
	await pages(plan.root, (url, auth) =>
		git(['fetch', '--no-tags', '--depth=1', '--recurse-submodules=no', url, ref], site, auth)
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

	return { commit, ref };
}

export async function confirmReview(
	host: Pick<Host, 'review'>,
	auth: unknown,
	secret: string,
	signal: AbortSignal,
	reserve = false
) {
	const raw = JSON.stringify({
		...reviewTarget.parse(auth),
		reserve,
		nonce: crypto.randomUUID(),
		at: Date.now()
	});
	const request = new Request(LIVE_API_URL + '/ci/snapshot.review', {
		method: 'POST',
		redirect: 'error',
		cache: 'no-store',
		signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
		headers: {
			'content-type': 'application/json',
			'x-maia-proof': reviewProof(secret, 'request', raw)
		},
		body: raw
	});
	const response = await host.review(request);
	request.signal.throwIfAborted();
	if (
		response.status !== 204 ||
		!authenticReview(secret, 'approved', raw, response.headers.get('x-maia-proof'))
	)
		throw Error('Live review unavailable or withdrawn');
}

function assertInstallation(
	{ root, settings }: Host,
	snapshot: string,
	runner: string,
	auth: { snapshot: string; artifact: string; verifier: string; runner: string }
) {
	if (
		auth.snapshot !== snapshot ||
		auth.snapshot !== settings.MAIA_SNAPSHOT ||
		auth.artifact !== settings.MAIA_ARTIFACT ||
		auth.verifier !== settings.MAIA_VERIFIER
	)
		throw Error('Deployment inputs differ from Live authorization');
	if (auth.runner !== runner || realpathSync(root) !== root) throw Error('Untrusted installation');
}

// The three writes to the outside, each with its own time in the log. deployArchive decides which
// waits for which.
function remoteWrites(
	at: {
		host: Host;
		env: Target;
		plan: Deployment;
		signal: AbortSignal;
		secrets: Vars;
		root: string;
		work: string;
		confirm: () => Promise<void>;
	},
	{ run, neon, dest, database, realtime }: Awaited<ReturnType<typeof prepareHost>>,
	push: () => Promise<unknown>
) {
	const { host, env, plan, signal, secrets, root } = at;
	const read = (active: AbortSignal) => (url: string) => host.read(url, active);
	const deployApi = async () => {
		const spent = stopwatch();
		const deploy = (vars: Vars = {}) =>
			neon(['deploy', ...dest, '--no-env-pull', '-y'], {
				...secrets,
				NEON_REALTIME_SECRET: realtime,
				MAIA_COMMIT: plan.candidate,
				MAIA_BUNDLE: plan.bundle,
				// The CLI asks whether the build is done every two seconds unless told otherwise.
				NEON_FUNCTIONS_POLL_INTERVAL_MS: '500',
				...vars
			});
		if (host.front) {
			const policy = (slot?: string) => policySource(env === 'live', slot);
			const todo = { ...at, release: plan, database, realtime, policy, deploy, spent };
			await deployBehindDoor(todo, host.front);
		} else await deploy();
		spent('API deployment');
		await untilReady((active) => verifyApi(plan, env, read(active)), host, signal);
		spent("Neon's switch to the new version");
	};
	const checkZernio = async () => {
		const spent = stopwatch();
		await run('bun', ['--no-env-file', 'scripts/zernio-webhook.ts'], root, {
			ZERNIO_API_KEY: secrets.ZERNIO_API_KEY,
			ZERNIO_WEBHOOK_SECRET: secrets.ZERNIO_WEBHOOK_SECRET
		});
		spent('Zernio check');
	};
	const publishSite = async () => {
		const spent = stopwatch();
		await push();
		spent('site push');
	};
	return { read, deployApi, checkZernio, publishSite };
}

export async function deployArchive(
	db: Pool,
	env: Target,
	snapshot: string,
	archive: string,
	host: Host
) {
	const { root, settings } = host;
	const { runner, live, api, secrets, neonKey, pages, liveDb } = deploymentSettings(settings, env);
	const took = stopwatch();
	return withDeploymentPreflight(
		db,
		env,
		snapshot,
		archive,
		root,
		async (plan, auth, signal, reselect) => {
			took('authorization and archive');
			assertInstallation(host, snapshot, runner, auth);
			const confirm = async (reserve = false) => {
				if (live)
					await confirmReview(host, auth, secrets.MAIA_GITHUB_WEBHOOK_SECRET, signal, reserve);
				await reselect();
			};
			if (live) await confirm();
			trustedMigrations(plan.root, root);
			const site = join(plan.root, 'build');
			const work = join(plan.root, 'host');
			mkdirSync(work, { mode: 0o700 });

			const tools = await prepareHost(host, env, plan, work, runner, signal, neonKey, liveDb);
			took('workspace');
			const { commit, ref } = await preparePages(env, plan, site, pages, tools.git);
			took('site commit');
			// Nothing below runs without this: on live it asks for the signature again.
			await confirm(true);
			await tools.run('bun', ['--no-env-file', 'api/migrate.ts'], root, {
				NEON_BRANCH: env,
				API_URL: api,
				DATABASE_URL: tools.database,
				NEON_REALTIME_SECRET: tools.realtime,
				...(live
					? {
							BETTER_AUTH_SECRET: secrets.BETTER_AUTH_SECRET,
							POSTMARK_SERVER_TOKEN: secrets.POSTMARK_SERVER_TOKEN,
							ZERNIO_API_KEY: secrets.ZERNIO_API_KEY
						}
					: {})
			});
			await confirm();
			took('migrations');
			const { read, deployApi, checkZernio, publishSite } = remoteWrites(
				{ host, env, plan, signal, secrets, root, work, confirm: () => confirm() },
				tools,
				() =>
					pages(plan.root, (url, auth) =>
						tools.git(['push', '--recurse-submodules=no', url, commit + ':' + ref], site, auth)
					)
			);
			if (live) {
				// People use this site: it is published only once the API it needs answers and the
				// signature still stands. Zernio's check needs that API too, but not the site.
				await deployApi();
				await confirm();
				await together(publishSite(), checkZernio());
			} else {
				// The staged site talks to Live's API, so it has nothing to wait for here.
				await together(deployApi(), publishSite());
			}
			took('API and site');
			const health = await untilReady(
				(active) => verifyDeployment(plan, env, read(active)),
				host,
				signal
			);
			took('both served');
			await confirm();
			return { ...auth, health };
		}
	);
}

export async function applyDeployment(
	db: Pool,
	env: Target,
	snapshot: string,
	archive: string,
	settings: NodeJS.ProcessEnv,
	branch: Branch
) {
	return deployArchive(db, env, snapshot, archive, {
		review: (request) => fetch(request),
		root: resolve(import.meta.dir, '..'),
		settings,
		pull: async () => branch,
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
		wait: (signal) => sleep(2000, undefined, { signal }),
		front: frontOf(env)
	});
}
