// G (I-210) The actor engine, its outbox and the claims hold their invariants under seeded chaos.
// Tests run one interleaving; this drives the real code (api/ops/actors.ts, api/ops/forge-outbox.ts,
// the claim ops) through many, each from a seed: passes running at once, sends, timers, handlers that
// fail, crashes inside a step's transaction or between a drain's send and its record, duplicate
// writes, refused sends and time jumps. After every action and at the end it checks what
// models/ActorEngine.tla and models/Claims.tla promise:
//   - one instance handles its messages in the order they were sent, each to its end once;
//   - a step commits its state, its effects and its record together, or nothing (no lost message,
//     no state without its step, no handled step without its effect in the outbox);
//   - the service gets a write once, unless a drain died after sending it (at least once);
//   - every effect's answer comes back once, and everything sent is handled once the chaos stops;
//   - a lease is held by one session; claim, heartbeat, release and edits are accepted exactly when
//     the model says, and a takeover always raises the fencing token.
// A seed that ever fails is kept in REGRESSIONS and runs first.
import { beforeAll, expect, test } from 'bun:test';
import * as z from 'zod';
import type { User } from '../api/identity';
import type { OpContext } from '../api/ops/registry';
import { fakePublisher } from '../api/zernio-memory';
import { useLocal } from '../test/helpers/local';

/** Seeds that once found a bug; they run before the generated ones. */
const REGRESSIONS: number[] = [];
const SEEDS = [...REGRESSIONS, ...Array.from({ length: 24 }, (_, i) => 1000 + i)];
const ACTIONS = 60;

const admin: User = { id: 'u-sim', name: 'Sim', role: 'admin', liveRole: 'admin', agent: false };
const { provide, run, sql, ctx } = useLocal('gate-actor-sim', { as: admin });

let engine: typeof import('../api/ops/actors');

/** mulberry32: the one source of randomness, so a seed replays exactly. */
function rng(seed: number) {
	let a = seed >>> 0;
	const next = () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
	return {
		next,
		int: (n: number) => Math.floor(next() * n),
		pick: <T>(xs: readonly T[]) => xs[Math.floor(next() * xs.length)]!
	};
}

// ---- faults: a crash is a statement that throws; the transaction around it rolls back. ----------

/** Armed: the nth statement (from 1) inside the next transaction throws. */
let crashTx = 0;
/** Armed: the drain's record statement throws once, after the service got the writes. */
let crashRecord = false;
/** Keys whose rows a drain let go after sending them (sent again later: at least once). */
const letGo = new Set<string>();

function faulty(base: OpContext): OpContext {
	const db = base.db as any;
	const pool = {
		connect: async () => {
			const client = await db.pool.connect();
			let n = 0;
			const armed = crashTx;
			crashTx = 0;
			return new Proxy(client, {
				get(t, p) {
					if (p !== 'query') return typeof t[p] === 'function' ? t[p].bind(t) : t[p];
					return async (q: string, params?: unknown[]) => {
						if (!/^(BEGIN|COMMIT|ROLLBACK)/.test(q) && armed && ++n === armed)
							throw new Error(`simulated crash at statement ${n}`);
						return t.query(q, params);
					};
				}
			});
		}
	};
	const query = async (q: string, p?: unknown[]) => {
		if (crashRecord && q.trimStart().startsWith('WITH done AS')) {
			crashRecord = false;
			const taken = await db.query(
				`SELECT key FROM forge_outbox WHERE sent_at IS NULL AND id = ANY($1::uuid[])`,
				[p![0]]
			);
			for (const r of taken) letGo.add(r.key);
			throw new Error('simulated crash before record');
		}
		return db.query(q, p);
	};
	return {
		...base,
		db: new Proxy(db, {
			get(t, p) {
				if (p === 'pool') return pool;
				if (p === 'query') return query;
				return typeof t[p] === 'function' ? t[p].bind(t) : t[p];
			}
		})
	};
}

// The in-memory publisher accepts distinct keys and coalesces pending edits to a post.
const received: string[] = [];
let refused = false;

