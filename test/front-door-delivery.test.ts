// I-461: a delivery through the front door, against a Neon played in memory: what it installs, in
// which order, and what people get while it runs or after it breaks. The real door, guard, pointer
// and policy; only Neon's CLI and the network are stand-ins.
import { afterAll, beforeEach, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { behindDoor, doorKey, keyId } from '../api/door';
import { NEXT_API_URL } from '../api/urls';
import { policySource } from '../delivery/deploy-host';
import { buildDoor, deployBehindDoor, frontOf } from '../delivery/front-door';
import { readActive, undoSwitch } from '../delivery/pointer';
import { useLocal } from './helpers/local';
import { evaluate, memoryNeon, type Over } from './helpers/memory-neon';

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

function neon() {
	const city = memoryNeon(ctx.db.pool, NEXT_API_URL, 'next');
	let secret = realtime;
	const keyOf = (from: string) => doorKey(from, 'next');
	let n = 0;
	const deliver = (
		c: string,
		snapshot: string,
		over: Over & { confirm?: () => Promise<void> } = {}
	) => {
		const work = join(scratch, String(++n) + c);
		mkdirSync(join(work, 'api'), { recursive: true });
		copyFileSync(join(root, 'neon.ts'), join(work, 'policy.ts'));
		copyFileSync(join(root, 'api/jobs.ts'), join(work, 'api/jobs.ts'));
		const own = release(c, snapshot);
		const vars = {
			NEON_REALTIME_SECRET: secret,
			MAIA_COMMIT: own.candidate,
			MAIA_BUNDLE: own.bundle
		};
		const deploy = (more: Record<string, string> = {}) =>
			city.install(work, { ...vars, ...more }, keyOf, over);
		return deployBehindDoor(
			{
				env: 'next',
				release: own,
				root,
				work,
				database: '',
				realtime: secret,
				signal: new AbortController().signal,
				policy: (slot) => policySource(false, slot),
				deploy,
				confirm: over.confirm ?? (async () => void city.log.push(c + ' confirmed')),
				spent: () => {}
			},
			city.front
		);
	};
	return { ...city, deliver, rotate: () => void (secret += '-rotated') };
}
beforeEach(async () => {
	await sql('delete from delivery.front_door');
	await sql('insert into delivery.front_door default values');
});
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
		'door installs api from ./dist/door, 1 schedules'
	]);
	await n.deliver('b', '2', { installed: async () => expect(await n.served()).toBe('a') });
	n.second();
	expect(await n.served()).toBe('b');
	await n.deliver('c', '3');
	n.second();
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
	n.second();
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
	n.second();
	expect(await n.served()).toBe('a');
	await n.deliver('b', '2');
	n.second();
	expect(await n.served()).toBe('b');
});

test('a version that answers without a proof, unmarked or by redirect is never switched on', async () => {
	const n = neon();
	await n.deliver('a', '1');
	const unmarked =
		(guarded: (r: Request) => unknown) =>
		async (r: Request): Promise<Response> => {
			const answer = (await guarded(r)) as Response;
			const headers = new Headers(answer.headers);
			headers.delete('x-maia-door-answered');
			return new Response(answer.body, { status: answer.status, headers });
		};
	const elsewhere = NEXT_API_URL.replace('-api.', '-other.') + '/health?ready=1';
	const bad: NonNullable<Over['instead']>[] = [
		(_, plain) => plain, // no guard at all
		(guarded, plain) => (r) => (r.headers.has('x-maia-door') ? guarded(r) : plain(r)),
		(guarded) => unmarked(guarded),
		// It says that it refuses, and answers all the same.
		(guarded) => (r) =>
			r.headers.has('x-maia-door')
				? guarded(r)
				: new Response('ran', { headers: { 'x-maia-door-refused': '1' } }),
		// It refuses, but its refusal does not say that nothing ran.
		(guarded) => (r) =>
			r.headers.has('x-maia-door') ? guarded(r) : new Response(null, { status: 421 }),
		(guarded) => {
			n.functions.set('other', guarded);
			return () => new Response(null, { status: 302, headers: { location: elsewhere } });
		}
	];
	for (const [i, instead] of bad.entries())
		await expect(n.deliver('b', '2', { instead }).then(() => `switched on ${i}`)).rejects.toThrow(
			'Waited too long'
		);
	n.second();
	expect(await n.served()).toBe('a');
});

