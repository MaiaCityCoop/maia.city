import * as z from 'zod';
import { authorize, authorizeCi, checkOp, forAgents, isSystem, listedFor } from '../access';
import { allowed } from '../arrivals';
import { config } from '../config';
import { getAdapters, type Runtime } from '../adapters';
import type { CiClaims } from '../ci';
import type { User } from '../identity';
import { type Inbound, type Provider, verifyInbound } from '../inbound';
import { JOBS } from '../jobs';
import { log } from '../log';
import { LIVE, systemPrincipal } from '../principal';
import { fencedForAgents, fencedOutside } from '../brain';
import { agentBrainOps } from './brain-agent';
import { contentPublishOps } from './content-publish';
import { brainViewOps } from './brain-view';
import { contentOps } from './content';
import * as modules from './modules';
import { beginRun, endRun, takeSlot } from './job-runs';
import { observed } from './observe';
import { OpError, type Emit, type Op, type OpContext } from './registry';
import { found, perform } from './run';
import { clockStopped } from './watch';

/** The stories app's ops (I-126, I-128), named stories.* since I-139. */
const storiesOps = [...contentOps, ...contentPublishOps] as Op[];

/** Every query and mutation the app and agents can run. */
export const ops: (Op & { capability: string })[] = [
	...(Object.values(modules).flat() as Op[]),
	...[...agentBrainOps, ...(brainViewOps as Op[])].map(fencedForAgents),
	...storiesOps
].map((op) => checkOp(fencedOutside(op as Op)));
/** Every op, each with the capability it needs (I-173). */
export const allOps = () => ops;
const byName = new Map(ops.map((op) => [op.name, op]));
/** True for an op that writes: what avenMAIA's replies report as changed (I-55). */
export const isMutation = (name: string) => byName.get(name)?.kind === 'mutation';
/**
 * I-171: checks an op once before a batch (each): it exists and the principal may run it, so a
 * refused op is refused whole and its kind is told only to who may run it. Answers its kind.
 */
export function kindFor(name: string, user: User) {
	const op = found(byName, name);
	authorize(user, op.capability);
	return op.kind;
}

export { OpError };
export { deploymentReview } from './deploy-review';
export { snapshotResponse } from './snapshot';
export type { Emit, Op };

// Check connectivity and read access to the release and authentication
// schemas without reading any account, session or release rows.
export async function releaseReadiness(accounts: boolean) {
	const db = getAdapters().db;
	await db.query(
		accounts
			? 'SELECT r.receipt,e.snapshot,u.id,s.id,p."credentialID",a.role FROM delivery.release r, delivery.stage_evidence e, "user" u, session s, passkey p, account_role a LIMIT 0'
			: 'SELECT r.receipt,e.snapshot FROM delivery.release r, delivery.stage_evidence e LIMIT 0'
	);
}

export const CLOCK_UNREAD = "The clock's log cannot be read, so a stopped clock is not seen.";
let clockRead: { at: number; value: Promise<string | null> } | undefined;
/**
 * I-473: /health says whether the clock or its watcher stopped, so a person's board and any outside
 * monitor see it without the clock. One reading serves every reader for maxAgeMs, so public reads
 * never reach the store more often than that; a slow (ms) or failing store reads as unseen.
 */
export function clockHealth({ ms = 2_000, maxAgeMs = 30_000, now = Date.now() } = {}) {
	const age = clockRead ? now - clockRead.at : -1;
	if (clockRead && age >= 0 && age < maxAgeMs) return clockRead.value;
	let timer: ReturnType<typeof setTimeout> | undefined;
	const value = Promise.race([
		clockStopped({ db: getAdapters().db }),
		new Promise<string>((ok) => {
			timer = setTimeout(() => ok(CLOCK_UNREAD), ms);
		})
	])
		.catch(() => CLOCK_UNREAD)
		.finally(() => clearTimeout(timer));
	clockRead = { at: now, value };
	return value;
}

export function contextFor(user: User, runtime = getAdapters()): OpContext {
	return { ...runtime, user, env: config.env, isAccountSystem: config.isAccountSystem };
}

/**
 * Validate, authorize and run one op. Throws OpError on bad input, a capability not held or missing rows.
 * emit, when given, receives the op's progress events (the stream route, I-33).
 */
export async function runOp(
	name: string,
	rawInput: unknown,
	user: User,
	emit?: Emit,
	runtime?: Runtime
): Promise<unknown> {
	const kind = isSystem(user) ? 'system' : user.agent ? 'agent' : 'person';
	return observed(name, kind, async () => {
		// I-173: the one check. CI ops are granted to no person, only to runOp's CI twin below.
		return perform(
			found(byName, name),
			rawInput,
			{ ...contextFor(user, runtime), emit },
			{
				mayRun: (c) => authorize(user, c),
				allowed: () => allowed(user)
			}
		);
	});
}