type Data = { seen: number[]; acks: string[] };
const K = 'sim-ledger';

beforeAll(async () => {
	engine = await import('../api/ops/actors');
	provide('publisher', {
		...fakePublisher(),
		cancel: async (id) => {
			if (refused) throw Error('zernio DELETE /posts: 403');
			received.push(id.split(':')[0]!);
		}
	});
	const { defineActor, registerActor } = await import('../api/actors');
	registerActor(
		defineActor({
			kind: K,
			description: 'The simulation gate: a ledger that fails on demand and cancels posts',
			initial: 'empty',
			data: { seen: [], acks: [] } as Data,
			states: ['empty', 'open'],
			transitions: [['empty', 'open']],
			messages: {
				add: z.object({ n: z.number(), fails: z.number() }),
				emit: z.object({ n: z.number(), post: z.string(), fails: z.number() }),
				ack: z.object({ ok: z.boolean(), effect: z.string() })
			},
			effects: ['zernio'],
			handle(s, m) {
				const d = s.data as Data;
				if (m.type === 'ack') return { data: { ...d, acks: [...d.acks, m.payload.effect] } };
				if (m.attempt <= m.payload.fails) throw new Error(`fails attempt ${m.attempt}`);
				const data = { ...d, seen: [...d.seen, m.payload.n] };
				if (m.type === 'add') return { state: 'open', data };
				const post = m.payload.post;
				return {
					state: 'open',
					data,
					effects: [
						{
							adapter: 'zernio',
							write: { kind: 'cancel', post, externalId: `${post}:${m.payload.n}` },
							reply: 'ack'
						}
					]
				};
			}
		})
	);
});

async function reset() {
	// I-275: a step's record is a trace record (kind step) about its instance.
	await sql("DELETE FROM trace WHERE kind = 'step'");
	for (const t of ['actor_message', 'actor', 'forge_outbox']) await sql(`DELETE FROM ${t}`);
	received.length = 0;
	letGo.clear();
	timers.clear();
	refused = false;
	crashTx = 0;
	crashRecord = false;
}

/** Time passes: timers, retries, outbox backoffs and drain leases all come due. */
const later = () =>
	Promise.all([
		sql(`UPDATE actor_message SET deliver_at = least(deliver_at, now()), retry_at = NULL
		     WHERE handled_at IS NULL`),
		sql(`UPDATE forge_outbox SET not_before = now() WHERE sent_at IS NULL`)
	]);

// ---- the invariants -------------------------------------------------------------------------------

/** Timers (sent with a delay) are handled when due, not in send order: they block nothing after them. */
const timers = new Set<number>();

