// The 3D city's gates run on runners of their own, dealt out in parts. No part may be missing, and
// the one required check waits for all of them.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { LANES } from '../scripts/ci-lanes';
import { CITY_PAUSED } from '../scripts/ci-plan';

type Job = {
	needs?: string[];
	strategy?: { matrix: { part: number[] } };
	steps: { run?: string; env?: Record<string, string> }[];
};
const { jobs } = Bun.YAML.parse(readFileSync('.github/workflows/ci.yml', 'utf8')) as {
	jobs: Record<string, Job>;
};

test('every part of the city’s gates runs, and none twice', () => {
	const run = jobs.city!.steps.find((s) => s.run?.includes('munich:gates'))!.run!;
	const parts = jobs.city!.strategy!.matrix.part;
	const of = Number(run.match(/--shard=\$\{\{ matrix\.part \}\}\/(\d+)/)?.[1]);
	expect(parts).toEqual(Array.from({ length: of }, (_, i) => i + 1));
});

test('the required check waits for the city, and its types are checked unless it is paused', () => {
	const ci = jobs.ci!;
	expect(ci.needs).toContain('city');
	const [step] = ci.steps;
	expect(step!.env!.CITY).toContain('needs.city.result');
	expect(step!.run).toContain('test "$CITY" = success');
	expect(LANES.flat().includes('munich:types')).toBe(!CITY_PAUSED);
});

test('the general run leaves the city’s gates to their own runners', () => {
	const { scripts } = JSON.parse(readFileSync('package.json', 'utf8'));
	// Without the './' a folder is only a word to look for, and munich/gates/ has the word too.
	expect(scripts.test).toEndWith(' ./test/ ./gates/');
	expect(scripts['munich:gates']).toEndWith(' ./munich/');
});
