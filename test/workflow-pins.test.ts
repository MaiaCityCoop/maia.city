// I-451: what runs beside a live key is fixed. Every third-party action is pinned by commit, no tool
// runs at @latest, and a secret reaches only the step that uses it.
import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'bun:test';

type Step = { uses?: string };
type Flow = {
	env?: unknown;
	jobs?: Record<string, { env?: unknown; uses?: string; steps?: Step[] }>;
	runs?: { steps?: Step[] };
};
type Source = { file: string; text: string };

const sources = (): Source[] =>
	[
		...readdirSync('.github/workflows').map((f) => `.github/workflows/${f}`),
		...readdirSync('.github/actions').map((a) => `.github/actions/${a}/action.yml`)
	].map((file) => ({ file, text: readFileSync(file, 'utf8') }));

// GitHub's own actions keep their tag here: protected or shared tests name it (delivery, verify,
// rehearse), or another change owns the file (stage, initial build).
const TAGGED = [
	'delivery.yml',
	'initial-build.yml',
	'rehearse-snapshot.yml',
	'stage-snapshot.yml',
	'verify-snapshot.yml'
].map((f) => `.github/workflows/${f}`);

function problems({ file, text }: Source): string[] {
	const flow = Bun.YAML.parse(text) as Flow;
	const jobs = Object.entries(flow.jobs ?? {});
	const steps = [...(flow.runs?.steps ?? []), ...jobs.flatMap(([, j]) => [j, ...(j.steps ?? [])])];
	const tagged = steps
		.flatMap((s) => s.uses ?? [])
		.filter((u) => !u.startsWith('./') && !/@[0-9a-f]{40}$/.test(u))
		.filter((u) => !(TAGGED.includes(file) && u.startsWith('actions/')))
		.map((u) => `${u} is not pinned by commit`);
	const wide = [['the workflow', flow.env] as const, ...jobs.map(([n, j]) => [n, j.env] as const)]
		.filter(([, env]) => JSON.stringify(env ?? '').includes('secrets.'))
		.map(([where]) => `${where} hands a secret to every step`);
	const latest = /@latest\b/.test(text) ? ['runs a tool at @latest'] : [];
	return [...tagged, ...wide, ...latest].map((p) => `${file}: ${p}`);
}

test('the workflows and actions keep the three rules', () => {
	expect(sources().flatMap(problems)).toEqual([]);
});

test('each break is caught', () => {
	const at = (text: string, file = 'x.yml') => problems({ file, text });
	const uses = (u: string) => `jobs: { a: { steps: [{ uses: '${u}' }] } }`;
	expect(at(uses('oven-sh/setup-bun@v2'))).toHaveLength(1);
	expect(at(uses('oven-sh/setup-bun@v2'), TAGGED[0])).toHaveLength(1);
	expect(at(uses('actions/checkout@v4'))).toHaveLength(1);
	expect(at(uses(`oven-sh/setup-bun@${'a'.repeat(40)}`))).toEqual([]);
	expect(at('runs: { steps: [{ uses: other/action@main }] }')).toHaveLength(1);
	expect(at("env: { K: '${{ secrets.K }}' }")).toEqual([
		'x.yml: the workflow hands a secret to every step'
	]);
	expect(at("jobs: { a: { env: { K: '${{ secrets.K }}' } } }")).toEqual([
		'x.yml: a hands a secret to every step'
	]);
	expect(at('jobs: { a: { steps: [{ run: bunx neon@latest deploy }] } }')).toHaveLength(1);
});