async function invariants(where: string) {
	const steps = await sql(
		`SELECT s.data->>'key' AS key, s.data->>'message' AS message, s.data->>'outcome' AS outcome,
		   m.seq::float8 AS seq, m.type, m.payload, m.handled_at IS NOT NULL AS ended
		 FROM trace s JOIN actor_message m ON m.id = (s.data->>'message')::uuid
		 WHERE s.kind = 'step' AND s.data->>'kind' = $1 ORDER BY s.seq`,
		[K]
	);
	const ends = steps.filter((s) => s.outcome !== 'failed');
	const byKey = new Map<string, typeof ends>();
	for (const s of ends) byKey.set(s.key, [...(byKey.get(s.key) ?? []), s]);
	// Each message ends once; those sent without a delay end in the order they were sent.
	for (const [key, xs] of byKey) {
		const seqs = xs.map((s) => s.seq);
		expect({ where, key, once: seqs.length }).toEqual({ where, key, once: new Set(seqs).size });
		const inOrder = xs.filter((s) => !timers.has(s.payload.n)).map((s) => s.seq);
		expect({ where, key, inOrder }).toEqual({
			where,
			key,
			inOrder: [...inOrder].sort((a, b) => a - b)
		});
	}
	// A message is ended exactly when its ending step was committed (no half-committed step).
	const ended = await sql(
		`SELECT id FROM actor_message WHERE kind = $1 AND handled_at IS NOT NULL`,
		[K]
	);
	expect({ where, ended: ended.length }).toEqual({ where, ended: ends.length });
	// The state is exactly what its committed steps made it.
	const actors = await sql('SELECT key, data FROM actor WHERE kind = $1', [K]);
	for (const a of actors) {
		const ok = (byKey.get(a.key) ?? []).filter((s) => s.outcome === 'ok');
		expect({ where, key: a.key, seen: (a.data as Data).seen }).toEqual({
			where,
			key: a.key,
			seen: ok.filter((s) => s.type !== 'ack').map((s) => s.payload.n)
		});
		expect((a.data as Data).acks.length).toBe(ok.filter((s) => s.type === 'ack').length);
	}
	// A handled emit's effect is in the outbox: the step and its effect committed together.
	const rows = await sql('SELECT key, sent_at IS NOT NULL AS sent, reply FROM forge_outbox');
	for (const s of ends.filter((s) => s.type === 'emit' && s.outcome === 'ok'))
		expect({
			where,
			effect: rows.some((r) => r.key === `cancel:${s.payload.post}`)
		}).toEqual({
			where,
			effect: true
		});
	// The service got each row once, unless a drain let it go after sending (at least once).
	for (const key of new Set(rows.map((r) => r.key))) {
		const post = key.split(':')[1];
		const got = received.filter((c) => c === post).length;
		const sent = rows.filter((r) => r.key === key && r.sent).length;
		if (!letGo.has(key)) expect({ where, key, got }).toEqual({ where, key, got: sent });
		else expect(got).toBeGreaterThanOrEqual(sent);
	}
	return { rows, ends };
}

// ---- one generated run ----------------------------------------------------------------------------

async function simulate(seed: number) {
	await reset();
	const r = rng(seed);
	const chaos = faulty(ctx);
	const keys = ['a', 'b', 'c'];
	let n = 0;
	const sendTo = (
		key: string,
		type: 'add' | 'emit',
		payload: { n: number; [k: string]: unknown }
	) => {
		const delay_s = r.int(4) === 0 ? 30 : 0;
		if (delay_s) timers.add(payload.n);
		return engine.send(ctx, { kind: K, key, type, payload, delay_s });
	};
	const actions: (() => Promise<unknown>)[] = [
		() => sendTo(r.pick(keys), 'add', { n: ++n, fails: r.pick([0, 0, 0, 1, 9]) }),
		() => {
			// Duplicate writes: emits often reuse a post, so unsent rows merge by key.
			const post = `s${r.int(4)}`;
			return sendTo(r.pick(keys), 'emit', { n: ++n, post, fails: r.pick([0, 0, 1]) });
		},
		() => engine.step(chaos, K, r.pick(keys)).catch(() => null),
		() => {
			crashTx = 1 + r.int(8);
			return engine.step(chaos, K, r.pick(keys)).catch(() => null);
		},
		() =>
			Promise.all([
				engine.run(chaos, { budgetMs: 5_000 }).catch(() => null),
				engine.run(chaos, { budgetMs: 5_000 }).catch(() => null)
			]),
		() => {
			crashRecord = r.int(2) === 0;
			refused = r.int(4) === 0;
			return engine.run(chaos, { budgetMs: 5_000 }).catch(() => null);
		},
		later
	];
	for (let i = 0; i < ACTIONS; i++) {
		await r.pick(actions)();
		crashTx = 0;
		crashRecord = false;
		refused = false;
		await invariants(`seed ${seed}, action ${i}`);
	}
	// The chaos stops: everything sent is handled and every effect sent and answered.
	for (let round = 0; round < 3 * engine.MAX_ATTEMPTS + 6; round++) {
		await later();
		await engine.run(ctx, { budgetMs: 10_000 });
	}
	const { rows } = await invariants(`seed ${seed}, at rest`);
	const open = await sql(`SELECT type FROM actor_message WHERE handled_at IS NULL`);
	expect({ seed, lost: open }).toEqual({ seed, lost: [] });
	expect({ seed, unsent: rows.filter((x) => !x.sent).length }).toEqual({ seed, unsent: 0 });
	const acks = (await sql('SELECT data FROM actor WHERE kind = $1', [K])).flatMap(
		(a) => (a.data as Data).acks
	);
	expect({ seed, acks: acks.length }).toEqual({ seed, acks: rows.filter((x) => x.reply).length });
}

