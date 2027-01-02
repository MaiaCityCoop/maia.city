// Every secret this codebase touches, ours and third parties', declared once. Each has the
// files allowed to use it (its owners) and the hosts it may be sent to. In api and src nothing
// outside api/services names a secret; an owner there asks credential(name) and gets the value at
// call time, so a key set later (a test, a rotated secret) is seen on the next call. CI
// scripts and mods read theirs from the job's environment, and may name only the secrets they own.
// A gate holds both.
import { NEXT_FILES_HOST } from '../urls';

export type Secret = {
	/** The environment variable that carries it. */
	env: string;
	/** The files allowed to use it: in api, the seam that calls credential(); in scripts, the job. */
	owners: string[];
	/** Where it may be sent; empty for one that never leaves this process (a signing key). */
	hosts: string[];
	description: string;
	/**
	 * How an api-owned secret reaches the deployed function. The trusted host supplies it
	 * through the reviewed Neon configuration. 'neon' means Neon
	 * provides it (env pull). false: never deployed (dev and tests only).
	 */
	deploy?: 'neon' | false;
	/**
	 * Live refuses to start without it (api/boot.ts), because nothing would stand in for it
	 * but a fake that reports success.
	 */
	live?: 'required';
};

export const SECRETS = {
	database: {
		env: 'DATABASE_URL',
		owners: ['api/adapters/index.ts', 'scripts/bundle-smoke.ts', 'scripts/deploy.ts'],
		hosts: ['neon.tech'],
		deploy: 'neon',
		description: "This environment's Postgres: the pool the Neon adapters open."
	},
	realtime: {
		env: 'NEON_REALTIME_SECRET',
		owners: ['api/adapters/index.ts', 'scripts/bundle-smoke.ts', 'scripts/deploy.ts'],
		hosts: [],
		deploy: 'neon',
		description: 'Seals the live queries a browser may subscribe to (Neon Realtime).'
	},
	auth: {
		env: 'BETTER_AUTH_SECRET',
		owners: ['api/auth.ts', 'scripts/bundle-smoke.ts', 'scripts/deploy.ts'],
		hosts: [],
		description:
			"Better Auth's signing secret: the account system (live) refuses to start without it."
	},
	redpill: {
		env: 'REDPILL_API_KEY',
		owners: ['api/ai.ts', 'scripts/deploy.ts'],
		hosts: ['tee.redpill.ai'],
		description: "avenMAIA's model: live's own key on live, next's on next once it is set."
	},
	polar: {
		env: 'POLAR_API_KEY',
		owners: ['api/billing/polar.ts', 'scripts/env-secrets.ts', 'scripts/deploy.ts'],
		hosts: ['api.polar.sh', 'sandbox-api.polar.sh'],
		description: "Polar's organization key: next the sandbox org's, live the production org's."
	},
	postmark: {
		env: 'POSTMARK_SERVER_TOKEN',
		owners: ['api/mail/index.ts', 'scripts/bundle-smoke.ts', 'scripts/deploy.ts'],
		hosts: ['api.postmarkapp.com'],
		live: 'required',
		description: "Postmark's server token; its webhooks authenticate with a pair derived from it."
	},
	zernio: {
		env: 'ZERNIO_API_KEY',
		owners: [
			'api/zernio.ts',
			'scripts/zernio-webhook.ts',
			'scripts/bundle-smoke.ts',
			'scripts/deploy.ts'
		],
		hosts: ['api.zernio.com'],
		live: 'required',
		description:
			'Publishing through Zernio (live only); without it a publish is an error (a fake only on PGlite).'
	},
	zernioWebhook: {
		env: 'ZERNIO_WEBHOOK_SECRET',
		owners: ['api/inbound.ts', 'scripts/zernio-webhook.ts', 'scripts/deploy.ts'],
		hosts: ['api.zernio.com'],
		description:
			"Checks Zernio's webhook signature; CI hands it to Zernio once, when it registers the webhook."
	},
	supadata: {
		env: 'SUPADATA_API_KEY',
		owners: ['api/extract/supadata.ts', 'scripts/deploy.ts'],
		hosts: ['api.supadata.ai'],
		description: "Transcripts of other channels' YouTube videos (live only)."
	},
	fal: {
		env: 'FAL_KEY',
		owners: ['api/fal.ts', 'scripts/deploy.ts'],
		hosts: ['api.fal.ai', 'queue.fal.run'],
		description: 'Voice, music, effects, pictures and video made by fal.ai (next only).'
	},
	postmarkMail: {
		env: 'POSTMARK_MAIL_KEY',
		owners: [
			'scripts/postmark-sync.ts',
			'scripts/postmark-state.ts',
			'scripts/env-secrets.ts',
			'scripts/deploy.ts'
		],
		hosts: ['api.postmarkapp.com'],
		description:
			"CI only: the token of this environment's Postmark server (a GitHub environment secret)."
	},
	postmarkAccount: {
		env: 'POSTMARK_API_KEY',
		owners: ['scripts/postmark-sync.ts'],
		hosts: ['api.postmarkapp.com'],
		description: "CI only: Postmark's account token, for live's sending domain."
	},
	hetzner: {
		env: 'HETZNER_API_KEY',
		owners: ['scripts/postmark-sync.ts', 'scripts/hetzner-dns.sh'],
		hosts: ['api.hetzner.cloud', 'dns.hetzner.com'],
		description: "CI only: maia.city's DNS at Hetzner (DKIM, Return-Path, DMARC)."
	}
} as const satisfies Record<string, Secret>;

