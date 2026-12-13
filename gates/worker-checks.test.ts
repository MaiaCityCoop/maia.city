// G (I-270) A worker's local checks are CI's checks. CI's lanes job runs `bun run ci:lanes`, and a
// cloud worker's pre-push step names that same command instead of assembling its own list; the app
// build inside it gets CI's public env (BUILD_ENV), so it no longer fails with env_invalid outside
// CI. A lane whose runtime differs from CI's (the API bundle on Node 24) says so by name.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { BUILD_ENV, lane, LANES, lanesFor, runtimeNote } from '../scripts/ci-lanes';

const yaml = (p: string) => Bun.YAML.parse(readFileSync(p, 'utf8')) as any;

test("the worker's pre-push step is CI's lanes command", () => {
	const steps = yaml('.github/workflows/ci.yml').jobs.lanes.steps.map((s: any) => s.run);
	expect(steps).toContain('bun run ci:lanes');
	const worker = readFileSync('cloud/worker.md', 'utf8');
	const build = worker.slice(worker.indexOf('5. Build it'), worker.indexOf('6. Run'));
	expect(build).toContain('`bun run ci:lanes`');
	expect(build).not.toMatch(/bun run (lint|typecheck|test|build)\b/);
	expect(LANES.flat()).toEqual(
		expect.arrayContaining(['lint', 'typecheck', 'build', 'test', 'test:bundle'])
	);
});

test('the build run through a lane gets BUILD_ENV, the other scripts do not', async () => {
	const show = (s: string) => [
		'bun',
		'-e',
		`console.log(${JSON.stringify(s)}, process.env.PUBLIC_ENV_NAME)`
	];
	const r = await lane(['build', 'lint'], show);
	expect(r.ok).toBe(true);
	expect(r.log).toContain(`build ${BUILD_ENV.PUBLIC_ENV_NAME}`);
	expect(r.log).toContain('lint undefined');
});

test('a lane on another Node than CI names it, the rest are silent', () => {
	expect(runtimeNote('test:bundle', 'v22.23.5')).toMatch(/Node 24.*v22\.23\.5|v22\.23\.5.*Node 24/);
	expect(runtimeNote('test:bundle', 'v24.1.0')).toBeNull();
	expect(runtimeNote('lint', 'v22.23.5')).toBeNull();
});

test('only an exact combined checkout delegates its Bun tests to snapshot measurement', () => {
	const sha = 'a'.repeat(40);
	expect(lanesFor()).toEqual(LANES);
	expect(lanesFor(sha, sha).flat()).toEqual(LANES.flat().filter((s) => s !== 'test'));
	expect(() => lanesFor(sha, 'b'.repeat(40))).toThrow();
	expect(() => lanesFor('main', 'main')).toThrow();
});
