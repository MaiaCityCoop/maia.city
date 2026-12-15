// I-191: the one way out. The transport refuses a host its service does not declare, retries only
// what is safe to repeat, honours a caller's abort, counts what it did, and never logs a key; the
// measure behind G-222 finds every call made around it.
import { on, scannerCount } from './helpers/measure';
import { afterEach, describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { allowed, egress, egressStats, useNetwork } from '../api/services/transport';

const ROOT = resolve(import.meta.dir, '..');
afterEach(() => {
	useNetwork(null);
});

/** A fake network answering with the given statuses in turn; records each request. */
function network(...statuses: number[]) {
	const seen: { url: string; method: string; auth: string | null }[] = [];
	useNetwork(async (url, init) => {
		seen.push({
			url: String(url),
			method: init.method ?? 'GET',
			auth: new Headers(init.headers).get('authorization')
		});
		return new Response('{}', { status: statuses.shift() ?? 200 });
	});
	return seen;
}

describe('egress(): the one way out', () => {
	test('a host the service does not declare is refused before anything is sent', async () => {
		const seen = network();
		await expect(egress('zernio', 'https://evil.example.com/repos')).rejects.toThrow(
			'egress: zernio may not call https://evil.example.com'
		);
		await expect(egress('zernio', 'http://api.zernio.com/x')).rejects.toThrow('may not call');
		expect(seen).toEqual([]);
		expect(allowed('zernio', new URL('https://api.zernio.com/repos/a/b'))).toBe(true);
		expect(allowed('zernio', new URL('https://zernio.invalid/v2/posts'))).toBe(false);
		expect(allowed('polarFiles', new URL('data:application/pdf;base64,JVBERg=='))).toBe(false);
		expect(allowed('web', new URL('https://example.org/a'))).toBe(true);
	});

	test('a GET is retried on a 503 and a 429; the key goes only to the declared host', async () => {
		const seen = network(503, 429, 200);
		const res = await egress('zernio', 'https://api.zernio.com/repos/a/b', {
			headers: { authorization: 'Bearer made-up' }
		});
		expect(res.status).toBe(200);
		expect(seen.map((s) => [s.url, s.auth])).toEqual([
			['https://api.zernio.com/repos/a/b', 'Bearer made-up'],
			['https://api.zernio.com/repos/a/b', 'Bearer made-up'],
			['https://api.zernio.com/repos/a/b', 'Bearer made-up']
		]);
	});

	test('a write is sent once, unless it carries an Idempotency-Key', async () => {
		let seen = network(503, 200);
		expect(
			(await egress('zernio', 'https://api.zernio.com/v2/posts', { method: 'POST' })).status
		).toBe(503);
		expect(seen.length).toBe(1);
		seen = network(503, 200);
		const res = await egress('zernio', 'https://api.zernio.com/v2/posts', {
			method: 'POST',
			headers: { 'Idempotency-Key': 'post-1' }
		});
		expect(res.status).toBe(200);
		expect(seen.length).toBe(2);
	});

	test("a caller's abort ends the call, and the attempt is counted as failed", async () => {
		useNetwork(
			(_, init) =>
				new Promise((_, reject) =>
					init.signal?.addEventListener('abort', () => reject(init.signal?.reason))
				)
		);
		const before = egressStats().supadata?.failures ?? 0;
		const stop = new AbortController();
		const call = egress('supadata', 'https://api.supadata.ai/v1/transcript', {
			signal: stop.signal
		});
		stop.abort(new Error('stopped by the caller'));
		await expect(call).rejects.toThrow('stopped by the caller');
		expect(egressStats().supadata.failures).toBe(before + 1);
	});

	test('nothing it does writes a request to the log', async () => {
		network(500);
		const logged: unknown[] = [];
		const keep = [console.log, console.error, console.warn];
		console.log = console.error = console.warn = (...a: unknown[]) => void logged.push(a);
		try {
			await egress('zernio', 'https://api.zernio.com/x', {
				headers: { authorization: 'Bearer made-up' }
			});
		} finally {
			[console.log, console.error, console.warn] = keep;
		}
		expect(JSON.stringify(logged)).not.toContain('made-up');
	});
});

describe('G-222: every call goes through the transport', () => {
	test('a bare fetch, node http and a WebSocket are found; the transport and a client method are not', () => {
		const dir = mkdtempSync(join(tmpdir(), 'i189-'));
		const files: Record<string, string> = {
			'api/services/transport.ts': 'export const go = () => globalThis.fetch("https://x");\n',
			'api/ai.ts': 'const r = await aci.fetch(url);\n',
			'api/zernio.ts': 'const r = await fetch(url);\n// fetch(url) in a comment is fine\n',
			'api/forge.ts': "import https from 'node:https';\nconst w = new WebSocket(url);\n"
		};
		try {
			for (const [path, text] of Object.entries(files)) {
				mkdirSync(dirname(join(dir, path)), { recursive: true });
				writeFileSync(join(dir, path), text);
			}
			const r = Bun.spawnSync(['bun', join(ROOT, 'gates/arch/egress-outside-gateway.ts')], {
				cwd: dir
			});
			const log = r.stderr.toString();
			expect(scannerCount(r)).toBe(3);
			expect(log).toContain('api/zernio.ts:1 calls fetch around the transport');
			expect(log).toContain('api/forge.ts:1 calls node http');
			expect(log).toContain('api/forge.ts:2 calls WebSocket');
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	test.each([
		['fetch', 'const r = await globalThis.fetch(url);'],
		['node http', 'const r = https.request(url);'],
		['node http', 'const r = http.get(url);']
	])('%s is found in: %s', (what, code) => {
		const r = on({ 'api/zernio.ts': code }, 'egress-outside-gateway');
		expect(r.count).toBe(1);
		expect(r.log).toContain(`api/zernio.ts:1 calls ${what} around the transport`);
	});

	test('this repository has none', () => {
		const r = Bun.spawnSync(['bun', join(ROOT, 'gates/arch/egress-outside-gateway.ts')], {
			cwd: ROOT
		});
		expect(scannerCount(r)).toBe(0);
	});
});
