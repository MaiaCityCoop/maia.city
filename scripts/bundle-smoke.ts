// Loads the exact bundle we deploy (dist/fn, from bun run build:fn) in Node,
// as the account system (live) and as an environment (next), and sends a request.
// Catches load-time crashes that typecheck and Bun-based tests can't see.
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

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
			// I-382: live refuses to start without the keys it would otherwise fake (made up here).
			ZERNIO_API_KEY: 'bundle-smoke-made-up',
			POSTMARK_SERVER_TOKEN: 'bundle-smoke-made-up'
		}
	});
}
