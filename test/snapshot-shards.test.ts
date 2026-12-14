// I-457: one assignment, eight runners, one complete evidence set. A missing part is no evidence.
import { expect, test } from 'bun:test';
import { bind, verdicts, plan } from '../api/gates/snapshot';
import { joinReadings, SHARDS, shardOf } from '../delivery/verify';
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
	const sizes = shards.slice(1).map((s) => s.length);
	expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(12);
	expect(shards[0].length).toBeLessThan(Math.min(...sizes) + 12); // it also builds
	expect(shards.every((s) => s.length > 0)).toBe(true);
	for (const bad of [-1, SHARDS, 0.5, Number.NaN])
		expect(() => shardOf(checks, bad)).toThrow('Invalid shard');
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
});

test('each job that ends a step asks for the next one', async () => {
	for (const file of ['operator', 'runner', 'observe'])
		expect(await Bun.file(`delivery/${file}.ts`).text()).toMatch(/\bawait wakeLive\(\)/);
});
