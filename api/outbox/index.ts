// I-325: the outbox's adapters, one file each. A new kind goes in its adapter's file; a new
// adapter is one file and one line here. Everything else (the Write type, ADAPTERS, keys,
// budgets) is derived from these.
import type { Common, Kind } from './adapter';
import { brain } from './brain';
import { polar } from './polar';
import { postmark } from './postmark';
import { stories } from './stories';
import { thumbnails } from './thumbnails';
import { zernio } from './zernio';

export { type Failure, failureOf } from './failure';

export const OUTBOX = { postmark, zernio, stories, polar, brain, thumbnails };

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

/** Both new writes and existing queued rows follow the same routing table. */
export const ROUTES = Object.fromEntries(
	(Object.keys(OUTBOX) as AdapterName[]).flatMap((name) =>
		Object.keys(OUTBOX[name].kinds).map((kind) => [kind, name] as const)
	)
);
export const adapterOf = (kind: Write['kind']): AdapterName => ROUTES[kind]!;
