// I-325 (slice of I-309): an outbox adapter is one file that owns everything about its writes:
// each kind's write type, the key that merges unsent duplicates and how it is delivered, plus the
// adapter's budget and whether this environment can reach its service. The engine
// (api/ops/forge-outbox.ts) and the actor core derive from these files and name no kind, so a new
// kind touches its adapter's file and nothing else (no migration: the schema keeps no kind list).
// An adapter loads its service at call time, so the actor core can read the adapters (their
// names and kinds) without loading any service or the config.
import type { OpContext } from '../ops/registry';

/** Sends per window, under the service's own limits. */
export type Budget = { perMinute: number; perHour: number };

/** One kind of write: what makes two unsent writes one, and how it is sent. */
export type Kind<W> = {
	key: (w: W) => string;
	/** An object it answers rides on the reply to the actor that asked (I-262). */
	deliver: (ctx: OpContext, w: W, rowId: string) => Promise<unknown>;
	/** I-402: the delivery path is sent before upkeep. */
	first?: true;
	/** An irreversible send must be able to commit its reservation before network I/O. */
	requiresCommit?: true;
	/** Its sent rows are kept as the record of what was started. */
	keep?: true;
};

/** What the engine drives, the same for every adapter whatever its writes. */
export type Common = {
	budget: Budget | (() => Promise<Budget>);
	/** Whether this environment can send to the service at all; always when left out. */
	reachable?: (ctx: OpContext) => boolean | Promise<boolean>;
};

type Spec<W extends { kind: string }> = Common & {
	kinds: { [K in W['kind']]: Kind<Extract<W, { kind: K }>> };
};

/** An adapter; write carries its writes' type only, for the Write union. */
export type OutboxAdapter<W extends { kind: string } = { kind: string }> = Spec<W> & {
	readonly write?: W;
};

export const adapter = <W extends { kind: string }>(spec: Spec<W>): OutboxAdapter<W> => spec;