/**
 * I-335: who acts for each door from outside, the only system principals there are. Each is in the
 * groups api/access/groups.json declares for its id (systems), so it holds its own door's ops and
 * nothing else; webhooks, jobs, the release read and the account system run through runOp as them.
 */
export const SYSTEMS = {
	accounts: systemPrincipal('accounts', 'Accounts'),
	github: systemPrincipal('github', 'GitHub'),
	live: LIVE,
	polar: systemPrincipal('polar', 'Polar'),
	postmark: systemPrincipal('postmark', 'Postmark'),
	prs: systemPrincipal('prs', 'PR snapshot'),
	release: systemPrincipal('release', 'release'),
	schedule: systemPrincipal('schedule', 'schedule'),
	zernio: systemPrincipal('zernio', 'Zernio')
} as const;
export type SystemId = keyof typeof SYSTEMS;

/** Runs one op as a declared system principal: the same door as everyone's. */
export const runSystem = (system: SystemId, name: string, input: unknown = {}) =>
	runOp(name, input, SYSTEMS[system]);

/**
 * I-308, I-335: a webhook's request, proved by its provider (api/inbound.ts) under its own system
 * principal before anything is read; null when the proof fails. The op it then runs applies it once.
 */
export const verifyAs = (provider: Provider & SystemId, req: Request): Promise<Inbound | null> =>
	verifyInbound(contextFor(SYSTEMS[provider]), provider, req);

/**
 * I-308, I-277, I-335: one scheduled job through the door: its path's slot first (null: too soon,
 * nothing done), then its op run as the schedule, then how it ended logged (ok or not).
 */
export async function runJob(path: string, runtime?: Runtime): Promise<{ result: unknown } | null> {
	const job = JOBS[path];
	if (!job) throw new OpError(404, 'not_found');
	const ctx = contextFor(SYSTEMS.schedule, runtime);
	const started = await takeSlot(ctx, path);
	if (!started) return null;
	await beginRun(ctx, path, started);
	let ok = false;
	try {
		// Watch has no independent clock. Its own atomic slot also covers manual requests.
		// Keep a slow or unavailable Forge from preventing the actor pass.
		const [result] = await Promise.all([
			runOp(job.op, {}, SYSTEMS.schedule, undefined, ctx),
			job.companion
				? runJob(job.companion, ctx).catch((error) => log('warn', 'watch.failed', { error }))
				: null
		]);
		ok = true;
		return { result };
	} finally {
		await endRun(ctx, { path, started, ok });
	}
}

/** The billing runner's identity: no account, only what its verified token says. */
const CI_USER = systemPrincipal('ci', 'CI', true);

/** Runs a CI op for a verified GitHub OIDC token (see api/ci.ts). Nothing else may call CI ops. */
export async function runCiOp(
	name: string,
	rawInput: unknown,
	ci: CiClaims,
	runtime?: Runtime
): Promise<unknown> {
	return observed(name, 'ci', async () => {
		return perform(found(byName, name), rawInput, contextFor(CI_USER, runtime), {
			mayRun: (c) => authorizeCi(ci, c)
		});
	});
}

/**
 * The catalog an agent searches: the ops it may run (with no agent named, those some agent may),
 * with kinds, descriptions and input JSON schemas.
 */
export function catalog(filter?: string, user?: User) {
	// I-221: each word of the query matches on its own, so one search answers every op it names;
	// ops matching more words come first, and a word found in the name counts above the description.
	const words = (filter ?? '')
		.toLowerCase()
		.split(/[\s,]+/)
		.filter(Boolean);
	const score = (op: (typeof ops)[number]) => {
		const name = op.name.toLowerCase();
		const text = op.description.toLowerCase();
		return words.reduce(
			(s, w) => s + (name === w ? 4 : name.includes(w) ? 2 : text.includes(w) ? 1 : 0),
			0
		);
	};
	return ops
		.filter((op) => (user ? listedFor(user, op.capability) : forAgents(op.capability)))
		.map((op) => ({ op, score: score(op) }))
		.filter((x) => !words.length || x.score > 0)
		.sort((a, b) => b.score - a.score)
		.map(({ op }) => ({
			name: op.name,
			kind: op.kind,
			description: op.description,
			// I-109: as a caller writes it: a field with a default is optional, not required.
			input: z.toJSONSchema(op.input, { io: 'input' })
		}));
}

export { MAX_AUDIO_BYTES, transcribeAudio } from './voice';
