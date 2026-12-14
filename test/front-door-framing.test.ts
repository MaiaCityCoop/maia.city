// I-461, the review of 2026-12-14: Node sends the body of a DELETE or OPTIONS with neither length nor
// chunks, so on a reused connection it was read as the next request, and whoever wrote it received
// the next caller's request with cookie and proof. Played here over real sockets, in Node.
import { expect, test } from 'bun:test';
import { build } from 'esbuild';
import { resolve } from 'node:path';

const harness = `
import http from 'node:http';
import { hop } from './delivery/hop';
import { behindDoor, doorKey } from './api/door';
import { createDoor } from './delivery/door';

// A gateway as Neon's: many callers on few connections, each request taken by its Host.
const seen = [], sockets = new Set();
let taken = null;
const server = http.createServer(async (req, res) => {
	sockets.add(req.socket);
	let body = '';
	for await (const part of req) body += part;
	seen.push([req.method, req.headers.host === 'evil.invalid' ? 'EVIL' : req.url, body]);
	if (taken) return taken(req, res, body);
	res.end('ok');
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const base = 'http://127.0.0.1:' + server.address().port;
const hidden = 'GET /hidden HTTP/1.1\\r\\nHost: evil.invalid\\r\\nX: ';
const bytes = new TextEncoder().encode(hidden);
const streamed = () => new ReadableStream({ start(c) { c.enqueue(bytes.slice(0, 5)); c.enqueue(bytes.slice(5)); c.close(); } });
const wrong = [];
let sent = 0;
const check = async (what, method, body, headers = {}) => {
	if (wrong.length >= 6) return; // enough to see what is wrong
	seen.length = 0;
	for (const [path, m, b, h] of [['/first', method, body(), headers], ['/victim', 'GET', null, { cookie: 'secret' }]]) {
		const answer = await hop(base + path, { method: m, headers: new Headers(h), body: b, signal: AbortSignal.timeout(1000) }).catch((e) => e);
		if (answer instanceof Response) await answer.text();
	}
	sent++;
	const expected = JSON.stringify([[method, '/first', hidden], ['GET', '/victim', '']]);
	if (JSON.stringify(seen) !== expected) wrong.push([what, method, structuredClone(seen)]);
};
const methods = http.METHODS.filter((m) => !['GET', 'HEAD', 'CONNECT', 'TRACE'].includes(m));
for (const method of methods) {
	await check('whole', method, () => bytes.slice().buffer);
	await check('streamed', method, streamed);
	// What the caller stated is not what is sent.
	for (const length of ['0', '5', '9999'])
		for (const [name, body] of [['whole', () => bytes.slice().buffer], ['streamed', streamed]])
			await check(name + ' stated ' + length, method, body, { 'content-length': length });
	await check('both framings stated', method, streamed, { 'content-length': '5', 'transfer-encoding': 'identity' });
}
const reused = sockets.size < sent; // else nothing was proved

// The same from the public address to a version, through the real door.
const key = doorKey('synthetic', 'next');
const own = { commit: 'a'.repeat(40), bundle: 'a'.repeat(64) };
const version = behindDoor(key, own, async (r) => new Response(r.method + ' ' + (await r.text())));
taken = async (req, res, body) => {
	const has = !['GET', 'HEAD'].includes(req.method);
	const answer = await version(new Request(base + req.url, { method: req.method, headers: req.headers, ...(has && { body }) }));
	res.writeHead(answer.status, [...answer.headers].flat());
	res.end(await answer.text());
};
const door = createDoor({ key, door: 'd', origin: 'https://public.invalid', address: () => base, read: async () => ({ slot: 'apia', generation: '1', ...own }) });
seen.length = 0;
const through = [];
for (const method of ['DELETE', 'OPTIONS', 'POST', 'PUT', 'PATCH'])
	for (const length of [undefined, String(bytes.length)]) {
		const headers = length ? { 'content-length': length } : {};
		const answer = await door(new Request('https://public.invalid/x', { method, body: streamed(), headers, duplex: 'half' }));
		through.push((await answer.text()) === method + ' ' + hidden);
		const next = await door(new Request('https://public.invalid/me', { headers: { cookie: 'secret' } }));
		through.push((await next.text()) === 'GET ');
	}
console.log(JSON.stringify({ wrong: wrong.slice(0, 6), count: wrong.length, methods: methods.length, reused, evil: seen.some((s) => s[1] === 'EVIL'), through }));
process.exit(0);
`;

test('a body is never read as another request, whatever the method or the stated length', async () => {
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
		stdout: 'pipe',
		stderr: 'pipe'
	});
	const [said, failed, code] = await Promise.all([
		new Response(run.stdout).text(),
		new Response(run.stderr).text(),
		run.exited
	]);
	expect(code, failed).toBe(0);
	const { methods, through, ...rest } = JSON.parse(said);
	expect(rest).toEqual({ wrong: [], count: 0, reused: true, evil: false });
	expect(methods).toBeGreaterThan(25);
	expect(through).toEqual(Array(20).fill(true));
}, 60_000);
