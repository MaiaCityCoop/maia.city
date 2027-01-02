// The one local fixture. A test file calls useLocal once at its top: it boots PGlite with
// every migration before the file's tests (from the machine's migrated copy), stops it after
// them, and hands back the op runner, SQL on this file's database and the op context. Files no longer start the database or write their own admin objects.
import { afterAll, beforeAll } from 'bun:test';
import type { User } from '../../api/identity';
import type { OpContext } from '../../api/ops/registry';

/** The actors tests run ops as: a person who is admin, a traveler, and an admin's agent. */
export const actors = {
	admin: { id: 'u-admin', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false },
	traveler: { id: 'u-traveler', name: 'Tom', role: 'traveler', liveRole: 'traveler', agent: false },
	agent: {
		id: 'u-admin',
		name: 'Ada',
		role: 'admin',
		liveRole: 'admin',
		agent: true,
		client: 'Claude Code',
		session: 's-admin'
	}
} satisfies Record<string, User>;

// Polar test doubles provide only the operations exercised by the fixture.
type Polar = NonNullable<OpContext['ports']['polar']>;
type Ports = Omit<OpContext['ports'], 'polar'> & {
	polar:
		| null
		| { [K in keyof Polar]?: Partial<Record<keyof Polar[K], (...args: never[]) => unknown>> };
};
export type Local = {
	provide: <K extends keyof Ports>(key: K, value: Ports[K]) => void;
	/** Runs an op as `user`, the file's actor (`as`) when left out. */
	run: (name: string, input?: object, user?: User) => Promise<any>;
	/** SQL on this file's database, even if another file's local start replaced the global one. */
	sql: (q: string, p?: unknown[]) => Promise<any[]>;
	/** The op context of the file's actor; valid inside tests and hooks, not at the top level. */
	ctx: OpContext;
	/** The file's actor and the others. */
	actors: typeof actors;
};

type Options = {
	as?: User;
	env?: Record<string, string>;
	log?: (m: string) => void;
};

/**
 * Starts a fresh local environment now, outside bun:test (a measure script), and hands back what
 * useLocal hands back plus stop. `as` is the actor ops run as (admin when left out), `env` is set
 * before anything reads the config.
 */
export async function startTestLocal(
	tag: string,
	opts: Options = {}
): Promise<Local & { stop: () => Promise<void> }> {
	for (const [k, v] of Object.entries(opts.env ?? {})) process.env[k] = v;
	const { startLocal } = await import('../../api/local');
	const { stop, adapters } = await startLocal({
		dataDir: 'memory://',
		apiUrl: 'http://localhost:0',
		filesDir: `/tmp/maia-${tag}-${process.pid}`,
		log: opts.log
	});
	const ops = await import('../../api/ops');
	const as = opts.as ?? actors.admin;
	const ctx = ops.contextFor(as, adapters);
	const provide: Local['provide'] = (key, value) => {
		Object.defineProperty(ctx.ports, key, { value, configurable: true });
	};
	return {
		provide,
		run: (name, input = {}, user = as) => ops.runOp(name, input, user, undefined, adapters),
		sql: (q, p = []) => ctx.db.query(q, p),
		ctx,
		actors,
		stop
	};
}

/**
 * Starts a fresh local environment for this file's tests (startTestLocal in beforeAll). Afterwards
 * the env is as it was: the next file may run in the same process.
 */
export function useLocal(tag: string, opts: Options = {}): Local {
	let local: (Local & { stop: () => Promise<void> }) | undefined;
	const before = Object.keys(opts.env ?? {}).map((k) => [k, process.env[k]] as const);
	beforeAll(async () => {
		local = await startTestLocal(tag, opts);
	});
	afterAll(async () => {
		await local?.stop();
		for (const [k, was] of before)
			if (was === undefined) delete process.env[k];
			else process.env[k] = was;
	});
	const ready = () => {
		if (!local) throw new Error('useLocal: ready only inside tests and hooks');
		return local;
	};
	const real = () => ready().ctx;
	const ctx = new Proxy({} as OpContext, {
		get: (_, key) => Reflect.get(real(), key),
		has: (_, key) => Reflect.has(real(), key),
		ownKeys: () => Reflect.ownKeys(real()),
		getOwnPropertyDescriptor: (_, key) => {
			const d = Reflect.getOwnPropertyDescriptor(real(), key);
			return d && { ...d, configurable: true };
		}
	});
	return {
		provide: (key, value) => ready().provide(key, value),
		run: (name, input, user) => ready().run(name, input, user),
		sql: (q, p) => ready().sql(q, p),
		ctx,
		actors
	};
}
