// I-325: the outbox's adapters, one file each. A new kind goes in its adapter's file; a new
// adapter is one file and one line here. Everything else (the Write type, ADAPTERS, keys,
// budgets) is derived from these.
import type { Common, Kind } from './adapter';
import { agents } from './agents';
import { brain } from './brain';
import { delivery } from './delivery';
import { evals } from './evals';
import { github } from './github';
import { polar } from './polar';
import { postmark } from './postmark';
import { stories } from './stories';
import { thumbnails } from './thumbnails';
import { zernio } from './zernio';

export type { DeliveryWrite } from './delivery';
export { BUDGET, PENDING_WRITE, VALID_REQUEST, type GithubWrite } from './github';
export { type Failure, failureOf } from './failure';

export const OUTBOX = {
	github,
	delivery,
	postmark,
	zernio,
	stories,
	polar,
	brain,
	evals,
	thumbnails,
	agents
};

export type AdapterName = keyof typeof OUTBOX;
/** Every write the outbox sends, as its adapters declare them. */
export type Write = NonNullable<(typeof OUTBOX)[AdapterName]['write']>;

/** An adapter as the engine drives it. */
export const outboxAdapter = (a: AdapterName): Common => OUTBOX[a];

/** Every kind's key and delivery, by kind (each kind is declared by one adapter). */
const KINDS: Record<string, Kind<Write>> = Object.assign(
	{},
	...Object.values(OUTBOX).map((a) => a.kinds)
);
export const kindSpec = (kind: Write['kind']) => KINDS[kind]!;

/** I-402: the kinds a drain takes before any other, whatever their age. */
export const FIRST_KINDS = Object.keys(KINDS).filter((k) => KINDS[k]!.first);

export const COMMITTED_KINDS = Object.keys(KINDS).filter((k) => KINDS[k]!.requiresCommit);

/** Kinds whose sent rows stay: they are the record that a step was started. */
export const KEPT_KINDS = Object.keys(KINDS).filter((k) => KINDS[k]!.keep);

/** Both new writes and existing queued rows follow the same routing table. */
export const ROUTES = Object.fromEntries(
	(Object.keys(OUTBOX) as AdapterName[]).flatMap((name) =>
		Object.keys(OUTBOX[name].kinds).map((kind) => [kind, name] as const)
	)
);
export const adapterOf = (kind: Write['kind']): AdapterName => ROUTES[kind]!;
