// Loads the exact bundle we deploy (dist/fn, from bun run build:fn) in Node,
// as the account system (live) and as an environment (next), and sends a request.
// Catches load-time crashes that typecheck and Bun-based tests can't see.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';
import { ASSETS } from '../api/engine';
import { blobHash } from '../api/ops/blob-store';
import { retry } from '../api/retry';

const bundle = resolve('dist/fn/index.mjs');
for (const env of ['next', 'live']) {
	const code = `
		const { default: app } = await import(${JSON.stringify(bundle)});
		const res = await app.fetch(new Request('https://smoke.invalid/health'));
		const body = await res.json();
		if (!res.ok || body?.ok !== true || body.env !== '${env}') throw new Error('health ' + res.status + ': ' + JSON.stringify(body));
		console.log('bundle loads as ${env}:', JSON.stringify(body));`;
	execFileSync('node', ['--input-type=module', '-e', code], {
		stdio: 'inherit',
		env: {
			...process.env,
			NEON_BRANCH: env,
			API_URL: 'https://bundle-smoke.invalid',
			DATABASE_URL: 'postgresql://u:p@127.0.0.1:1/db',
			NEON_REALTIME_SECRET: 'nrt_live_1' + 'A'.repeat(43),
			BETTER_AUTH_SECRET: 'bundle-smoke-secret-made-up-for-the-smoke-run-never-used-elsewhere',
			// Live refuses to start without the keys it would otherwise fake (made up here).
			ZERNIO_API_KEY: 'bundle-smoke-made-up',
			POSTMARK_SERVER_TOKEN: 'bundle-smoke-made-up'
		}
	});
}

// The engine's compiler as it runs there: Sabi's real files, in a process of its own on Node, on the
// first documents' game. Another compiler, or another way to run it, would give other bytes.
const GAME = 'e8067f80cf97580112d950a640ae8e76db4d85c27fc4ce01ba1157af1eee1ecf';
const dir = mkdtempSync(join(tmpdir(), 'maia-sabi-'));
try {
	const files = await Promise.all(
		ASSETS.map(async ({ url, sha256 }) => {
			const res = await retry(() => fetch(url), { attempts: 4, baseMs: 2000 });
			const bytes = new Uint8Array(await res.arrayBuffer());
			if (createHash('sha256').update(bytes).digest('hex') !== sha256)
				throw new Error(`${url} answered ${res.status}, and not the pinned file`);
			const file = join(dir, url.split('/').pop()!);
			writeFileSync(file, bytes);
			return file;
		})
	);
	const src = 'engine/starter/chess-game/src';
	const rust = Object.fromEntries(
		readdirSync(src).map((f) => [`src/${f}`, readFileSync(join(src, f), 'utf8')])
	);
	const out = join(dir, 'sabi.mjs');
	await build({
		entryPoints: ['api/engine/sabi.ts'],
		outfile: out,
		bundle: true,
		format: 'esm',
		platform: 'node',
		target: 'node24'
	});
	const code = `
		import { readFileSync, writeFileSync } from 'node:fs';
		const { compile } = await import(${JSON.stringify(out)});
		const files = ${JSON.stringify(files)}.map((f) => [f.split('/').pop(), readFileSync(f)]);
		const { wasm, log } = await compile(${JSON.stringify(rust)}, async () => new Map(files));
		if (!wasm) throw new Error(log);
		writeFileSync(${JSON.stringify(join(dir, 'game.wasm'))}, wasm);`;
	execFileSync('node', ['--input-type=module', '-e', code], { stdio: 'inherit' });
	const got = blobHash(readFileSync(join(dir, 'game.wasm')));
	if (got !== GAME) throw new Error(`the game compiled to ${got}, not ${GAME}`);
	console.log('Sabi compiles the game to the bytes it should');
} finally {
	rmSync(dir, { recursive: true, force: true });
}
