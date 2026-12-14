import { CAPACITY } from './capacity';
import { audienceFor, isLocalOrigin, passkeyOriginsFor, signOriginsFor } from './audience';
import {
	LIVE_API_URL,
	REPOSITORY,
	LIVE_ORIGIN,
	NEXT_API_URL,
	STAGING_ORIGIN,
	ZERNIO_WEBHOOK_URL
} from './urls';

/**
 * One codebase, two modes:
 *  - account system (Neon branch "live", or AUTH_MODE=provider for local tests):
 *    owns accounts + passkeys (Better Auth) and issues short-lived JWTs.
 *  - environment (next, main, preview/*, localhost): no accounts of its own;
 *    trusts JWTs from the account system, roles included, and keeps only its own data.
 */
/** Passkeys are bound to maia.city, so they work on maia.city and next.maia.city. */
export const RP_ID = 'maia.city';
export { LIVE_API_URL, LIVE_ORIGIN, NEXT_API_URL, STAGING_ORIGIN };
/** Local environment API (bun run dev:api) and its MCP. */
export const LOCAL_API_URL = 'http://localhost:8787';

/**
 * I-188: the one reader of the environment (G-217). Secrets are not read here but through
 * api/services (credential), which is the only caller for a secret's name (G-221).
 */
export const readEnv = (name: string): string | undefined => process.env[name];

function required(name: string): string {
	const value = process.env[name];
	if (!value) throw new Error(`Missing required env var ${name}`);
	return value;
}

function apiUrl(): string {
	if (process.env.API_URL) return process.env.API_URL;
	return `https://${required('NEON_BRANCH_ID')}-api${required('NEON_FUNCTION_HOST_SUFFIX')}`;
}

/** Local runs (PGlite) only: a deployed process must name its branch (api/boot.ts, I-382). */
const env = process.env.NEON_BRANCH ?? 'localhost';
const self = apiUrl();
const isAccountSystem = process.env.AUTH_MODE === 'provider' || env === 'live';
// A local fixture can start after a pure consumer first loads config. Hosted
// branches must never acquire local privileges or fake adapters.
export const isPglite = () => env === 'localhost' && process.env.MAIA_DB === 'pglite';
const isLocal = env === 'localhost';

/**
 * I-382: settings that exist for local tests (a local account system, its page and passkey RP, a
 * PGlite database). A deployed process refuses to start with any of them set.
 */
const TEST_SETTINGS = ['APP_ORIGIN', 'RP_ID', 'AUTH_URL', 'AUTH_MODE', 'MAIA_DB'] as const;

/** Why this process may not run as a deployed environment (api/boot.ts); empty when it may. */
export function deployedProblems(): string[] {
	const problems: string[] = [];
	const branch = process.env.NEON_BRANCH;
	if (!branch) problems.push('NEON_BRANCH is not set');
	else if (branch === 'localhost') problems.push('NEON_BRANCH is localhost');
	for (const name of TEST_SETTINGS)
		if (process.env[name] !== undefined) problems.push(`${name} is a local test setting`);
	return problems;
}

export type PolarServer = 'production' | 'sandbox';
const polarServer = (name?: string): PolarServer | null =>
	name === 'production' || name === 'sandbox' ? name : null;