// One test per seed (I-480): each stays far below the 60 s suite limit and names its seed.
test.each(SEEDS)('the engine and its outbox keep their invariants through seed %d', (seed) =>
	simulate(seed)
);

// ---- claims and leases ----------------------------------------------------------------------------

const session = (s: string): User =>
	({ ...admin, id: `u-${s}`, name: s, agent: true, client: 'sim', session: s }) as User;

test.each(SEEDS)(
	'claims and leases through seed %d: one holder, fenced tokens, accepted exactly when the model says',
	async (seed) => {
		const r = rng(seed);
		const i = (await run('intent.create', { title: `Claimed by seed ${seed}` })) as {
			id: string;
		};
		// The model (models/Claims.tla): who holds, with which token, and whether the lease runs.
		const m = { holder: null as string | null, token: 0, live: false };
		const mine = new Map<string, number>();
		const sessions = ['s1', 's2', 's3'];
		const ok = (p: Promise<unknown>) =>
			p.then(
				(v) => ({ ok: true as const, v }),
				(e: Error) => ({ ok: false as const, e: e.message })
			);
		/** One action of session s, checked against the model; answers nothing. */
		const act = async (s: string, what: string, where: object) => {
			if (what === 'expire') {
				await sql(
					`UPDATE claim SET expires_at = now() - interval '1 second' WHERE intent_id = $1`,
					[i.id]
				);
				m.live = false;
				return;
			}
			if (what === 'claim') {
				const got = await ok(run('intent.claim', { intent: i.id }, session(s)));
				const want = m.holder === null || !m.live || m.holder === s;
				expect({ ...where, ok: got.ok }).toEqual({ ...where, ok: want });
				if (!got.ok) return;
				const token = (got.v as { claim: { token: number } }).claim.token;
				// A renewal keeps the token; a takeover raises it (fencing).
				const kept = m.holder === s && m.live;
				if (m.token)
					expect({ ...where, token }).toEqual({ ...where, token: kept ? m.token : m.token + 1 });
				Object.assign(m, { holder: s, token, live: true });
				mine.set(s, token);
				return;
			}
			if (what === 'edit') {
				const edit = run('intent.update', { intent: i.id, goal: `edit by ${s}` }, session(s));
				const got = await ok(edit);
				const want = !(m.holder !== null && m.live && m.holder !== s);
				expect({ ...where, ok: got.ok }).toEqual({ ...where, ok: want });
				return;
			}
			const token = mine.get(s) ?? 1;
			if (what === 'heartbeat') {
				const got = await ok(run('intent.heartbeat', { intent: i.id, token }, session(s)));
				// A lapsed lease nobody took over may be renewed: the token proves nothing happened.
				const want = m.holder === s && m.token === token;
				expect({ ...where, ok: got.ok }).toEqual({ ...where, ok: want });
				if (got.ok) m.live = true;
				return;
			}
			const got = await ok(run('intent.release', { intent: i.id, token }, session(s)));
			const want = m.holder === s && m.token === token && m.live;
			expect({ ...where, ok: got.ok }).toEqual({ ...where, ok: want });
			if (got.ok) Object.assign(m, { holder: null, live: false });
		};
		for (let a = 0; a < ACTIONS; a++) {
			const s = r.pick(sessions);
			const what = r.pick(['claim', 'claim', 'heartbeat', 'release', 'edit', 'expire']);
			const where = { seed, a, s, what };
			await act(s, what, where);
			// One holder: the database agrees with the model about who holds a running lease.
			const [c] = await sql(
				`SELECT holder, expires_at > now() AS live FROM claim WHERE intent_id = $1`,
				[i.id]
			);
			expect({ ...where, live: (c?.live && c.holder) || null }).toEqual({
				...where,
				live: (m.live && m.holder) || null
			});
		}
	}
);
