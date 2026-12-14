import { reviewProof } from '../../api/review-proof';
import { mkdtempSync, realpathSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pullBranch } from '../../delivery/neon';
import { deploymentRuntime } from '../../delivery/target';
import type { Host } from '../../delivery/deploy-host';
import { LIVE_API_URL, NEXT_API_URL } from '../../api/urls';

export function rehearsal(
	root: string,
	env: 'next' | 'live',
	runner: string,
	candidate: string,
	bundle: string,
	manifest: Uint8Array,
	pin?: { snapshot: string; artifact: string; verifier: string }
) {
	const live = env === 'live';
	const suffix = '.c-10.eu-central-1.aws.neon.tech';
	const branch = new URL(live ? LIVE_API_URL : NEXT_API_URL).hostname.split('-api.')[0];
	const settings: NodeJS.ProcessEnv = {
		CI: 'true',
		GITHUB_ACTIONS: 'true',
		RUNNER_ENVIRONMENT: 'github-hosted',
		GITHUB_REPOSITORY: 'MaiaCityCoop/maia.city',
		GITHUB_REF: 'refs/heads/main',
		GITHUB_SHA: runner,
		GITHUB_WORKFLOW_REF: 'MaiaCityCoop/maia.city/.github/workflows/delivery.yml@refs/heads/main',
		GITHUB_WORKFLOW_SHA: runner,
		GITHUB_EVENT_NAME: 'workflow_dispatch',
		GITHUB_RUN_ATTEMPT: '1',
		MAIA_OPERATION: env,
		MAIA_SNAPSHOT: pin?.snapshot,
		MAIA_ARTIFACT: pin?.artifact,
		MAIA_VERIFIER: pin?.verifier,
		MAIA_LIVE_PGHOST: 'ep-live' + suffix,
		MAIA_TARGET_PGHOST: 'ep-' + env + suffix,
		...(live
			? { MAIA_PAGES_TOKEN: 'pages-test' }
			: { NEXT_PAGES_DEPLOY_KEY: 'synthetic-next-key' }),
		NEON_API_KEY: 'neon-test',
		MAIA_COORDINATOR_URL: 'never-forward'
	};
	for (const name of [
		'POLAR_API_KEY',
		'POSTMARK_SERVER_TOKEN',
		'BETTER_AUTH_SECRET',
		'ZERNIO_API_KEY',
		'ZERNIO_WEBHOOK_SECRET',
		'MAIA_GITHUB_WEBHOOK_SECRET',
		'SUPADATA_API_KEY'
	])
		settings['MAIA_' + env.toUpperCase() + '_' + name] = env + '-test-' + name;
	const calls: Parameters<Host['execute']>[0][] = [];
	const captured = { api: '', domain: '', policy: '', site: '' };
	const host: Host = {
		review: async (request) =>
			new Response(null, {
				status: 204,
				headers: {
					'x-maia-proof': reviewProof(
						settings.MAIA_LIVE_MAIA_GITHUB_WEBHOOK_SECRET!,
						'approved',
						await request.text()
					)
				}
			}),
		root: realpathSync(root),
		settings,
		// The real pull and its identity checks, answered by the stand-in CLI below.
		pull: async () => {
			const cwd = mkdtempSync(join(tmpdir(), 'maia-pull-'));
			const { signal } = new AbortController();
			try {
				return await pullBranch(cwd, env, settings.MAIA_TARGET_PGHOST!, true, (args) =>
					host.execute({ cmd: 'neon', args, cwd, env: { NEON_API_KEY: 'neon-test' }, signal })
				);
			} finally {
				rmSync(cwd, { recursive: true, force: true });
			}
		},
		execute: async (request) => {
			calls.push(request);
			const { cmd, args, cwd } = request;
			if (cmd === 'git') {
				if (args.includes('rev-parse') && args.includes('HEAD')) return runner;
				if (args.includes('status')) return '';
				if (args.includes('push')) {
					captured.domain = readFileSync(join(cwd, 'CNAME'), 'utf8').trim();
					captured.site = readFileSync(join(cwd, 'build-manifest.txt'), 'utf8');
				}
				return 'a'.repeat(40);
			}
			if (cmd === 'neon') {
				if (args[0] === 'env')
					writeFileSync(
						args.at(-1)!,
						[
							'NEON_BRANCH=' + env,
							'NEON_BRANCH_ID=' + branch,
							'NEON_FUNCTION_HOST_SUFFIX=.compute' + suffix,
							'DATABASE_URL_UNPOOLED=postgresql://test:' +
								crypto.randomUUID() +
								'@ep-' +
								env +
								suffix +
								'/neondb?sslmode=require',
							'NEON_REALTIME_SECRET=mock'
						].join('\n')
					);
				if (args[0] === 'deploy') {
					captured.api = readFileSync(join(cwd, 'dist/fn/index.mjs'), 'utf8');
					captured.policy = readFileSync(join(cwd, 'neon.ts'), 'utf8');
				}
			}
			return '';
		},
		read: async (url) =>
			url.endsWith('/health?ready=1')
				? Response.json({
						ok: true,
						ready: true,
						commit: candidate,
						bundle,
						env,
						accountSystem: live,
						invariants: 0,
						authUrl: LIVE_API_URL
					})
				: new Response(Buffer.from(manifest)),
		wait: async () => {
			await Bun.sleep(5);
			throw Error('rehearsal unhealthy');
		}
	};
	return { host, calls, captured };
}

// Synthetic credentials for both targets ensure one environment can never inherit the other.
export function sampleRuntime(target: 'live' | 'next') {
	const settings = (env: 'live' | 'next') =>
		rehearsal('.', env, '', '', '', new Uint8Array()).host.settings;
	return deploymentRuntime({ ...settings('live'), ...settings('next') }, target);
}
