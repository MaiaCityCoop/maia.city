// I-461: the front door in one process: the real door, the real guard of each version and the real
// pointer row. Whatever goes wrong, a caller gets the version the pointer names or no version.
import { beforeEach, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { ANSWERED, behindDoor, doorKey, keyId, PROOF, readProof, signProof } from '../api/door';
import { createDoor, LAST_KNOWN_MS, type Active } from '../delivery/door';
import type { Hop } from '../delivery/hop';
import { claimSlot, readActive, switchTo, undoSwitch } from '../delivery/pointer';
import { useLocal } from './helpers/local';

const { ctx, sql } = useLocal('front-door');
const key = doorKey('synthetic-realtime', 'next');
const origin = 'https://br-test-api.compute.invalid';
const hex = (c: string, n = 64) => c.repeat(n);
const release = (c: string, snapshot: string) => ({
	candidate: hex(c, 40),
	bundle: hex(c),
	snapshot
});
type Serve = Parameters<typeof behindDoor>[2];
const says =
	(text: string): Serve =>
	() =>
		new Response(text);

/** Every installed function by its name, and how often each app really ran. */
function city() {
	const installed = new Map<string, Serve>();
	const ran: string[] = [];
	let time = 0;
	const clock = () => Date.now() + time;
	let offline = false;
	let reads = 0;
	const install = (slot: string, c: string, serve = says(c)) =>
		installed.set(
			slot,
			behindDoor(
				key,
				{ commit: hex(c, 40), bundle: hex(c) },
				(r) => {
					ran.push(c);
					return serve(r);
				},
				clock
			)
		);
	const send = async (url: string, call: Hop) => {
		const slot = new URL(url).hostname.split('.')[0].replace('br-test-', '');
		const version = installed.get(slot);
		if (!version) throw Error('no such function');
		return version(new Request(url, call));
	};
	const door = () =>
		createDoor({
			key,
			door: hex('d'),
			origin,
			address: (slot) => `https://br-test-${slot}.compute.invalid`,
			read: async () => {
				reads++;
				if (offline) throw Error('database offline');
				return readActive(ctx.db.pool);
			},
			send,
			now: clock,
			pause: async () => {}
		});
	return {
		install,
		installed,
		ran,
		send,
		door,
		later: (ms: number) => (time += ms),
		database: (up: boolean) => (offline = !up),
		reads: () => reads
	};
}
const ask = (path = '/', init?: RequestInit) => new Request(origin + path, init);
const deliver = async (c: string, snapshot: string) => {
	const claim = crypto.randomUUID();
	const slot = await claimSlot(ctx.db.pool, claim);
	return { slot, go: () => switchTo(ctx.db.pool, claim, release(c, snapshot)) };
};

beforeEach(async () => {
	await sql('delete from delivery.front_door');
	await sql('insert into delivery.front_door default values');
});

test('a switch is seen within a second and an undo goes back once', async () => {
	const c = city();
	const fetch = c.door();
	const said = async () => (await fetch(ask())).text();
	expect((await fetch(ask())).status).toBe(503);
	c.later(1_000);
	const a = await deliver('a', '1');
	c.install(a.slot, 'a');
	expect((await fetch(ask())).status).toBe(503); // installed, not switched on
	await a.go();
	c.later(1_000);
	expect(await said()).toBe('a');
	const b = await deliver('b', '2');
	expect(b.slot).not.toBe(a.slot);
	c.install(b.slot, 'b');
	c.later(1_000);
	expect(await said()).toBe('a');
	const generation = await b.go();
	expect(await said()).toBe('a'); // at most this long
	c.later(1_000);
	expect(await said()).toBe('b');
	expect(await undoSwitch(ctx.db.pool, generation)).toBe(a.slot);
	c.later(1_000);
	expect(await said()).toBe('a');
	await expect(undoSwitch(ctx.db.pool, generation)).rejects.toThrow('Nothing to undo');
	const now = (await readActive(ctx.db.pool))!.generation;
	await expect(undoSwitch(ctx.db.pool, now)).rejects.toThrow('Nothing to undo');
});

test('of two deliveries at once only the later claim switches, and never over the active slot', async () => {
	const first = await deliver('a', '1');
	await first.go();
	const old = await deliver('b', '2');
	const young = await deliver('c', '3');
	expect(young.slot).toBe(old.slot);
	expect(young.slot).not.toBe(first.slot);
	await expect(old.go()).rejects.toThrow('Another delivery');
	expect((await readActive(ctx.db.pool))!.bundle).toBe(hex('a'));
	await young.go();
	await expect(young.go()).rejects.toThrow('Another delivery');
	await expect(old.go()).rejects.toThrow('Another delivery');
	expect((await readActive(ctx.db.pool))!.bundle).toBe(hex('c'));
	// Both claim at the same moment: one of them wins, whole.
	const both = await Promise.all([deliver('e', '4'), deliver('f', '5')]);
	const ended = await Promise.allSettled(both.map((d) => d.go()));
	expect(ended.filter((e) => e.status === 'fulfilled')).toHaveLength(1);
});

test('a crash before the switch changes nothing, and what it overwrote cannot come back', async () => {
	const c = city();
	const fetch = c.door();
	const a = await deliver('a', '1');
	c.install(a.slot, 'a');
	await a.go();
	const b = await deliver('b', '2');
	c.install(b.slot, 'b');
	const generation = await b.go();
	const crashed = await deliver('x', '3');
	expect(crashed.slot).toBe(a.slot);
	c.install(crashed.slot, 'x'); // half installed, then the job died
	expect(await (await fetch(ask())).text()).toBe('b');
	await expect(undoSwitch(ctx.db.pool, generation)).rejects.toThrow('Nothing to undo');
	const next = await deliver('e', '4');
	expect(next.slot).toBe(crashed.slot);
	expect(c.ran).not.toContain('x');
});

test('an undo takes the slot away from a delivery that meant to overwrite it', async () => {
	const a = await deliver('a', '1');
	await a.go();
	const b = await deliver('b', '2');
	await b.go();
	await sql(
		"update delivery.front_door set claim=gen_random_uuid(),claimed='apia',claimed_at=now()"
	);
	const { generation } = (await readActive(ctx.db.pool))!;
	expect(await undoSwitch(ctx.db.pool, generation)).toBe(a.slot);
	expect(await sql('select claim,claimed from delivery.front_door')).toEqual([
		{ claim: null, claimed: null }
	]);
});

test('no undo over a migration, also when the delivery that ran it had crashed', async () => {
	await (await deliver('a', '1')).go();
	await sql("insert into schema_migrations(scope,version) values('env','synthetic_front_door')");
	try {
		await deliver('b', '2'); // migrated, crashed
		const generation = await (await deliver('b', '2')).go(); // nothing left to migrate
		await expect(undoSwitch(ctx.db.pool, generation)).rejects.toThrow('Nothing to undo');
	} finally {
		await sql("delete from schema_migrations where version='synthetic_front_door'");
	}
});

test('a stale pointer never shows another version, and an unreadable one ends after a minute', async () => {
	const c = city();
	const fetch = c.door();
	const a = await deliver('a', '1');
	c.install(a.slot, 'a');
	await a.go();
	expect(await (await fetch(ask())).text()).toBe('a');
	c.database(false);
	c.later(30_000);
	expect(await (await fetch(ask())).text()).toBe('a');
	// Two deliveries later the name this door still knows holds something else.
	c.install(a.slot, 'x');
	expect((await fetch(ask())).status).toBe(503);
	expect(c.ran).not.toContain('x');
	c.install(a.slot, 'a');
	c.later(LAST_KNOWN_MS);
	expect((await fetch(ask())).status).toBe(503);
	expect((await c.door()(ask())).status).toBe(503); // a fresh door knows nothing
	c.database(true);
	c.later(1_000);
	expect(await (await fetch(ask())).text()).toBe('a');
});

test('an unreadable pointer is asked for once a second, not by every caller', async () => {
	const c = city();
	const fetch = c.door();
	c.database(false);
	await Promise.all(Array.from({ length: 50 }, () => fetch(ask())));
	expect(c.reads()).toBe(1);
	c.later(1_000);
	await Promise.all(Array.from({ length: 50 }, () => fetch(ask())));
	expect(c.reads()).toBe(2);
});

test('an old copy Neon still remembers runs nothing, and the request is sent again', async () => {
	const c = city();
	const a = await deliver('a', '1');
	await a.go();
	c.install(a.slot, 'x');
	const stale = c.installed.get(a.slot)!;
	c.install(a.slot, 'a', async (r) => new Response('a got ' + (await r.text())));
	const right = c.installed.get(a.slot)!;
	let seen = 0;
	c.installed.set(a.slot, (r) => (++seen < 3 ? stale(r) : right(r)));
	const body = 'x'.repeat(100);
	const post = (init: RequestInit) => c.door()(ask('/api/op/x', { method: 'POST', ...init }));
	const kept = await post({ body, headers: { 'content-length': '100' } });
	expect(await kept.text()).toBe('a got ' + body);
	expect(c.ran).toEqual(['a']);
	// A long body cannot be sent twice: no answer is better than half of one.
	seen = 0;
	const long = await post({ body, headers: { 'content-length': String(2 * 1024 * 1024) } });
	expect(long.status).toBe(503);
	expect(c.ran).toEqual(['a']);
});

test('a call that may have run is never sent twice', async () => {
	const c = city();
	const a = await deliver('a', '1');
	await a.go();
	let sent = 0;
	c.installed.set(a.slot, () => {
		sent++;
		throw Error('connection lost');
	});
	expect((await c.door()(ask('/x', { method: 'POST' }))).status).toBe(502);
	expect(sent).toBe(1);
	// Something that is not a version behind the door answers under its name.
	for (const status of [200, 404, 421, 500]) {
		c.installed.set(a.slot, () => new Response('not ours', { status }));
		const answer = await c.door()(ask());
		expect([answer.status, await answer.text()]).not.toContain('not ours');
		expect(answer.status).toBe(502);
	}
});

test('an answer of another version under this name is not passed on', async () => {
	const c = city();
	const a = await deliver('a', '1');
	await a.go();
	c.installed.set(a.slot, () => new Response('b', { headers: { [ANSWERED]: hex('b') } }));
	const answer = await c.door()(ask());
	expect([answer.status, await answer.text()]).toEqual([502, '{"error":"version_unreachable"}']);
});

test('nobody reaches a version around the door, with a forged, copied, old or foreign proof', async () => {
	const c = city();
	c.install('apia', 'a');
	const version = c.installed.get('apia')!;
	const url = 'https://br-test-apia.compute.invalid/api/me';
	const proof = {
		at: Date.now(),
		method: 'GET',
		path: '/api/me',
		origin,
		commit: hex('a', 40),
		bundle: hex('a'),
		forwarded: {
			'x-forwarded-for': null,
			'x-forwarded-host': null,
			'x-forwarded-proto': null,
			'x-real-ip': null,
			forwarded: null
		}
	};
	const status = async (value?: string, init: RequestInit = {}, at = url) =>
		(
			await version(
				new Request(at, { ...init, headers: value === undefined ? {} : { [PROOF]: value } })
			)
		).status;
	const good = signProof(key, proof);
	expect(await status(good)).toBe(200);
	const [body, mark] = good.split('.');
	const forged = Buffer.from(JSON.stringify({ ...proof, path: '/api/op/x' })).toString('base64url');
	for (const bad of [
		undefined,
		'',
		'.',
		'x',
		body,
		body + '.',
		forged + '.' + mark,
		good + '.x',
		body + '.' + mark.slice(0, -1) + (mark.endsWith('A') ? 'B' : 'A'),
		signProof(doorKey('synthetic-realtime', 'live'), proof),
		signProof(doorKey('another', 'next'), proof),
		signProof(key, { ...proof, at: proof.at - 31_000 }),
		signProof(key, { ...proof, at: proof.at + 31_000 }),
		signProof(key, { ...proof, commit: hex('b', 40) }),
		signProof(key, { ...proof, bundle: hex('b') })
	])
		expect([bad, await status(bad)]).toEqual([bad, 421]);
	expect(await status(good, { method: 'DELETE' })).toBe(421);
	expect(await status(good, {}, url + '?as=admin')).toBe(421);
	expect(c.ran).toEqual(['a']);
});

test('a caller cannot pass a proof or its own address off through the door', async () => {
	const c = city();
	const a = await deliver('a', '1');
	const seen: Request[] = [];
	c.install(a.slot, 'a', (r) => {
		seen.push(r);
		return new Response('ok');
	});
	await a.go();
	await c.door()(
		ask('/api/auth/token?x=1', {
			headers: {
				[PROOF]: 'forged',
				[PROOF + '-answered']: 'forged',
				'x-forwarded-for': '203.0.113.7, 10.0.0.1',
				authorization: 'Bearer t',
				connection: 'keep-alive, x-secret-hop',
				'x-secret-hop': '1'
			}
		})
	);
	const [request] = seen;
	expect(request.url).toBe(origin + '/api/auth/token?x=1'); // the public address
	expect(request.headers.get('x-forwarded-for')).toBe('203.0.113.7, 10.0.0.1');
	expect(request.headers.get('authorization')).toBe('Bearer t');
	expect([...request.headers.keys()].filter((k) => k.startsWith(PROOF))).toEqual([]);
	expect(request.headers.get('x-secret-hop')).toBeNull();
	// What the hop itself adds is not the caller's address.
	const sent = c.send;
	const gateway = createDoor({
		key,
		door: hex('d'),
		origin,
		address: (slot) => `https://br-test-${slot}.compute.invalid`,
		read: () => readActive(ctx.db.pool),
		send: (url, init) => {
			const headers = new Headers(init.headers);
			headers.set('x-forwarded-for', '10.9.9.9');
			return sent(url, { ...init, headers });
		}
	});
	await gateway(ask('/', { headers: { 'x-forwarded-for': '203.0.113.8' } }));
	await gateway(ask('/'));
	expect(seen.slice(1).map((r) => r.headers.get('x-forwarded-for'))).toEqual(['203.0.113.8', null]);
});

test("Neon's mark on its schedule calls reaches the version, and only through the door", async () => {
	const TRIGGER = 'x-neon-trigger-invocation-id';
	const c = city();
	const a = await deliver('a', '1');
	const seen: (string | null)[] = [];
	c.install(a.slot, 'a', (r) => {
		seen.push(r.headers.get(TRIGGER));
		return new Response('ok');
	});
	await a.go();
	// Neon strips the header on every public address, so on the second hop too, or somebody sets it.
	let between: string | null = null;
	const fetch = createDoor({
		key,
		door: hex('d'),
		origin,
		address: (slot) => `https://br-test-${slot}.compute.invalid`,
		read: () => readActive(ctx.db.pool),
		send: (url, init) => {
			const headers = new Headers(init.headers);
			headers.delete(TRIGGER);
			if (between) headers.set(TRIGGER, between);
			return c.send(url, { ...init, headers });
		}
	});
	await fetch(ask('/jobs/actors', { method: 'POST', headers: { [TRIGGER]: 'from-neon' } }));
	between = 'forged';
	await fetch(ask('/jobs/actors', { method: 'POST' }));
	await fetch(ask('/jobs/actors', { method: 'POST', headers: { [TRIGGER]: 'from-neon' } }));
	expect(seen).toEqual(['from-neon', null, 'from-neon']);
	// Around the door it starts nothing at all.
	const direct = new Request(`https://br-test-${a.slot}.compute.invalid/jobs/actors`, {
		method: 'POST',
		headers: { [TRIGGER]: 'forged' }
	});
	expect((await c.installed.get(a.slot)!(direct)).status).toBe(421);
	expect(seen).toHaveLength(3);
});

test('an older door and an older version still understand a newer one', async () => {
	const c = city();
	const seen: Request[] = [];
	c.install('apia', 'a', (r) => {
		seen.push(r);
		return new Response('ok');
	});
	const proof = (forwarded: Record<string, string | null>, more = {}) =>
		signProof(key, {
			at: Date.now(),
			method: 'GET',
			path: '/',
			origin,
			commit: hex('a', 40),
			bundle: hex('a'),
			forwarded,
			...more
		});
	const send = (value: string) =>
		c.installed.get('apia')!(
			new Request('https://br-test-apia.compute.invalid/', {
				headers: { [PROOF]: value, 'x-real-ip': 'the hop', 'x-neon-trigger-invocation-id': 'x' }
			})
		);
	expect((await send(proof({ 'x-forwarded-for': '203.0.113.7' }))).status).toBe(200);
	expect((await send(proof({ 'x-from-the-future': '1' }, { later: true }))).status).toBe(200);
	expect(seen.map((r) => r.headers.get('x-forwarded-for'))).toEqual(['203.0.113.7', null]);
	for (const r of seen)
		for (const name of ['x-real-ip', 'x-neon-trigger-invocation-id', 'x-from-the-future'])
			expect([name, r.headers.get(name)]).toEqual([name, null]);
});

test('redirects, cookies and a stream pass as they are, and leaving ends the call behind', async () => {
	const c = city();
	const a = await deliver('a', '1');
	let ended = false;
	c.install(a.slot, 'a', (r) => {
		const { pathname } = new URL(r.url);
		if (pathname === '/go') {
			const headers = new Headers({ location: 'https://elsewhere.invalid/' });
			headers.append('set-cookie', 'a=1; Path=/');
			headers.append('set-cookie', 'b=2; Path=/');
			return new Response(null, { status: 302, headers });
		}
		if (pathname === '/empty') return new Response(null, { status: 204 });
		return new Response(
			new ReadableStream({
				start: (out) => out.enqueue(new TextEncoder().encode('first')),
				cancel: () => void (ended = true)
			}),
			{ headers: { 'content-type': 'text/event-stream' } }
		);
	});
	await a.go();
	const fetch = c.door();
	const moved = await fetch(ask('/go'));
	expect([moved.status, moved.headers.get('location')]).toEqual([
		302,
		'https://elsewhere.invalid/'
	]);
	expect(moved.headers.getSetCookie()).toEqual(['a=1; Path=/', 'b=2; Path=/']);
	expect((await fetch(ask('/empty'))).status).toBe(204);
	const stream = await fetch(ask('/stream'));
	expect(stream.headers.get('content-type')).toBe('text/event-stream');
	expect([...stream.headers.keys()].filter((k) => k.startsWith(PROOF))).toEqual([]);
	const reader = stream.body!.getReader();
	expect(new TextDecoder().decode((await reader.read()).value)).toBe('first'); // before it ended
	await reader.cancel();
	expect(ended).toBe(true);
});

test('the door tells which door and which version it is, nothing more', async () => {
	const c = city();
	const a = await deliver('a', '1');
	await a.go();
	const answer = await c.door()(ask('/door'));
	const active: Active = {
		slot: a.slot,
		commit: hex('a', 40),
		bundle: hex('a'),
		generation: '1'
	};
	expect(await answer.json()).toEqual({ door: hex('d'), key: keyId(key), active });
});

test('only the pointer module writes the row', () => {
	const files = ['api', 'src', 'scripts', 'delivery'].flatMap((root) =>
		readdirSync(root, { recursive: true, encoding: 'utf8' })
			.filter((f) => /\.(ts|js|svelte)$/.test(f))
			.map((f) => root + '/' + f)
	);
	expect(files.filter((f) => readFileSync(f, 'utf8').includes('front_door'))).toEqual([
		'delivery/pointer.ts'
	]);
});

test('the row itself refuses a half pointer, the public name and a claim on the active slot', async () => {
	await (await deliver('a', '1')).go();
	for (const set of [
		'candidate=null',
		'bundle=null',
		"slot='api'",
		"slot='api-b'",
		'claim=gen_random_uuid(),claimed=slot,claimed_at=now()',
		'one=false'
	])
		await expect(sql('update delivery.front_door set ' + set)).rejects.toThrow();
	await expect(sql('insert into delivery.front_door default values')).rejects.toThrow();
});

test('a proof is read only for the request it was made for', () => {
	const request = new Request(origin + '/a', { headers: { [PROOF]: 'e30.x' } });
	expect(readProof(key, request)).toBeNull();
	expect(() => doorKey('', 'next')).toThrow('Missing');
});
