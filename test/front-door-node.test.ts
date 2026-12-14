// I-461: the hop over real sockets in Node, which runs it on Neon: its fetch unpacks, buffers and
// aborts in its own way. Long bodies and streams pass without being held, and nothing is repacked.
import { expect, test } from 'bun:test';
import { build } from 'esbuild';
import { resolve } from 'node:path';

const harness = `
import http from 'node:http';
import { Readable } from 'node:stream';
import { gzipSync } from 'node:zlib';
import { behindDoor, doorKey } from './api/door';
import { createDoor } from './delivery/door';

const serve = (handle) => new Promise((done) => {
	const server = http.createServer(async (req, res) => {
		const gone = new AbortController();
		res.on('close', () => res.writableFinished || gone.abort());
		const body = ['GET', 'HEAD'].includes(req.method) ? undefined : Readable.toWeb(req);
		const answer = await handle(new Request('http://' + req.headers.host + req.url, {
			method: req.method, headers: req.headers, body, duplex: 'half', signal: gone.signal
		}));
		res.writeHead(answer.status, [...answer.headers].flat());
		if (!answer.body) return res.end();
		Readable.fromWeb(answer.body).on('error', () => res.destroy()).pipe(res);
	});
	server.listen(0, '127.0.0.1', () => done('http://127.0.0.1:' + server.address().port));
});
const key = doorKey('synthetic', 'next');
const own = { commit: 'a'.repeat(40), bundle: 'a'.repeat(64) };
let left = false;
const version = await serve(behindDoor(key, own, async (r) => {
	const { pathname } = new URL(r.url);
	if (pathname === '/size') {
		let size = 0, parts = 0;
		for await (const part of r.body) { size += part.length; parts++; }
		return Response.json({ size, parts, url: r.url, length: r.headers.get('content-length') });
	}
	if (pathname === '/packed') return new Response(gzipSync('unpacked once'), { headers: { 'content-encoding': 'gzip' } });
	if (pathname === '/headers') return Response.json([...r.headers]);
	if (pathname === '/api/auth/oauth2/authorize')
		return r.headers.get('sec-fetch-mode') === 'cors' ? Response.json({ redirect: true }) : new Response(null, { status: 302, headers: { location: 'https://maia.city/login/' } });
	if (pathname === '/stream') {
		r.signal.addEventListener('abort', () => (left = true));
		return new Response(new ReadableStream({ start: (out) => out.enqueue(new TextEncoder().encode('first')), cancel: () => { left = true; } }));
	}
	return new Response(null, { status: 404 });
}));
const origin = 'https://public.invalid';
const door = await serve(createDoor({
	key, door: 'd', origin, address: () => version,
	read: async () => ({ slot: 'apia', generation: '1', ...own })
}));
const out = {};
const big = 20 * 1024 * 1024;
const chunk = new Uint8Array(1024 * 1024);
let sent = 0;
const body = new ReadableStream({ pull(c) { if (sent >= big) return c.close(); sent += chunk.length; c.enqueue(chunk); } });
const r = await fetch(door + '/size?x=1', { method: 'POST', body, duplex: 'half' });
const { parts, ...rest } = await r.json();
out.long = { ...rest, streamed: parts > 1 };
out.short = (await (await fetch(door + '/size', { method: 'POST', body: 'abc' })).json()).size;
out.packed = await (await fetch(door + '/packed')).text();
out.missing = (await fetch(door + '/none')).status;
// Raw, because fetch itself would change what it sends.
const raw = (path, headers, method = 'GET') => new Promise((done) => http.request(door + path, { method, headers }, async (res) => {
	let text = '';
	for await (const part of res) text += part;
	done({ status: res.statusCode, headers: res.headers, text });
}).end());
const given = JSON.parse(process.env.HEADERS);
const got = new Map(JSON.parse((await raw('/headers', given)).text));
for (const own of ['host', 'connection']) got.delete(own);
out.headers = Object.fromEntries([...got].sort());
const none = new Map(JSON.parse((await raw('/headers', {})).text));
for (const own of ['host', 'connection']) none.delete(own);
out.added = [...none.keys()];
const signIn = await raw('/api/auth/oauth2/authorize', { 'sec-fetch-mode': 'navigate' });
out.signIn = [signIn.status, signIn.headers.location];
const zipped = await raw('/packed', { 'accept-encoding': 'gzip' });
out.zipped = zipped.headers['content-encoding'];
const leave = new AbortController();
const stream = await fetch(door + '/stream', { signal: leave.signal });
out.first = new TextDecoder().decode((await stream.body.getReader().read()).value);
leave.abort();
for (let i = 0; i < 100 && !left; i++) await new Promise((d) => setTimeout(d, 20));
out.left = left;
console.log(JSON.stringify(out));
process.exit(0);
`;

// Every header the API, Better Auth, the OAuth provider, MCP and the webhooks read, and the ones a
// browser's fetch owns. An accept nobody sent must not appear either.
const HEADERS: Record<string, string> = Object.fromEntries(
	`accept accept-encoding accept-language authorization cache-control content-type cookie dnt dpop
	if-modified-since if-none-match last-event-id mcp-protocol-version mcp-session-id origin pragma
	priority range referer sec-ch-ua sec-fetch-dest sec-fetch-mode sec-fetch-site sec-fetch-user
	stripe-signature svix-id user-agent webhook-id webhook-signature webhook-timestamp
	x-auth-cookies x-captcha-response x-forwarded-for x-forwarded-host x-forwarded-proto
	x-github-delivery x-github-event x-hub-signature-256 x-maia-proof x-neon-trigger-invocation-id
	x-real-ip x-skip-oauth-proxy x-zernio-signature`
		.split(/\s+/)
		.map((name) => [name, 'as sent: ' + name])
);
Object.assign(HEADERS, { 'accept-encoding': 'zstd', 'sec-fetch-mode': 'navigate' });

test('headers, sign-in, long bodies, packed answers, streams and a caller that leaves', async () => {
	const { outputFiles } = await build({
		stdin: { contents: harness, resolveDir: resolve(import.meta.dir, '..'), loader: 'ts' },
		bundle: true,
		write: false,
		format: 'esm',
		platform: 'node',
		target: 'node24'
	});
	const run = Bun.spawn(['node', '--input-type=module', '-'], {
		stdin: new Blob([outputFiles[0].text]),
		env: { ...process.env, HEADERS: JSON.stringify(HEADERS) },
		stdout: 'pipe',
		stderr: 'pipe'
	});
	const [said, failed, code] = await Promise.all([
		new Response(run.stdout).text(),
		new Response(run.stderr).text(),
		run.exited
	]);
	expect(code, failed).toBe(0);
	expect(JSON.parse(said)).toEqual({
		long: {
			size: 20 * 1024 * 1024,
			url: 'https://public.invalid/size?x=1',
			length: null,
			streamed: true
		},
		short: 3,
		packed: 'unpacked once',
		missing: 404,
		headers: HEADERS,
		added: [],
		signIn: [302, 'https://maia.city/login/'],
		zipped: 'gzip',
		first: 'first',
		left: true
	});
}, 60_000);
