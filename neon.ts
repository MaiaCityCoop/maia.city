import { defineConfig } from '@neon/config/v1';
import { JOBS } from './api/jobs';

/**
 * One trigger per scheduled row of the JOBS table (api/jobs.ts), named by its path's last part: the
 * actor engine's pass every minute (the outbox drains there; billing's reconcile is an actor tick; so
 * are the thumbnails). On next hourly, so its database can sleep. scripts/deploy.ts names the
 * environment, because Neon's `branch` below cannot change a trigger.
 */
export const triggersFor = (env?: string) =>
	Object.fromEntries(
		Object.entries(JOBS).flatMap(([path, job]) => {
			const cron = env === 'next' ? (job.cronNext ?? job.cron) : job.cron;
			const trigger = { type: 'schedule' as const, function: 'api' as const, functionPath: path };
			return cron ? [[path.slice('/jobs/'.length), { ...trigger, cron }]] : [];
		})
	);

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
			// Our own bundle (bun run build:fn): unminified, without a source map, and the exact
			// file CI's smoke test loads. Run build:fn before neon deploy.
			source: './dist/fn',
			bundler: 'none',
			env: {
				// Only the account system (live, the default branch) needs it.
				BETTER_AUTH_SECRET: { value: process.env.BETTER_AUTH_SECRET, required: 'default-branch' },
				NEON_REALTIME_SECRET: { value: process.env.NEON_REALTIME_SECRET, required: true },
				// avenMAIA's attested model. Live's key stays the one stored on its function: a deploy of
				// live never passes it, so it is kept as it is. Next gets the repository's.
				REDPILL_API_KEY: {
					value: process.env.REDPILL_API_KEY,
					required: false,
					onUndefined: 'skip'
				},
				// Zernio, live only; unset, the API publishes to a fake.
				ZERNIO_API_KEY: { value: process.env.ZERNIO_API_KEY, required: 'default-branch' },
				// Polar's sandbox, next only.
				POLAR_API_KEY: { value: process.env.POLAR_API_KEY, required: false },
				POLAR_ORGANIZATION_ID: { value: process.env.POLAR_ORGANIZATION_ID, required: false },
				POLAR_SERVER: { value: process.env.POLAR_SERVER, required: false },
				ZERNIO_WEBHOOK_SECRET: { value: process.env.ZERNIO_WEBHOOK_SECRET, required: false },
				// Supadata transcripts for videos not on our channel; unset, they are kept partial.
				SUPADATA_API_KEY: { value: process.env.SUPADATA_API_KEY, required: false },
				// fal.ai, next only; unset, the fal ops say that they have no key.
				FAL_KEY: { value: process.env.FAL_KEY, required: false },
				// The environment's Postmark server token (next sandbox, live production).
				POSTMARK_SERVER_TOKEN: { value: process.env.POSTMARK_SERVER_TOKEN, required: false },
				// The commit and API bundle SHA-256 reported by /health.
				MAIA_COMMIT: { value: process.env.MAIA_COMMIT, required: true },
				MAIA_BUNDLE: { value: process.env.MAIA_BUNDLE, required: true }
			}
		}
	},
	buckets: {
		data: { access: 'private' }
	},
	triggers: triggersFor(process.env.MAIA_ENV),
	branch: (branch) => {
		if (branch.isDefault) return {};
		if (!branch.exists) return { ttl: '7d' };
		return {};
	}
});
