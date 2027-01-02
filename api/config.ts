import { audienceFor, isLocalOrigin, passkeyOriginsFor, signOriginsFor } from './audience';
import {
	LIVE_API_URL,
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
 * The one reader of the environment. Secrets are not read here but through
 * api/services (credential), which is the only caller for a secret's name.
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

/** Local runs (PGlite) only: a deployed process must name its branch (api/boot.ts). */
const env = process.env.NEON_BRANCH ?? 'localhost';
const self = apiUrl();
const isAccountSystem = process.env.AUTH_MODE === 'provider' || env === 'live';
// A local fixture can start after a pure consumer first loads config. Hosted
// branches must never acquire local privileges or fake adapters.
export const isPglite = () => env === 'localhost' && process.env.MAIA_DB === 'pglite';
const isLocal = env === 'localhost';

/**
 * Settings that exist for local tests (a local account system, its page and passkey RP, a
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
	/** Whether avenMAIA may show screens in the chat (api/ops/faces.ts): not on live yet. */
	chatScreens: env !== 'live',
	/**
	 * Roles are granted on live, with a passkey, and every deployed environment takes them from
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
	/** The one page a release signature may come from: live's own. */
	signOrigins: signOriginsFor(process.env.APP_ORIGIN),
	/** The audience this environment's browser tokens must carry; no other is accepted. */
	audience: audienceFor(env),
	rpID: process.env.RP_ID ?? RP_ID,
	/** The live app, where agents sign in (/login/) and approve access (/consent/). */
	appOrigin: process.env.APP_ORIGIN ?? LIVE_ORIGIN,
	/** Where this environment's own app is opened (links in mails). */
	siteOrigin:
		env === 'live'
			? LIVE_ORIGIN
			: env === 'next'
				? STAGING_ORIGIN
				: (process.env.APP_ORIGIN ?? STAGING_ORIGIN),
	/** This environment's MCP URL: the audience its agent tokens must carry. */
	mcpUrl: `${self}/mcp`,
	bucket: 'data',
	/** The deployed commit, set by the deploy: an intent is live once live serves it. */
	get commit(): string | null {
		return process.env.MAIA_COMMIT ?? null;
	},
	/** The sha256 of the API bundle this function runs, attested by the deploy that built it. */
	get bundle(): string | null {
		return process.env.MAIA_BUNDLE ?? null;
	},
	/**
	 * Polar. next holds the sandbox org's key, live the production org's; without a key
	 * there is no billing. A deployed process with a key names its server and organisation or
	 * refuses to start (polarProblems). Only a local run defaults to the sandbox.
	 */
	polar: {
		organizationId: process.env.POLAR_ORGANIZATION_ID ?? '',
		environment: polarServer(process.env.POLAR_SERVER) ?? (isLocal ? 'sandbox' : null)
	},
	/**
	 * Mail through Postmark (codes, invites, level mails). The server token is read from
	 * Postmark by CI at deploy (live and next) and never committed; without it mail stays in an
	 * in-process outbox (api/mail).
	 */
	mail: {
		from: 'Maia City <hello@maia.city>',
		/**
		 * Whether the stored copy of a mail keeps its one-time code. Live redacts it; next
		 * sends through Postmark's sandbox, which never delivers, so testers read the code there.
		 */
		keepCodes: env !== 'live'
	},
	/** avenMAIA's model behind RedPill's attested gateway: each environment has its own key. */
	ai: {
		baseUrl: process.env.REDPILL_BASE_URL ?? 'https://tee.redpill.ai/v1',
		model: process.env.AVENMAIA_MODEL ?? 'phala/qwen4-35b-a3b-uncensored',
		/** Asked when the first is at capacity: also served in RedPill's TEE. */
		fallbackModel: process.env.AVENMAIA_FALLBACK_MODEL ?? 'phala/qwen3.8-27b-uncensored',
		/**
		 * rule 59: what a chat model costs, USD per million tokens read and written, from
		 * RedPill's model list (api.redpill.ai/v1/models, 2026-12-09). A model without a price is
		 * recorded with no cost.
		 */
		prices: {
			'phala/qwen4-35b-a3b-uncensored': { input: 0.06, output: 0.36 },
			'phala/qwen3.8-27b-uncensored': { input: 0.3, output: 1.5 }
		} as Record<string, { input: number; output: number }>,
		/**
		 * rules 54, 55: each loop's limits. avenMAIA's turn: 8 rounds of tool calls and
		 * 600k tokens (her window is 100k a call, so it binds only on a turn that keeps a full window
		 * for six rounds). An artifact's write-up: one call, its 48k-character original and answer.
		 */
		budgets: {
			maiaTurn: { steps: 8, tokens: 600_000 },
			artifactWrite: { steps: 1, tokens: 30_000 }
		}
	},
	/**
	 * Publishing through Zernio. The key and the webhook secret are set on live only; without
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
	 * Transcripts of public YouTube videos that are not on our channel, from Supadata's
	 * free plan. The key is set on live only; without it such a video is kept as partial.
	 */
	supadata: {
		baseUrl: 'https://api.supadata.ai/v1'
	},
	/**
	 * Any model of fal.ai, on next only: at most `limitUsd` in `days` days for all runs together,
	 * raised only here. A file of ours goes to it as a link that ends by itself.
	 */
	fal: {
		apiUrl: 'https://api.fal.ai/v1',
		queueUrl: 'https://queue.fal.run',
		limitUsd: 10,
		days: 30,
		maxFile: 50 * 1024 * 1024,
		/** A film's video comes and is kept in pieces of `piece`; the storage takes 10 GiB at most. */
		maxVideo: 5 * 1024 ** 3,
		piece: 8 * 1024 * 1024,
		inputLinkSeconds: 3600
	},
	/** Under bun test, a broken invariant throws; while serving it is logged and counted. */
	strictInvariants: process.env.NODE_ENV === 'test'
};

export { isLocalOrigin };