export type SecretName = keyof typeof SECRETS;

/**
 * Every third party this API calls, declared once. The transport (api/services/transport.ts)
 * refuses any other host, times every call out, retries only what is safe to repeat (GET, HEAD, or
 * a request with an Idempotency-Key) and records each call's duration and outcome. No host passes
 * by its name alone: a test injects a network (useNetwork) instead.
 */
export type Service = {
	/** Hosts it may reach (a host or any subdomain of it); 'public' for any public address. */
	hosts: readonly string[] | 'public';
	/** Each attempt is aborted after this long. */
	timeoutMs: number;
	/** Tries in all for a request that is safe to repeat; 1 = never retried. */
	attempts: number;
	description: string;
};

export const SERVICES = {
	zernio: {
		hosts: ['api.zernio.com'],
		timeoutMs: 30_000,
		attempts: 3,
		description: 'Publishing: every write carries an Idempotency-Key, so a retry never posts twice.'
	},
	supadata: {
		hosts: ['api.supadata.ai'],
		timeoutMs: 30_000,
		attempts: 2,
		description: "Transcripts of other channels' YouTube videos."
	},
	redpill: {
		hosts: ['redpill.ai'],
		timeoutMs: 60_000,
		attempts: 1,
		description:
			'Plain embeddings for scripts; the API itself reaches RedPill only through the attested connection (api/ai.ts).'
	},
	polar: {
		hosts: ['api.polar.sh', 'sandbox-api.polar.sh'],
		timeoutMs: 30_000,
		attempts: 3,
		description:
			"Billing: Polar's client (api/billing/polar.ts) sends every request through egress."
	},
	postmark: {
		hosts: ['api.postmarkapp.com'],
		timeoutMs: 15_000,
		// A mail has no idempotency key here; the mail actor retries a failed send itself.
		attempts: 1,
		description: "Mail: one POST to Postmark's /email per mail (api/mail/index.ts)."
	},
	polarFiles: {
		// The link comes from Polar's authenticated answer; its host is not documented (we keep
		// pinning it open until a production download shows it).
		hosts: 'public',
		timeoutMs: 30_000,
		attempts: 3,
		description: 'Invoice PDFs Polar hands us a link to.'
	},
	sabi: {
		hosts: ['github.com', 'raw.githubusercontent.com'],
		timeoutMs: 120_000,
		attempts: 3,
		description:
			"The engine's compiler, one pinned release: fetched once per environment, checked against its published SHA-256 and kept in our own storage."
	},
	fal: {
		hosts: ['fal.media', 'api.fal.ai', 'queue.fal.run'],
		timeoutMs: 60_000,
		attempts: 3,
		description:
			'Its models (api/fal.ts), and what they made, fetched once by its public link and kept in our own storage.'
	},
	next: {
		hosts: [NEXT_FILES_HOST],
		timeoutMs: 30_000,
		attempts: 3,
		description:
			"Next's own file storage: a finished film goes to live from there, by signed links."
	},
	web: {
		hosts: 'public',
		timeoutMs: 15_000,
		attempts: 1,
		description:
			'Any public link an artifact is read from (api/extract/net.ts guards each address).'
	}
} as const satisfies Record<string, Service>;

export type ServiceName = keyof typeof SERVICES;
