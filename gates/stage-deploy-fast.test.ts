import { checkAuth } from '../scripts/check-auth';
import { LIVE_API_URL, NEXT_API_URL } from '../api/urls';
import { expect, test } from 'bun:test';
import { readFileSync, statSync } from 'node:fs';
const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
/** The text of one composite or workflow step, from its name to the next step. */
test('the function bundle ships without an inline source map', () => {
	const build = read('scripts/build-fn.ts');
	expect(build).not.toMatch(/sourcemap:\s*(true|'inline'|'both'|'linked'|'external')/);
	// Build it as the deploy does, and look at what would be uploaded.
	const r = Bun.spawnSync(['bun', 'scripts/build-fn.ts'], {
		cwd: new URL('..', import.meta.url).pathname
	});
	expect(r.exitCode, r.stderr.toString()).toBe(0);
	const bundle = new URL('../dist/fn/index.mjs', import.meta.url).pathname;
	expect(statSync(bundle).size).toBeLessThan(15_000_000);
	expect(readFileSync(bundle, 'utf8')).not.toContain('sourceMappingURL=data:');
}, 60_000);

test('both environments reject anonymous operations and require an MCP OAuth challenge', async () => {
	for (const env of ['next', 'live'] as const) {
		const responses = (mcp: number, ops: number, challenge = true) =>
			checkAuth(env, async (url, init) => {
				expect(init.method).toBe('POST');
				expect(init.redirect).toBe('error');
				expect(init.signal).toBeInstanceOf(AbortSignal);
				expect(new URL(url).origin).toBe(env === 'live' ? LIVE_API_URL : NEXT_API_URL);
				if (url.endsWith('/mcp'))
					return new Response(null, {
						status: mcp,
						headers: challenge
							? {
									'www-authenticate':
										'Bearer resource_metadata="/.well-known/oauth-protected-resource"'
								}
							: {}
					});
				expect(url.endsWith('/api/op/intent.list')).toBe(true);
				expect(init.body).toBe('{}');
				return new Response(null, { status: ops });
			});
		await responses(401, 401);
		await expect(responses(200, 401)).rejects.toThrow('/mcp');
		await expect(responses(401, 401, false)).rejects.toThrow('challenge');
		await expect(responses(401, 200)).rejects.toThrow('/api/op');
		await expect(
			checkAuth(env, async () => {
				throw Error('offline');
			})
		).rejects.toThrow('offline');
	}
});
test('staging and production use a prebuilt archive without another install or build', () => {
	const deploy = read('delivery/deploy-host.ts');
	expect(deploy).toContain("api.bundler!=='none'");
	expect(deploy).toContain("copyFileSync(join(plan.root, 'dist/fn/index.mjs')");
	expect(deploy).not.toMatch(/['"](?:install|build:fn|build:api)['"]/);
	expect(deploy).toContain("'--no-env-pull'");
	expect(read('.github/actions/snapshot-runner/action.yml')).toContain(
		'bun install --frozen-lockfile --ignore-scripts'
	);
});
