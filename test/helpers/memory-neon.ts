// I-461: a Neon played in memory for deliveries through the front door: functions by name, an
// installation from the real policy in a workspace, and addresses that behave like its gateway.
import { expect } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import type { Pool } from 'pg';
import { behindDoor } from '../../api/door';
import { createDoor } from '../../delivery/door';
import type { DoorParts, Front } from '../../delivery/front-door';
import { readActive } from '../../delivery/pointer';

/**
 * A database with the pointer alone. A delivery to live holds a transaction on Live's while it
 * switches; Postgres has another connection for that, the one PGlite of a test file has not.
 */
export async function pointerDatabase() {
	const db = new PGlite();
	const dir = 'db/migrations/env/';
	const file = readdirSync(dir).find((f) => f.endsWith('_front_door.sql'))!;
	await db.exec(`create schema delivery;
 create domain delivery.oid40 as text; create domain delivery.digest as text;
 create table schema_migrations(version text);
 ${readFileSync(dir + file, 'utf8')}`);
	return { query: (q: string, p?: unknown[]) => db.query(q, p) } as unknown as Pool;
}

/** Evaluates the policy in a workspace exactly as the CLI would, with the job's variables. */
export function evaluate(work: string, vars: Record<string, string>) {
	const r = Bun.spawnSync(
		[
			process.execPath,
			'--no-env-file',
			'-e',
			"import p from './neon.ts';console.log(JSON.stringify({f:p.functions,t:Object.values(p.triggers).map(t=>t.function)}))"
		],
		{ cwd: work, env: { PATH: process.env.PATH, ...vars } }
	);
	if (r.exitCode) throw Error(r.stderr.toString());
	return JSON.parse(r.stdout.toString()) as {
		f: Record<string, { source: string; env: Record<string, { value?: string }> }>;
		t: string[];
	};
}

type Fn = (request: Request) => Promise<Response> | Response;
export type Over = {
	health?: object;
	/** What is installed instead of a guarded version. */
	instead?: (guarded: Fn, plain: Fn) => Fn;
	installed?: (slot: string) => Promise<void> | void;
	/** Whether Neon sends this call to the copy it remembers. */
	remembered?: (call: number) => boolean;
	/** The same for the public name, while the API replaces a door there. */
	oldDoor?: (call: number) => boolean;
};

export function memoryNeon(db: Pool, publicApi: string, env: 'next' | 'live') {
	const functions = new Map<string, Fn>();
	const log: string[] = [];
	const parts: DoorParts = { code: 'door code', services: 'schedule' };
	const branch = new URL(publicApi).hostname.split('-api.')[0];
	let waited = 0;
	let skew = 0;
	const clock = () => Date.now() + skew;
	const request = async (r: Request): Promise<Response> => {
		const slot = new URL(r.url).hostname.split('.')[0].replace(branch + '-', '');
		const fn = functions.get(slot);
		const answer = fn ? await fn(r) : Response.json({ error: 'not_found' }, { status: 404 });
		const to = answer.headers.get('location');
		if (!to || r.redirect === 'manual') return answer;
		if (r.redirect === 'error') throw Error('unexpected redirect');
		return request(new Request(to, { headers: r.headers }));
	};
	const api =
		(commit: string, bundle: string, health = {}): Fn =>
		(r) =>
			new URL(r.url).pathname === '/health'
				? Response.json({ ok: true, ready: true, env, commit, bundle, ...health })
				: Response.json({ error: 'not_found' }, { status: 404 });
	const front: Front = {
		open: () => ({ query: db.query.bind(db), end: async () => {} }) as never,
		build: async () => ({ ...parts }),
		request,
		clock: { now: () => waited, sleep: async (ms) => void (waited += ms) }
	};
	/** What the pinned CLI does with the policy in this workspace. */
	async function install(
		work: string,
		vars: Record<string, string>,
		doorKeyOf: (secret: string) => string,
		over: Over = {}
	) {
		const { f, t } = evaluate(work, vars);
		const [[slot, { source, env: given }], ...more] = Object.entries(f);
		expect(more).toEqual([]);
		const commit = given.MAIA_COMMIT?.value ?? '';
		const bundle = given.MAIA_BUNDLE?.value ?? '';
		log.push(`${commit[0] ?? 'door'} installs ${slot} from ${source}, ${t.length} schedules`);
		if (source === './dist/door') {
			expect([slot, ...Object.keys(given).sort()]).toEqual(['api', 'MAIA_DOOR', 'MAIA_DOOR_KEY']);
			functions.set(
				'api',
				createDoor({
					key: given.MAIA_DOOR_KEY.value!,
					door: given.MAIA_DOOR.value!,
					origin: publicApi,
					address: (s) => publicApi.replace('-api.', `-${s}.`),
					read: () => readActive(db),
					send: (url, call) => request(new Request(url, { ...call, redirect: 'manual' })),
					now: clock,
					pause: async () => {}
				})
			);
			return;
		}
		const plain = api(commit, bundle, over.health);
		if (slot === 'api') {
			expect(given.MAIA_SLOT).toBeUndefined();
			const door = functions.get('api')!;
			let asked = 0;
			functions.set('api', (r) => (over.oldDoor?.(++asked) ? door(r) : plain(r)));
			return;
		}
		expect(given.MAIA_SLOT.value).toBe(slot);
		const before = functions.get(slot);
		const key = doorKeyOf(given.NEON_REALTIME_SECRET.value!);
		const guarded = behindDoor(key, { commit, bundle }, plain, clock);
		const now = over.instead?.(guarded, plain) ?? guarded;
		let calls = 0;
		functions.set(slot, (r) => (before && over.remembered?.(++calls) ? before(r) : now(r)));
		await over.installed?.(slot);
	}
	const served = async () => {
		const answer = await request(new Request(publicApi + '/health'));
		return answer.status === 200 ? ((await answer.json()).commit as string)[0] : answer.status;
	};
	functions.set('api', api('0'.repeat(40), '0'.repeat(64)));
	return {
		functions,
		log,
		front,
		parts,
		request,
		install,
		served,
		clock,
		/** The door reads the pointer again after a second; its clock is moved, nobody waits. */
		second: () => void (skew += 1_000)
	};
}
