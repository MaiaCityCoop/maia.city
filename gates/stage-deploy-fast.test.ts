import { expect, test } from 'bun:test';
import { readFileSync, statSync } from 'node:fs';
const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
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