test('a changed schedule or code installs the door again, nothing else does', async () => {
	const n = neon();
	await n.deliver('a', '1');
	const doors = () => n.log.filter((l) => l.startsWith('door')).length;
	expect(doors()).toBe(1);
	await n.deliver('b', '2');
	expect(doors()).toBe(1);
	n.parts.services = 'another schedule';
	await n.deliver('c', '3');
	expect(doors()).toBe(2);
	n.parts.code = 'another door';
	await n.deliver('d', '4');
	expect(doors()).toBe(3);
	n.second();
	expect(await n.served()).toBe('d');
	// The real parts follow the job table.
	const other = mkdtempSync(join(scratch, 'jobs-'));
	mkdirSync(join(other, 'api'));
	copyFileSync(join(root, 'neon.ts'), join(other, 'neon.ts'));
	const jobs = readFileSync(join(root, 'api/jobs.ts'), 'utf8');
	writeFileSync(join(other, 'api/jobs.ts'), jobs.replace("'* * * * *'", "'*/2 * * * *'"));
	const policy = (await import(join(other, 'neon.ts'))).default;
	const { functions: _, ...services } = policy;
	expect(JSON.stringify(services)).not.toBe((await buildDoor(root)).services);
});

test('a rotated secret leaves no gap, and the version before it cannot come back', async () => {
	const n = neon();
	await n.deliver('a', '1');
	await n.deliver('b', '2');
	n.rotate();
	const seen = new Set<unknown>();
	const look = async () => {
		n.second();
		seen.add(await n.served());
	};
	await n.deliver('c', '3', { installed: look, confirm: look });
	await look();
	expect([...seen]).toEqual(['c']); // b until then, c from its first step on, never an error
	expect(n.log.slice(-3)).toEqual([
		'c installs api from ./dist/fn, 1 schedules',
		'c installs apia from ./dist/fn, 0 schedules',
		'door installs api from ./dist/door, 1 schedules'
	]);
	const { generation } = (await readActive(ctx.db.pool))!;
	await expect(undoSwitch(ctx.db.pool, generation)).rejects.toThrow('Nothing to undo');
	await n.deliver('d', '4');
	n.second();
	expect(await n.served()).toBe('d');
	expect(n.log.filter((l) => l.startsWith('door'))).toHaveLength(2);
});

test('the old door is waited out, also when it serves this very release', async () => {
	const n = neon();
	await n.deliver('a', '1');
	n.rotate();
	let asked = 0;
	let installedAt = 0;
	// Neon goes on sending calls to the old door, whose active version is the one delivered again.
	await n.deliver('a', '1', {
		oldDoor: (call) => (asked = call) <= 30,
		installed: () => void (installedAt = asked)
	});
	expect(installedAt).toBeGreaterThan(30);
	n.second();
	expect(await n.served()).toBe('a');
});

test('a public address that does not answer is repaired by the next delivery', async () => {
	const n = neon();
	await n.deliver('a', '1');
	n.functions.set('api', () => new Response('bad gateway', { status: 502 }));
	await n.deliver('b', '2');
	n.second();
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
	expect(switchedAt).toBe(86); // asked twice each time, with and without a proof
	n.second();
	expect(await n.served()).toBe('c');
});

test('two deliveries at once: the one that was overtaken is red and changes nothing', async () => {
	const n = neon();
	await n.deliver('a', '1');
	// c starts while b is installed but not yet switched on, and overwrites the same name.
	await expect(
		n.deliver('b', '2', { confirm: async () => void (await n.deliver('c', '3')) })
	).rejects.toThrow('Another delivery');
	n.second();
	expect(await n.served()).toBe('c');
	// b's installation arrives late and lands on the active name: no answer, never b.
	const { slot } = (await readActive(ctx.db.pool))!;
	n.functions.set(
		slot,
		behindDoor(
			key,
			{ commit: hex('b', 40), bundle: hex('b') },
			() => new Response('b ran'),
			n.clock
		)
	);
	expect(await n.served()).toBe(503);
});

test('a lost reply after the switch is repaired by delivering the same release again', async () => {
	const n = neon();
	await n.deliver('a', '1');
	await n.deliver('b', '2');
	await n.deliver('b', '2');
	n.second();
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
	const { code, services } = await buildDoor(root);
	expect(await buildDoor(root)).toEqual({ code, services });
	expect(JSON.parse(services).triggers.actors).toMatchObject({
		function: 'api',
		cron: '* * * * *'
	});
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
	).toEqual([503, { door: sha, key: keyId(key), active: null }]);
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
	// A version that does not know what it is cannot refuse anything, so it does not start.
	for (const name of ['MAIA_COMMIT', 'MAIA_BUNDLE']) {
		const r = Bun.spawnSync(['node', '--input-type=module', '-e', asked(fn, ask)], {
			env: { ...settings, MAIA_SLOT: 'apia', [name]: '' }
		});
		expect(r.exitCode).not.toBe(0);
		expect(r.stderr.toString()).toContain('a version must know what it is');
	}
	expect(run(asked(fn, ask), {})[0]).toEqual([200, hex('a', 40)]);
	expect(readFileSync(door, 'utf8')).not.toContain('sourceMappingURL');
}, 60_000);
