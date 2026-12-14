// I-457: one assignment, eight runners, one complete evidence set. A missing part is no evidence.
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { bind, verdicts, plan } from '../api/gates/snapshot';
import { costOf, joinReadings, SHARDS, shardOf, SLOW_PATHS } from '../delivery/verify';
import { stopwatch, wakeLive } from '../delivery/pace';

const check = (n: number, runner: 'test' | 'metric' | 'proof' = 'test') =>
	bind(
		{
			runner,
			source: n.toString(16).padStart(64, '0'),
			rule: '== 1',
			baseline: null,
			tolerance: 0
		},
		runner === 'proof'
			? `lean/P${n}.lean`
			: `gates/${runner}-${n}${runner === 'test' ? '.test' : ''}.ts`
	);
const checks = [
	...Array.from({ length: 270 }, (_, n) => check(n)),
	...Array.from({ length: 70 }, (_, n) => check(n + 300, 'metric')),
	check(999, 'proof')
];
const shards = Array.from({ length: SHARDS }, (_, n) => shardOf(checks, n));

test('every check is measured on exactly one runner, and none carries much more than another', () => {
	expect(
		shards
			.flat()
			.map((c) => c.key)
			.sort()
	).toEqual(checks.map((c) => c.key).sort());
	// The proof brings its toolchain and fills a runner almost by itself; shard 0 also builds.
	const work = shards.map((s) => s.reduce((sum, c) => sum + costOf(c), 0));
	const others = work
		.slice(1)
		.filter((_, n) => !shards[n + 1].some((c) => c.check.runner === 'proof'));
	expect(others).toHaveLength(SHARDS - 2);
	expect(Math.max(...others) - Math.min(...others)).toBeLessThanOrEqual(0.5);
	expect(work[0]).toBeLessThan(Math.min(...others));
	expect(shards.every((s) => s.length > 0)).toBe(true);
	for (const bad of [-1, SHARDS, 0.5, Number.NaN])
		expect(() => shardOf(checks, bad)).toThrow('Invalid shard');
});

test('the slow checks are known by name, spread over the runners and not all first on one', () => {
	// A renamed or removed file leaves this list with it.
	for (const path of SLOW_PATHS)
		expect({ path, there: existsSync(path) }).toEqual({ path, there: true });
	const named = SLOW_PATHS.map((path, n) => ({
		...check(n + 2000, path.endsWith('.test.ts') ? 'test' : 'metric'),
		path
	}));
	const split = Array.from({ length: SHARDS }, (_, n) => shardOf([...checks, ...named], n));
	expect(split.flat()).toHaveLength(checks.length + named.length);
	const slowest = split.map((s) => s.filter((c) => costOf(c) > 4).length);
	expect(Math.max(...slowest)).toBe(1);
	const work = split.map((s) => s.reduce((sum, c) => sum + costOf(c), 0));
	const share = work.reduce((a, b) => a + b, 0) / SHARDS;
	expect(Math.max(...work)).toBeLessThanOrEqual(share + 2);
	// Every runner must come to the same split, so it may not depend on anything but the input.
	expect(shardOf([...checks, ...named], 3)).toEqual(split[3]);
	const heavy = split[2].map((c, i) => (costOf(c) > 1 ? i : -1)).filter((i) => i >= 0);
	if (heavy.length > 1) expect(heavy[1] - heavy[0]).toBeGreaterThan(8);
});

test('a missing, repeated or empty part is no evidence, here and on Live', () => {
	const parts = shards.map((mine) => mine.map(({ key }) => ({ key, value: 1 })));
	const whole = joinReadings(parts);
	expect(whole).toHaveLength(checks.length);
	const work = plan(checks, checks);
	const verify = (readings: typeof whole) =>
		verdicts(work, readings, '1', 'c'.repeat(64), 'd'.repeat(64));
	expect(Object.values(verify(whole).results).every(Boolean)).toBe(true);
	expect(() => verify(parts.slice(1).flat())).toThrow('measurement set');

	expect(() => joinReadings(parts.slice(1))).toThrow('Incomplete evidence');
	const patch = (part: unknown) => parts.map((p, i) => (i === 3 ? part : p));
	for (const none of [null, [], {}]) expect(() => joinReadings(patch(none))).toThrow('Incomplete');
	expect(() => joinReadings(patch(parts[2]))).toThrow('Repeated evidence');
});

test('waking Live carries no identity, and a silent Live fails nothing', async () => {
	const sent: [string, RequestInit | undefined][] = [];
	const answer = (async (url: string, init?: RequestInit) => {
		sent.push([url, init]);
		return new Response('{}', { status: 429 });
	}) as unknown as typeof fetch;
	await wakeLive(answer);
	expect(sent[0][0]).toEndWith('/jobs/advance');
	expect(sent[0][1]?.headers).toBeUndefined();
	expect(sent[0][1]?.body).toBeUndefined();
	await wakeLive((async () => {
		throw Error('offline');
	}) as unknown as typeof fetch);
	const lines: string[] = [];
	stopwatch((l) => lines.push(l))('build');
	expect(lines[0]).toMatch(/^0\.0 s build$/);
});

test('CI still runs both halves of the job it split', async () => {
	const { jobs } = Bun.YAML.parse(await Bun.file('.github/workflows/ci.yml').text()) as any;
	expect(jobs.lanes.strategy).toEqual({ matrix: { part: ['lanes', 'model'] } });
	const when = (run: string) => {
		const steps = jobs.lanes.steps.filter((s: { run?: string }) => s.run === run);
		expect(steps).toHaveLength(1);
		return steps[0].if;
	};
	expect(when('bun run ci:lanes')).toBe("matrix.part == 'lanes'");
	expect(when('bun run model')).toBe("matrix.part == 'model'");
	expect(jobs.ci.needs).toEqual(['lanes', 'e2e', 'proofs']);
	// Every browser suite has its part, and each part really runs one.
	const suites = [...new Bun.Glob('*.spec.ts').scanSync('e2e')].map((f) => f.split('.')[0]);
	expect(jobs.e2e.strategy).toEqual({ matrix: { suite: suites.sort() } });
	expect(jobs.e2e.steps.filter((s: { run?: string }) => s.run?.includes('test:e2e'))).toEqual([
		expect.objectContaining({ run: 'bun run test:e2e e2e/${{ matrix.suite }}.spec.ts' })
	]);
});

test('each job that ends a step asks for the next one', async () => {
	for (const file of ['operator', 'runner', 'observe'])
		expect(await Bun.file(`delivery/${file}.ts`).text()).toMatch(/\bawait wakeLive\(\)/);
});
