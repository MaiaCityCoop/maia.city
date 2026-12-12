// I-188: every secret this codebase touches, ours and third parties', declared once. Each has the
// files allowed to use it (its owners) and the hosts it may be sent to. In api and src nothing
// outside api/services names a secret; an owner there asks credential(name) and gets the value at
// call time, so a key set later (a test, a rotated secret) is seen on the next call. I-193: CI
// scripts and mods read theirs from the job's environment, and may name only the secrets they own.
// G-221 holds both.

export type Secret = {
	/** The environment variable that carries it. */
	env: string;
	/** The files allowed to use it: in api, the seam that calls credential(); in scripts, the job. */
	owners: string[];
	/** Where it may be sent; empty for one that never leaves this process (a signing key). */
	hosts: string[];
	description: string;
	/**
	 * I-230: how an api-owned secret reaches the deployed function. Left out, deploy.yml passes it
	 * from GitHub's secrets and neon.ts hands it to the function (G-283 holds both). 'neon': Neon
	 * provides it (env pull). false: never deployed (dev and tests only).
	 */
	deploy?: 'neon' | false;
	/**
	 * I-382: live refuses to start without it (api/boot.ts), because nothing would stand in for it
	 * but a fake that reports success.
	 */
	live?: 'required';
};

export const SECRETS = {
	database: {
		env: 'DATABASE_URL',
		owners: ['api/adapters/index.ts', 'scripts/bundle-smoke.ts'],
		hosts: ['neon.tech'],
		deploy: 'neon',
		description: "This environment's Postgres: the pool the Neon adapters open."
	},
	realtime: {
		env: 'NEON_REALTIME_SECRET',
		owners: ['api/adapters/index.ts', 'scripts/bundle-smoke.ts'],
		hosts: [],
		deploy: 'neon',
		description: 'Seals the live queries a browser may subscribe to (Neon Realtime).'
	},
	auth: {
		env: 'BETTER_AUTH_SECRET',
		owners: ['api/auth.ts', 'api/judge-seal.ts', 'scripts/bundle-smoke.ts'],
		hosts: [],
		description:
			"Better Auth's signing secret: the account system (live) refuses to start without it. The judge derives its verdict seal key from it (I-322)."
	},
	redpill: {
		env: 'REDPILL_API_KEY',
		owners: ['api/ai.ts', 'api/asr.ts', 'api/ops/brain-recall.ts', 'scripts/brain-record.ts'],
		hosts: ['tee.redpill.ai'],
		description: "avenMAIA's model, speech to text and the brain's embeddings, set on live only."
	},
	embed: {
		env: 'BRAIN_EMBED_KEY',
		owners: ['api/ops/brain-recall.ts', 'scripts/brain-record.ts'],
		hosts: ['tee.redpill.ai'],
		description: "The only key PGlite (dev, tests) embeds with; it never borrows RedPill's.",
		deploy: false
	},
	polar: {
		env: 'POLAR_API_KEY',
		owners: ['api/billing/polar.ts', 'scripts/env-secrets.ts'],
		hosts: ['api.polar.sh', 'sandbox-api.polar.sh'],
		description: "Polar's organization key: next the sandbox org's, live the production org's."
	},
	postmark: {
		env: 'POSTMARK_SERVER_TOKEN',
		owners: ['api/mail/index.ts', 'scripts/bundle-smoke.ts'],
		hosts: ['api.postmarkapp.com'],
		live: 'required',
		description: "Postmark's server token; its webhooks authenticate with a pair derived from it."
	},
	githubAppId: {
		env: 'MAIA_BOT_APP_ID',
		owners: ['api/forge.ts'],
		hosts: ['api.github.com'],
		description: "The GitHub App's id; useless without its key, kept beside it."
	},
	githubKey: {
		env: 'MAIA_BOT_PRIVATE_KEY',
		owners: ['api/forge.ts'],
		hosts: ['api.github.com'],
		description: "The GitHub App's private key: the judge posts its check with it (live only)."
	},
	zernio: {
		env: 'ZERNIO_API_KEY',
		owners: ['api/zernio.ts', 'scripts/zernio-webhook.ts', 'scripts/bundle-smoke.ts'],
		hosts: ['api.zernio.com'],
		live: 'required',
		description:
			'Publishing through Zernio (live only); without it a publish is an error (a fake only on PGlite).'
	},
	githubWebhook: {
		env: 'MAIA_GITHUB_WEBHOOK_SECRET',
		owners: ['api/inbound.ts'],
		hosts: [],
		description:
			"Checks the signature of the avenMAIA App's webhook (I-220): live only; without it every delivery is refused."
	},
	cloudWorkerFire: {
		env: 'MAIA_CLOUD_WORKER_FIRE_TOKEN',
		owners: ['api/cloud-worker.ts'],
		hosts: ['api.anthropic.com'],
		description:
			"Fires the cloud worker's scheduled task (its API trigger token, I-250): live only; without it this environment starts no cloud worker."
	},
	cloudWorkerFire2: {
		env: 'MAIA_CLOUD_WORKER_FIRE_TOKEN_2',
		owners: ['api/cloud-worker.ts'],
		hosts: ['api.anthropic.com'],
		description:
			"Fires the cloud worker's second scheduled task (I-287): live only; without it that task is skipped."
	},
	cloudWorkerFire3: {
		env: 'MAIA_CLOUD_WORKER_FIRE_TOKEN_3',
		owners: ['api/cloud-worker.ts'],
		hosts: ['api.anthropic.com'],
		description:
			"Fires the cloud worker's third scheduled task (I-287): live only; without it that task is skipped."
	},
	zernioWebhook: {
		env: 'ZERNIO_WEBHOOK_SECRET',
		owners: ['api/inbound.ts', 'scripts/zernio-webhook.ts'],
		hosts: ['api.zernio.com'],
		description:
			"Checks Zernio's webhook signature; CI hands it to Zernio once, when it registers the webhook."
	},
	supadata: {
		env: 'SUPADATA_API_KEY',
		owners: ['api/extract/supadata.ts'],
		hosts: ['api.supadata.ai'],
		description: "Transcripts of other channels' YouTube videos (live only)."
	},
	postmarkMail: {
		env: 'POSTMARK_MAIL_KEY',
		owners: ['scripts/postmark-sync.ts', 'scripts/postmark-state.ts', 'scripts/env-secrets.ts'],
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
	},
	githubToken: {
		env: 'GH_TOKEN',
		owners: ['scripts/landed-pr.ts', 'scripts/neon-switch.ts'],
		hosts: ['api.github.com'],
		description: "CI only: the job's read token; the gh CLI reads it itself."
	},
	actionsOidc: {
		env: 'ACTIONS_ID_TOKEN_REQUEST_TOKEN',
		owners: ['scripts/live-call.ts'],
		hosts: ['actions.githubusercontent.com'],
		description: "CI only: GitHub's runtime token for asking an OIDC token that live's /ci trusts."
	}
} as const satisfies Record<string, Secret>;

