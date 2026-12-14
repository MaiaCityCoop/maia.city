// I-461: a delivery through the front door, against a Neon played in memory: what it installs, in
// which order, and what people get while it runs or after it breaks. The real door, guard, pointer
// and policy; only Neon's CLI and the network are stand-ins.
import { afterAll, beforeEach, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { behindDoor, doorKey } from '../api/door';
import { NEXT_API_URL } from '../api/urls';
import { policySource } from '../delivery/deploy-host';
import { createDoor } from '../delivery/door';
import { buildDoor, deployBehindDoor, frontOf, type Front } from '../delivery/front-door';
import { readActive, undoSwitch } from '../delivery/pointer';
import { useLocal } from './helpers/local';

const { ctx, sql } = useLocal('front-door-delivery');
const root = resolve(import.meta.dir, '..');
const scratch = mkdtempSync(join(root, 'node_modules', '.front-door-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));
const realtime = 'synthetic-realtime';
const key = doorKey(realtime, 'next');
const hex = (c: string, n = 64) => c.repeat(n);
const release = (c: string, snapshot: string) => ({
	candidate: hex(c, 40),
	bundle: hex(c),
	snapshot
});
const branch = new URL(NEXT_API_URL).hostname.split('-api.')[0];

/** Evaluates the policy in a workspace exactly as the CLI would, with the job's variables. */
function evaluate(work: string, vars: Record<string, string>) {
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
function neon() {
	const functions = new Map<string, Fn>();
	const log: string[] = [];
	let time = 0;
	const request = async (r: Request) => {
		const slot = new URL(r.url).hostname.split('.')[0].replace(branch + '-', '');
		const fn = functions.get(slot);
		return fn ? fn(r) : new Response('no function', { status: 404 });
	};
	const api =
		(commit: string, bundle: string, health = {}): Fn =>
		() =>
			Response.json({ ok: true, ready: true, env: 'next', commit, bundle, ...health });
	functions.set('api', api(hex('0', 40), hex('0')));
	const front: Front = {
		open: () => ({ query: ctx.db.pool.query.bind(ctx.db.pool), end: async () => {} }) as never,
		build: async () => 'door code',
		request,
		clock: { now: () => time, sleep: async (ms) => void (time += ms) }
	};
	let n = 0;
	const deliver = (
		c: string,
		snapshot: string,
		over: {
			health?: object;
			confirm?: () => Promise<void>;
			installed?: (slot: string) => Promise<void> | void;
			/** Whether Neon sends this call to the copy it remembers. */
			remembered?: (call: number) => boolean;
		} = {}
	) => {
		const work = join(scratch, String(++n) + c);
		mkdirSync(join(work, 'api'), { recursive: true });
		copyFileSync(join(root, 'neon.ts'), join(work, 'policy.ts'));
		copyFileSync(join(root, 'api/jobs.ts'), join(work, 'api/jobs.ts'));
		const own = release(c, snapshot);
		const base = {
			NEON_REALTIME_SECRET: realtime,
			MAIA_COMMIT: own.candidate,
			MAIA_BUNDLE: own.bundle
		};
		const deploy = async (vars: Record<string, string> = {}) => {
			const { f, t } = evaluate(work, { ...base, ...vars });
			const [[slot, { source, env }], ...more] = Object.entries(f);
			expect(more).toEqual([]);
			log.push(`${c} installs ${slot} from ${source}, ${t.length} schedules`);
			if (slot === 'api') {
				expect(Object.keys(env).sort()).toEqual(['MAIA_DOOR', 'MAIA_DOOR_KEY']);
				functions.set(
					'api',
					createDoor({
						key: env.MAIA_DOOR_KEY.value!,
						door: env.MAIA_DOOR.value!,
						origin: NEXT_API_URL,
						address: (s) => NEXT_API_URL.replace('-api.', `-${s}.`),
						read: () => readActive(ctx.db.pool),
						send: (url, init) => request(new Request(url, init)),
						now: clock,
						pause: async () => {}
					})
				);
				return;
			}
			expect(env.MAIA_SLOT.value).toBe(slot);
			const { commit, bundle } = { commit: env.MAIA_COMMIT.value!, bundle: env.MAIA_BUNDLE.value! };
			const before = functions.get(slot);
			const now = behindDoor(key, { commit, bundle }, api(commit, bundle, over.health), clock);
			let calls = 0;
			functions.set(slot, (r) => (before && over.remembered?.(++calls) ? before(r) : now(r)));
			await over.installed?.(slot);
		};
		return deployBehindDoor(
			{
				env: 'next',
				release: own,
				root,
				work,
				database: '',
				realtime,
				signal: new AbortController().signal,
				policy: (slot) => policySource(false, slot),
				deploy,
				confirm: over.confirm ?? (async () => void log.push(c + ' confirmed')),
				spent: () => {}
			},
			front
		);
	};
	const served = async () => {
		const answer = await request(new Request(NEXT_API_URL + '/health'));
		return answer.status === 200 ? ((await answer.json()).commit as string)[0] : answer.status;
	};
	return { deliver, served, functions, log, front, request };
}
beforeEach(async () => {
	skew = 0;
	await sql('delete from delivery.front_door');
	await sql('insert into delivery.front_door default values');
});
/** The door reads the pointer again after a second; its clock is moved, nobody waits. */
let skew = 0;
const second = async () => void (skew += 1_000);
const clock = () => Date.now() + skew;

test('the first delivery puts the door in front without a gap, the next ones take turns', async () => {
	const n = neon();
	expect(await n.served()).toBe('0');
	await n.deliver('a', '1', {
		installed: async () => expect(await n.served()).toBe('0')
	});
	expect(await n.served()).toBe('a');
	expect(n.log).toEqual([
		'a installs apia from ./dist/fn, 0 schedules',
		'a confirmed',
		'a installs api from ./dist/door, 1 schedules'
	]);
	await n.deliver('b', '2', { installed: async () => expect(await n.served()).toBe('a') });
	await second();
	expect(await n.served()).toBe('b');
	await n.deliver('c', '3');
	await second();
	expect(await n.served()).toBe('c');
	// The door itself was installed once.
	expect(n.log.slice(3)).toEqual([
		'b installs apib from ./dist/fn, 0 schedules',
		'b confirmed',
		'c installs apia from ./dist/fn, 0 schedules',
		'c confirmed'
	]);
	const { generation } = (await readActive(ctx.db.pool))!;
	expect(await undoSwitch(ctx.db.pool, generation)).toBe('apib');
	await second();
	expect(await n.served()).toBe('b');
});

test('a version that is not ready, not itself or no longer signed is never switched on', async () => {
	const n = neon();
	await n.deliver('a', '1');
	for (const health of [
		{ ready: false },
		{ env: 'live' },
		{ commit: hex('f', 40) },
		{ bundle: hex('f') }
	])
		await expect(n.deliver('b', '2', { health })).rejects.toThrow('Waited too long');
	await expect(
		n.deliver('b', '2', { confirm: () => Promise.reject(Error('withdrawn')) })
	).rejects.toThrow('withdrawn');
	await expect(
		n.deliver('b', '2', { installed: () => Promise.reject(Error('job died')) })
	).rejects.toThrow('job died');
	await second();
	expect(await n.served()).toBe('a');
	await n.deliver('b', '2');
	await second();
	expect(await n.served()).toBe('b');
});

test('a name that Neon remembers the old version under is waited out, not trusted', async () => {
	const n = neon();
	await n.deliver('a', '1');
	await n.deliver('b', '2');
	// First only the old copy answers, then now this one, now that one: four right answers are luck.
	let asked = 0;
	let switchedAt = 0;
	await n.deliver('c', '3', {
		remembered: (call) => {
			asked = call;
			return call <= 40 || (call <= 80 && call % 5 === 0);
		},
		confirm: async () => void (switchedAt = asked)
	});
	expect(switchedAt).toBe(85);
	await second();
	expect(await n.served()).toBe('c');
});

test('two deliveries at once: the one that was overtaken is red and changes nothing', async () => {
	const n = neon();
	await n.deliver('a', '1');
	// c starts while b is installed but not yet switched on, and overwrites the same name.
	await expect(
		n.deliver('b', '2', { confirm: async () => void (await n.deliver('c', '3')) })
	).rejects.toThrow('Another delivery');
	await second();
	expect(await n.served()).toBe('c');
	// b's installation arrives late and lands on the active name: no answer, never b.
	const { slot } = (await readActive(ctx.db.pool))!;
	n.functions.set(
		slot,
		behindDoor(key, { commit: hex('b', 40), bundle: hex('b') }, () => new Response('b ran'), clock)
	);
	expect(await n.served()).toBe(503);
});

test('a lost reply after the switch is repaired by delivering the same release again', async () => {
	const n = neon();
	await n.deliver('a', '1');
	await n.deliver('b', '2');
	await n.deliver('b', '2');
	await second();
	expect(await n.served()).toBe('b');
});

test('deliveries go straight to api until the door is switched on', () => {
	expect([frontOf('next'), frontOf('live')]).toEqual([undefined, undefined]);
});

test('live keeps the keys only its functions hold, under a second name too', () => {
	const work = mkdtempSync(join(scratch, 'live-'));
	mkdirSync(join(work, 'api'));
	copyFileSync(join(root, 'neon.ts'), join(work, 'policy.ts'));
	copyFileSync(join(root, 'api/jobs.ts'), join(work, 'api/jobs.ts'));
	writeFileSync(join(work, 'neon.ts'), policySource(true, 'apib'));
	const { f, t } = evaluate(work, {});
	expect(Object.keys(f)).toEqual(['apib']);
	expect(t).toEqual([]);
	for (const name of ['MAIA_BOT_APP_ID', 'MAIA_BOT_PRIVATE_KEY', 'REDPILL_API_KEY'])
		expect(f.apib.env[name]).toEqual({ required: false, onUndefined: 'skip' } as never);
	expect(policySource(true)).not.toContain('MAIA_SLOT');
});

test('the built door and the built API start in Node, and the API answers only the door', async () => {
	const code = await buildDoor(root);
	expect(await buildDoor(root)).toBe(code);
	expect(code).not.toContain(root);
	const sha = createHash('sha256').update(code).digest('hex');
	const door = join(scratch, 'door.mjs');
	writeFileSync(door, code);
	const build = Bun.spawnSync([process.execPath, 'scripts/build-fn.ts'], { cwd: root });
	expect(build.exitCode, build.stderr.toString()).toBe(0);
	const settings = {
		PATH: process.env.PATH!,
		NEON_BRANCH: 'next',
		NEON_BRANCH_ID: 'br-test',
		NEON_FUNCTION_HOST_SUFFIX: '.compute.invalid',
		DATABASE_URL: 'postgresql://u:p@127.0.0.1:1/db',
		NEON_REALTIME_SECRET: 'nrt_live_1' + 'A'.repeat(43),
		MAIA_COMMIT: hex('a', 40),
		MAIA_BUNDLE: hex('a')
	};
	const run = (source: string, env: Record<string, string>) => {
		const r = Bun.spawnSync(['node', '--input-type=module', '-e', source], {
			env: { ...settings, ...env }
		});
		expect(r.exitCode, r.stderr.toString()).toBe(0);
		return JSON.parse(r.stdout.toString().trim().split('\n').at(-1)!);
	};
	const asked = (file: string, then: string) =>
		`const {default:f}=await import(${JSON.stringify(file)});${then};process.exit(0)`;
	// Without a database a fresh door has no version to send anyone to.
	expect(
		run(
			asked(
				door,
				"const r=await f.fetch(new Request('https://x.invalid/door'));console.log(JSON.stringify([r.status,await r.json()]))"
			),
			{ MAIA_DOOR_KEY: key, MAIA_DOOR: sha }
		)
	).toEqual([503, { door: sha, active: null }]);
	const own = doorKey(settings.NEON_REALTIME_SECRET, 'next');
	const { signProof } = await import('../api/door');
	const none = {
		'x-forwarded-for': null,
		'x-forwarded-host': null,
		'x-forwarded-proto': null,
		'x-real-ip': null,
		forwarded: null
	};
	const proof = signProof(own, {
		at: Date.now(),
		method: 'GET',
		path: '/health',
		origin: 'https://br-test-api.compute.invalid',
		commit: hex('a', 40),
		bundle: hex('a'),
		forwarded: none
	});
	const ask = `const q=h=>f.fetch(new Request('https://br-test-apia.compute.invalid/health',{headers:h})).then(async r=>[r.status,(await r.json()).commit??null]);
 console.log(JSON.stringify([await q({}),await q({'x-maia-door':${JSON.stringify(proof)}})]))`;
	const fn = join(root, 'dist/fn/index.mjs');
	expect(run(asked(fn, ask), { MAIA_SLOT: 'apia' })).toEqual([
		[421, null],
		[200, hex('a', 40)]
	]);
	expect(run(asked(fn, ask), {})[0]).toEqual([200, hex('a', 40)]);
	expect(readFileSync(door, 'utf8')).not.toContain('sourceMappingURL');
}, 60_000);
