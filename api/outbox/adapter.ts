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
	deliver: (ctx: OpContext, w: W, left: Map<string, number>, rowId: string) => Promise<unknown>;
	/** I-402: the merge path (a judge's check, auto-merge, an intent's PR) is sent before upkeep. */
	first?: true;
};

/** What the engine drives, the same for every adapter whatever its writes. */
export type Common = {
	budget: Budget | (() => Promise<Budget>);
	/** Whether this environment can send to the service at all; always when left out. */
	reachable?: () => Promise<boolean>;
	/**
	 * I-287: the room left per target (a worker task) within the budget, counted together; a
	 * drain passes it to deliver as left.
	 */
	room?: (ctx: OpContext) => Promise<Map<string, number>>;
	/** What a drain does after its rows were sent (a fire's trace). */
	sent?: (ctx: OpContext, rows: { body: { kind: string }; task?: string }[]) => Promise<void>;
};

type Spec<W extends { kind: string }> = Common & {
	kinds: { [K in W['kind']]: Kind<Extract<W, { kind: K }>> };
};

/** An adapter; write carries its writes' type only, for the Write union. */
export type OutboxAdapter<W extends { kind: string } = { kind: string }> = Spec<W> & {
	readonly write?: W;
};

export const adapter = <W extends { kind: string }>(spec: Spec<W>): OutboxAdapter<W> => spec;
