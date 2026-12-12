import { defineConfig } from '@neon/config/v1';
import { JOBS } from './api/jobs';

/**
 * Neon services for Maia City. Two cloud environments, one Neon branch each:
 *   live  → the account system + production data   (git: live, https://maia.city)
 *   next  → staging, stable data                      (git: next, https://next.maia.city)
 * Everything else (local dev, sessions, CI) runs on PGlite.
 *
 * Accounts (Better Auth + passkeys) exist only on live; next trusts live's JWTs
 * and keeps only its own roles and data.
 */
export default defineConfig({
	preview: {
		realtime: true
	},
	functions: {
		api: {
			name: 'Maia City API',
			// Our own bundle (bun run build:fn): unminified, without a source map (I-153), and the exact
			// file CI's smoke test loads. Run build:fn before neon deploy.
			source: './dist/fn',
			bundler: 'none',
			env: {
				// Only the account system (live, the default branch) needs it.
				BETTER_AUTH_SECRET: { value: process.env.BETTER_AUTH_SECRET, required: 'default-branch' },
				NEON_REALTIME_SECRET: { value: process.env.NEON_REALTIME_SECRET, required: true },
				// avenMAIA's attested model (I-29): live only.
				REDPILL_API_KEY: { value: process.env.REDPILL_API_KEY, required: 'default-branch' },
				// I-53: the judge posts 'maia judge' through the GitHub App; live only. The PEM goes on
				// as one line with escaped newlines, so it survives a .env file; api/forge.ts restores it.
				MAIA_BOT_APP_ID: { value: process.env.MAIA_BOT_APP_ID, required: 'default-branch' },
				MAIA_BOT_PRIVATE_KEY: {
					value: process.env.MAIA_BOT_PRIVATE_KEY?.replace(/\r?\n/g, '\\n'),
					required: 'default-branch'
				},
				// I-128: Zernio, live only; unset, the API publishes to a fake.
				ZERNIO_API_KEY: { value: process.env.ZERNIO_API_KEY, required: 'default-branch' },
				// I-133: Polar's sandbox, next only.
				POLAR_API_KEY: { value: process.env.POLAR_API_KEY, required: false },
				POLAR_ORGANIZATION_ID: { value: process.env.POLAR_ORGANIZATION_ID, required: false },
				POLAR_SERVER: { value: process.env.POLAR_SERVER, required: false },
				ZERNIO_WEBHOOK_SECRET: { value: process.env.ZERNIO_WEBHOOK_SECRET, required: false },
				// I-220: GitHub's webhook signs with it; live only (I-230: it never reached the function).
				MAIA_GITHUB_WEBHOOK_SECRET: {
					value: process.env.MAIA_GITHUB_WEBHOOK_SECRET,
					required: 'default-branch'
				},
				// I-250: fires the cloud worker's task; unset, this environment starts no cloud worker.
				MAIA_CLOUD_WORKER_FIRE_TOKEN: {
					value: process.env.MAIA_CLOUD_WORKER_FIRE_TOKEN,
					required: false
				},
				// I-287: the second and third worker tasks; unset, that task is skipped.
				MAIA_CLOUD_WORKER_FIRE_TOKEN_2: {
					value: process.env.MAIA_CLOUD_WORKER_FIRE_TOKEN_2,
					required: false
				},
				MAIA_CLOUD_WORKER_FIRE_TOKEN_3: {
					value: process.env.MAIA_CLOUD_WORKER_FIRE_TOKEN_3,
					required: false
				},
				// I-169: Supadata transcripts for videos not on our channel; unset, they are kept partial.
				SUPADATA_API_KEY: { value: process.env.SUPADATA_API_KEY, required: false },
				// I-147: the environment's Postmark server token (next sandbox, live production).
				POSTMARK_SERVER_TOKEN: { value: process.env.POSTMARK_SERVER_TOKEN, required: false },
				// The deployed commit, reported by /health (I-9).
				MAIA_BUNDLE: { value: process.env.MAIA_BUNDLE, required: true },
				MAIA_COMMIT: { value: process.env.MAIA_COMMIT, required: true }
			}
		}
	},
	buckets: {
		data: { access: 'private' }
	},
	// I-335: one trigger per scheduled row of the JOBS table (api/jobs.ts), named by its path's last
	// part: the actor engine's pass every minute (I-261: the outbox drains there; I-267: the brain's
	// upkeep and billing's reconcile are actor ticks; I-320: so are the thumbnails and the nightly CI
	// and gate runs; I-266: so is the pipeline's healing pass) and the pipeline watch (I-271).
	triggers: Object.fromEntries(
		Object.entries(JOBS).flatMap(([path, job]) =>
			job.cron
				? [
						[
							path.slice('/jobs/'.length),
							{ type: 'schedule' as const, function: 'api', cron: job.cron, functionPath: path }
						]
					]
				: []
		)
	),
	branch: (branch) => {
		if (branch.isDefault) return {};
		if (!branch.exists) return { ttl: '7d' };
		return {};
	}
});
