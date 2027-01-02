import * as z from 'zod';
import { authorize, checkOp, forAgents, isSystem, listedFor } from '../access';
import { allowed } from '../arrivals';
import { config } from '../config';
import { getAdapters, type Runtime } from '../adapters';
import type { User } from '../identity';
import { type Inbound, type Provider, verifyInbound } from '../inbound';
import { JOBS } from '../jobs';
import { systemPrincipal } from '../principal';
import { fencedOutside } from '../fence';
import { contentPublishOps } from './content-publish';
import { contentOps } from './content';
import * as modules from './modules';
import { beginRun, endRun, takeSlot } from './job-runs';
import { observed } from './observe';
import { OpError, type Emit, type Op, type OpContext } from './registry';
import { found, perform } from './run';

/** The stories app's ops, named stories.*. */
const storiesOps = [...contentOps, ...contentPublishOps] as Op[];

/** Every query and mutation the app and agents can run. */
export const ops: (Op & { capability: string })[] = [
	...(Object.values(modules).flat() as Op[]),
	...storiesOps
]
	.filter((op) => config.chatScreens || !op.name.startsWith('face.'))
	.map((op) => checkOp(fencedOutside(op as Op)));
/** Every op, each with the capability it needs. */
export const allOps = () => ops;
const byName = new Map(ops.map((op) => [op.name, op]));
/** True for an op that writes: what avenMAIA's replies report as changed. */
export const isMutation = (name: string) => byName.get(name)?.kind === 'mutation';
/** True for an op whose answer is a screen for the chat. */
export const isScreen = (name: string) => byName.get(name)?.shows === true;
/** True for an op that changes what others use: what no pick on a screen may start. */
export const changesThings = (name: string) => isMutation(name) && !byName.get(name)?.drafts;
/**
 * Checks an op once before a batch (each): it exists and the principal may run it, so a
 * refused op is refused whole and its kind is told only to who may run it. Answers its kind.
 */
export function kindFor(name: string, user: User) {
	const op = found(byName, name);
	authorize(user, op.capability);
	return op.kind;
}

export { OpError };
export type { Emit, Op };

// Check connectivity and read access to the product and authentication schemas without reading
// any account, session or member rows.
export async function releaseReadiness(accounts: boolean) {
	const db = getAdapters().db;
	await db.query(
		accounts
			? 'SELECT j.path,u.id,s.id,p."credentialID",a.role FROM job_run j, "user" u, session s, passkey p, account_role a LIMIT 0'
			: 'SELECT j.path FROM job_run j LIMIT 0'
	);
}

export function contextFor(user: User, runtime = getAdapters()): OpContext {
	return { ...runtime, user, env: config.env, isAccountSystem: config.isAccountSystem };
}

/**
 * Validate, authorize and run one op. Throws OpError on bad input, a capability not held or missing rows.
 * emit, when given, receives the op's progress events (the stream route).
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
		// The one check. CI ops are granted to no person, only to runOp's CI twin below.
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
 * Who acts for each door from outside, the only system principals there are. Each is in the
 * groups api/access/groups.json declares for its id (systems), so it holds its own door's ops and
 * nothing else; webhooks, jobs, the release read and the account system run through runOp as them.
 */
export const SYSTEMS = {
	accounts: systemPrincipal('accounts', 'Accounts'),
	polar: systemPrincipal('polar', 'Polar'),
	postmark: systemPrincipal('postmark', 'Postmark'),
	schedule: systemPrincipal('schedule', 'schedule'),
	zernio: systemPrincipal('zernio', 'Zernio')
} as const;
export type SystemId = keyof typeof SYSTEMS;

/** Runs one op as a declared system principal: the same door as everyone's. */
export const runSystem = (system: SystemId, name: string, input: unknown = {}) =>
	runOp(name, input, SYSTEMS[system]);

/**
 * A webhook's request, proved by its provider (api/inbound.ts) under its own system
 * principal before anything is read; null when the proof fails. The op it then runs applies it once.
 */
export const verifyAs = (provider: Provider & SystemId, req: Request): Promise<Inbound | null> =>
	verifyInbound(contextFor(SYSTEMS[provider]), provider, req);

/**
 * One scheduled job through the door: its path's slot first (null: too soon,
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
		const result = await runOp(job.op, {}, SYSTEMS.schedule, undefined, ctx);
		ok = true;
		return { result };
	} finally {
		await endRun(ctx, { path, started, ok });
	}
}

/**
 * The catalog an agent searches: the ops it may run (with no agent named, those some agent may),
 * with kinds, descriptions and input JSON schemas.
 */
export function catalog(filter?: string, user?: User) {
	// Each word of the query matches on its own, so one search answers every op it names;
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
			// As a caller writes it: a field with a default is optional, not required.
			input: z.toJSONSchema(op.input, { io: 'input' })
		}));
}