export const config = {
	/** Environment name: the Neon branch (live, next), or localhost for PGlite runs. */
	env,
	apiUrl: self,
	isAccountSystem,
	/**
	 * I-465: roles are granted on live, with a passkey, and every deployed environment takes them from
	 * there. Only a localhost run may set its own: its database is a throwaway on the developer's own
	 * machine, and no passkey of maia.city works on its page.
	 */
	ownRoles: isLocal && !isAccountSystem,
	/** Where accounts live. Everyone verifies JWTs against its JWKS. */
	authUrl: isAccountSystem ? self : (process.env.AUTH_URL ?? LIVE_API_URL),
	/**
	 * Browser origins allowed to call this API.
	 *  - live, sign-in endpoints (/api/auth/*): maia.city, next.maia.city, localhost (hand-off)
	 *  - live, data endpoints: maia.city only, so staging and preview code never touch live data
	 *  - every other environment: next.maia.city (+ localhost for the localhost branch)
	 */
	isAllowedOrigin: (origin: string, path = '/api/auth/') =>
		origin === process.env.APP_ORIGIN ||
		(isAccountSystem
			? origin === LIVE_ORIGIN ||
				(path.startsWith('/api/auth/') && (origin === STAGING_ORIGIN || isLocalOrigin(origin)))
			: origin === STAGING_ORIGIN || (isLocal && isLocalOrigin(origin))),
	/** Pages where sign-in passkey ceremonies run (localhost only in local tests). */
	passkeyOrigins: passkeyOriginsFor(process.env.APP_ORIGIN),
	/** I-304: the one page a release signature may come from: live's own. */
	signOrigins: signOriginsFor(process.env.APP_ORIGIN),
	/** I-304: the audience this environment's browser tokens must carry; no other is accepted. */
	audience: audienceFor(env),
	rpID: process.env.RP_ID ?? RP_ID,
	/** The live app, where agents sign in (/login/) and approve access (/consent/). */
	appOrigin: process.env.APP_ORIGIN ?? LIVE_ORIGIN,
	/** I-146: where this environment's own app is opened (links in mails). */
	siteOrigin:
		env === 'live'
			? LIVE_ORIGIN
			: env === 'next'
				? STAGING_ORIGIN
				: (process.env.APP_ORIGIN ?? STAGING_ORIGIN),
	/** This environment's MCP URL: the audience its agent tokens must carry. */
	mcpUrl: `${self}/mcp`,
	bucket: 'data',
	/** The deployed commit (I-9), set by the deploy: an intent is live once live serves it. */
	get commit(): string | null {
		return process.env.MAIA_COMMIT ?? null;
	},
	/** I-219: the sha256 of the API bundle this function runs, attested by the deploy that built it. */
	get bundle(): string | null {
		return process.env.MAIA_BUNDLE ?? null;
	},
	/** I-461: the second name this version runs under, behind the front door; null as `api` itself. */
	get slot(): string | null {
		return process.env.MAIA_SLOT ?? null;
	},
	/**
	 * I-133, I-150: Polar. next holds the sandbox org's key, live the production org's; without a key
	 * there is no billing. A deployed process with a key names its server and organisation or
	 * refuses to start (polarProblems). Only a local run defaults to the sandbox.
	 */
	polar: {
		organizationId: process.env.POLAR_ORGANIZATION_ID ?? '',
		environment: polarServer(process.env.POLAR_SERVER) ?? (isLocal ? 'sandbox' : null)
	},
	/**
	 * I-146: mail through Postmark (codes, invites, level mails). The server token is read from
	 * Postmark by CI at deploy (live and next) and never committed; without it mail stays in an
	 * in-process outbox (api/mail).
	 */
	mail: {
		from: 'Maia City <hello@maia.city>',
		/**
		 * I-148: whether the stored copy of a mail keeps its one-time code. Live redacts it; next
		 * sends through Postmark's sandbox, which never delivers, so testers read the code there.
		 */
		keepCodes: env !== 'live'
	},
	/** avenMAIA's model behind RedPill's attested gateway (I-29). The key is set on live only. */
	ai: {
		baseUrl: process.env.REDPILL_BASE_URL ?? 'https://tee.redpill.ai/v1',
		model: process.env.AVENMAIA_MODEL ?? 'phala/qwen4-35b-a3b-uncensored',
		/** Asked when the first is at capacity (I-121): also served in RedPill's TEE. */
		fallbackModel: process.env.AVENMAIA_FALLBACK_MODEL ?? 'phala/qwen3.8-27b-uncensored',
		/** Speech to text for the chat's voice input (I-39): the larger Qwen ASR, served in a TEE. */
		asrModel: process.env.AVENMAIA_ASR_MODEL ?? 'qwen/qwen3-asr-1.7b',
		/**
		 * I-182 (rule 59): what a chat model costs, USD per million tokens read and written, from
		 * RedPill's model list (api.redpill.ai/v1/models, 2026-12-09). A model without a price is
		 * recorded with no cost.
		 */
		prices: {
			'phala/qwen4-35b-a3b-uncensored': { input: 0.06, output: 0.36 },
			'phala/qwen3.8-27b-uncensored': { input: 0.3, output: 1.5 }
		} as Record<string, { input: number; output: number }>,
		/**
		 * I-182 (rules 54, 55): each loop's limits. avenMAIA's turn: 8 rounds of tool calls and
		 * 600k tokens (her window is 100k a call, so it binds only on a turn that keeps a full window
		 * for six rounds). An artifact's write-up: one call, its 48k-character original and answer.
		 */
		budgets: {
			maiaTurn: { steps: 8, tokens: 600_000 },
			artifactWrite: { steps: 1, tokens: 30_000 },
			/** I-212: one play of a rule-eval task (api/evals/rule-set.ts). */
			ruleEval: { steps: 6, tokens: 60_000 }
		}
	},
	/**
	 * I-223: live's rule evals (api/ops/rule-evals-actor.ts). A run plays the set (60 plays, each
	 * under ai.budgets.ruleEval) once a week, and on a deploy of a set or model never recorded; it
	 * stops once it has spent tokensPerRun (about 0.2 USD at the model's price).
	 */
	evals: { every_s: 7 * 86_400, tokensPerRun: 1_500_000 },
	/**
	 * The brain's embedding model (I-98): Qwen3 Embedding 8B in RedPill's TEE, on the same key as
	 * avenMAIA (Samuel, 2026-12-08: the best quality RedPill offers), through its own attested
	 * connection to config.ai.baseUrl. Asked for 1024 of its 4096 dimensions. Without a key the brain has no meaning and recall ranks by words alone. PGlite
	 * (dev, tests) never borrows avenMAIA's key: it embeds only with BRAIN_EMBED_KEY.
	 */
	embed: {
		/** Where scripts/brain-record.ts embeds; the API embeds through config.ai.baseUrl. */
		baseUrl:
			process.env.BRAIN_EMBED_URL ?? process.env.REDPILL_BASE_URL ?? 'https://tee.redpill.ai/v1',
		model: process.env.BRAIN_EMBED_MODEL ?? 'qwen/qwen3-embedding-8b',
		dims: Number(process.env.BRAIN_EMBED_DIMS ?? 1024)
	},
	/** I-459: whether this environment may start a cloud worker. Only live ever does. */
	agents: { start: env === 'live' },
	/** The GitHub App the judge posts its check with (I-53). Set on live only. */
	github: {
		acceptSnapshots: env === 'live',
		repository: REPOSITORY,
		/** I-274: Actions jobs that may run at once on the organisation's plan (api/capacity.ts). */
		actionsAtOnce: CAPACITY.github.actionsAtOnce
	},
	/**
	 * I-128: publishing through Zernio. The key and the webhook secret are set on live only; without
	 * the key every environment publishes to a fake that never leaves the process.
	 */
	zernio: {
		/** API v2 (v1 is legacy, supported until 2027-03-07; new features ship only in v2). */
		baseUrl: 'https://api.zernio.com/v2',
		/** Where Zernio sends its webhooks: the live API function, not the static site at maia.city. */
		webhookUrl: ZERNIO_WEBHOOK_URL,
		/** How a planned time without an offset is read (ours always carry one). */
		timezone: 'Europe/Berlin'
	},
	/**
	 * I-169: transcripts of public YouTube videos that are not on our channel, from Supadata's
	 * free plan. The key is set on live only; without it such a video is kept as partial.
	 */
	supadata: {
		baseUrl: 'https://api.supadata.ai/v1'
	},
	/** I-211: under bun test, a broken invariant throws; while serving it is logged and counted. */
	strictInvariants: process.env.NODE_ENV === 'test'
};

export { isLocalOrigin };
