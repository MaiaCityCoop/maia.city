/**
 * The only places where environments differ. Everything else (ops, routes,
 * MCP, UI) depends on these interfaces, never on an implementation.
 *
 *              Neon (live, next)                 PGlite (local, sessions, CI)
 *  Database    Neon Postgres via pg              PGlite via its Postgres socket
 *  LiveQueries Neon Realtime (sealed queries)    PGlite live queries over SSE
 *  FileStore   Neon Object Storage (S3)          a folder on disk
 */
import type pg from 'pg';

export interface Database {
	/** Shared pool: ops use query(); Better Auth and migrations use pool. */
	pool: pg.Pool;
	query<Row extends pg.QueryResultRow = Record<string, unknown>>(
		sql: string,
		params?: unknown[]
	): Promise<Row[]>;
	/**
	 * fn's queries in one transaction, committed when it resolves, rolled back when it throws.
	 * On PGlite it runs on the instance itself, so its live queries see the writes.
	 */
	transaction<T>(fn: (db: Pick<Database, 'query'>) => Promise<T>): Promise<T>;
}

/** A read-only, deterministic SQL query that a browser may subscribe to. */
export type LiveQuery = { sql: string; params: unknown[] };

/** What the client needs to subscribe; opaque to everything but src/lib/live. */
export type LiveHandle =
	| { kind: 'neon'; sealed: unknown }
	| { kind: 'stream'; url: string; expiresAt: number };

export interface LiveQueries {
	expose(query: LiveQuery): Promise<LiveHandle>;
}

export interface FileStore {
	put(key: string, body: Uint8Array, contentType: string): Promise<void>;
	/** Stores what arrives in pieces, never all of it in memory. A piece that throws leaves nothing. */
	putParts(key: string, parts: AsyncIterable<Uint8Array>, contentType: string): Promise<void>;
	/** The stored bytes, or null if there are none under this key. */
	get(key: string): Promise<Uint8Array | null>;
	/** Takes files away for good; one that is not there counts as gone. At most 1,000 at once. */
	remove(keys: string[]): Promise<void>;
	/** A URL anyone holding it can download from until it expires. */
	downloadUrl(key: string, expiresInSeconds: number): Promise<string>;
}

export type Adapters = { db: Database; live: LiveQueries; files: FileStore };
