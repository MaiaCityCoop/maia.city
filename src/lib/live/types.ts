/** What the API returns for a live query (see api/adapters/types.ts). */
export type LiveHandle =
	| { kind: 'neon'; sealed: unknown }
	| { kind: 'stream'; url: string; expiresAt: number };

export type LiveStatus = 'connecting' | 'live' | 'stale' | 'error' | 'closed';

/** The board (and any live view) only ever talks to this. */
export interface LiveSubscription<Row> {
	onChange(
		listener: (s: { rows: Row[]; status: LiveStatus; error: string | null }) => void
	): () => void;
	/** Resolves once the write with this txid is visible in the rows. */
	awaitTxId(txid: string, timeoutMs: number): Promise<void>;
	close(): void;
}