export type SecretName = keyof typeof SECRETS;

/**
 * I-191: every third party this API calls, declared once. The transport (api/services/transport.ts)
 * refuses any other host, times every call out, retries only what is safe to repeat (GET, HEAD, or
 * a request with an Idempotency-Key) and records each call's duration and outcome. No host passes
 * by its name alone: a test injects a network (useNetwork) instead (I-398).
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
	github: {
		hosts: ['api.github.com'],
		timeoutMs: 15_000,
		attempts: 3,
		description: 'The forge: PR facts, checks and dispatches, with the GitHub App token.'
	},
	claudeTasks: {
		hosts: ['api.anthropic.com'],
		timeoutMs: 15_000,
		// A fire has no idempotency key: a retry would start a second session (I-250).
		attempts: 1,
		description:
			"The cloud worker's scheduled task: its run API, fired by live with a text naming the intent."
	},
	environments: {
		hosts: ['aws.neon.tech'],
		timeoutMs: 10_000,
		attempts: 2,
		description: "Our own environments' /health: the commit each serves (I-252, the healing pass)."
	},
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
			"Billing: Polar's client (api/billing/polar.ts) sends every request through egress (I-398)."
	},
	postmark: {
		hosts: ['api.postmarkapp.com'],
		timeoutMs: 15_000,
		// A mail has no idempotency key here; the mail actor retries a failed send itself.
		attempts: 1,
		description: "Mail: one POST to Postmark's /email per mail (api/mail/index.ts, I-398)."
	},
	polarFiles: {
		// The link comes from Polar's authenticated answer; its host is not documented (I-191 keeps
		// pinning it open until a production download shows it).
		hosts: 'public',
		timeoutMs: 30_000,
		attempts: 3,
		description: 'Invoice PDFs Polar hands us a link to.'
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
