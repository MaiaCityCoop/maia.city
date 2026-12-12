// G (I-309) The throughput targets stand on the card. I-309's goal is 5x merges a day on the same
// runners with harder gates; harness.metrics answers each of its targets with the measured value,
// the rule it is held to, whether it is met (null when nothing measures it, never a guess) and where
// the value comes from. The first judge run of a PR is green only when every verdict of its first
// judged commit passed. The Dashboard's Throughput card says how many measured targets are met and
// names each one missed with its value and rule.
import { beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import type { CiClaims } from '../api/ci';
import { targetsLine } from '../src/lib/throughput';
import { activeGate } from '../test/helpers/active-gate';

let run: (name: string, input?: object) => Promise<any>;
let ci: (name: string, input: object, claims: CiClaims) => Promise<any>;
useLocal('gate-targets');
const person = { id: 'u-ada', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
const H = 3_600_000;

beforeAll(async () => {
	const ops = await import('../api/ops');
	run = (name, input = {}) => ops.runOp(name, input, person as never);
	ci = (name, input, claims) => ops.runCiOp(name, input, claims);
	const { setForge } = await import('../api/forge');
	setForge(null);
});

const pr = (n: number, sha: string): CiClaims => ({
	sha: sha.padEnd(40, '0'),
	ref: `refs/pull/${n}/merge`,
	pr: n,
	event: 'pull_request',
	runId: `t${n}${sha}`
});

test('every I-309 target with its value, rule, met and source; first judge runs green per PR', async () => {
	const now = Date.now();
	const g = (await activeGate(person, {
		title: 'targets-probe',
		runner: 'test',
		spec: { path: 'gates/targets-probe.test.ts' },
		rule: '== 1',
		strength: 'tested',
		scope: 'global',
		source: { base64: Buffer.from('// probe').toString('base64') }
	})) as { id: string; def_hash: string };
	const report = (value: number, claims: CiClaims) =>
		ci('gate.report', { gate_id: g.id, def_hash: g.def_hash, value }, claims);
	// PR 21: its first judged commit failed, the fix passed. PR 22: green on its first run.
	await report(0, pr(21, 'a1'));
	await report(1, pr(21, 'a2'));
	await report(1, pr(22, 'b1'));

	const m = await run('harness.metrics', {
		from: new Date(now - H).toISOString(),
		to: new Date(now + H).toISOString()
	});
	const t = m.targets;
	expect(t.map((x: any) => [x.name, x.rule])).toEqual([
		['merged_per_day', '>= 750'],
		['actions_at_once', '<= 20'],
		['runner_queue_seconds', '< 30'],
		['ci_minutes_per_merge', '<= 5'],
		['gate_verdicts_per_merge', '<= 60'],
		['fix_rounds_per_merge', '<= 0.15'],
		['first_judge_green', '>= 0.85'],
		['revert_rate', '<= 0.03'],
		['unmeasured_on_main', '== 0']
	]);
	const by = (name: string) => t.find((x: any) => x.name === name);
	for (const x of t) expect(x.source.length).toBeGreaterThan(0);
	// Measured from what live records.
	expect(by('first_judge_green')).toMatchObject({ value: 0.5, met: false });
	expect(by('merged_per_day')).toMatchObject({ value: m.flow.merged_per_day, met: false });
	expect(by('revert_rate')).toMatchObject({ value: m.quality.revert_rate, met: true });
	expect(by('unmeasured_on_main').value).toBe(m.quality.unmeasured_on_main.length);
	// Unknown is null, never met: no forge here, no merges to divide by, no queue reading yet.
	for (const name of [
		'actions_at_once',
		'runner_queue_seconds',
		'ci_minutes_per_merge',
		'gate_verdicts_per_merge',
		'fix_rounds_per_merge'
	])
		expect(by(name)).toMatchObject({ value: null, met: null });

	// The card: how many of those measured are met, and each one missed.
	expect(targetsLine(t)).toBe(
		`Targets (I-309): 2 of 4 measured met; missed: merges a day ${m.flow.merged_per_day} (>= 750), first judge runs green 0.5 (>= 0.85)`
	);
});
