// I-52: the gates UI shows the measured numbers, large, with their history. gate.library carries
// each gate's trend (its last 20 values on main, oldest first; PR runs left out), one helper
// draws every trend, the list shows the latest value large beside its limit with a sparkline,
// and a gate's page shows latest, limit and baseline as large numbers over a trend chart of
// value and limit across main commits.
import { beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { readFileSync } from 'node:fs';
import type { CiClaims } from '../api/ci';
import type { User } from '../api/identity';
import { activeGate } from '../test/helpers/active-gate';

useLocal('gate-numbers');
let runOp: (name: string, input: unknown, user: User) => Promise<unknown>;
let runCiOp: (name: string, input: unknown, ci: CiClaims) => Promise<unknown>;
const admin: User = { id: 'u-admin', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true };

beforeAll(async () => {
	({ runOp, runCiOp } = (await import('../api/ops')) as never);
});

const run = (name: string, input: object = {}) => runOp(name, input, admin) as any;
const sha = (n: number) => n.toString(16).padStart(40, '0');
const main = (n: number): CiClaims => ({
	sha: sha(n),
	ref: 'refs/heads/main',
	pr: null,
	event: 'push',
	runId: `m${n}`
});
const pr = (n: number): CiClaims => ({
	sha: sha(1000 + n),
	ref: `refs/pull/${n}/merge`,
	pr: n,
	event: 'pull_request',
	runId: `p${n}`
});
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('gate.library carries the trend: the last 20 values on main, oldest first', async () => {
	const g = await activeGate(admin, {
		title: 'Counted thing',
		runner: 'metric',
		spec: { path: 'gates/counted.ts' },
		rule: '<= 100',
		strength: 'measured',
		source: { base64: Buffer.from('console.log(1)').toString('base64') }
	});
	const report = (value: number, claims: CiClaims) =>
		runCiOp('gate.report', { gate_id: g.id, def_hash: g.def_hash, value }, claims);
	for (let n = 1; n <= 22; n++) await report(100 - n, main(n));
	await report(7, pr(5));
	const lib = (await run('gate.library')) as {
		id: string;
		trend: number[];
		latest: { value: number };
	}[];
	const row = lib.find((x) => x.id === g.id)!;
	expect(row.trend.map(Number)).toEqual(Array.from({ length: 20 }, (_, k) => 100 - (k + 3)));
	expect(Number(row.latest.value)).toBe(7);
	const none = await run('gate.define', {
		title: 'Never measured',
		runner: 'test',
		spec: { path: 'gates/never.test.ts' },
		rule: '== 1',
		strength: 'tested',
		source: { base64: Buffer.from('never').toString('base64') }
	});
	expect(
		((await run('gate.library')) as { id: string; trend: number[] }[]).find(
			(x) => x.id === none.id
		)!.trend
	).toEqual([]);
});

test('one helper draws every trend and formats every number', async () => {
	const { chart, formatValue } = await import('../src/lib/gate-numbers');
	expect(chart([3, 1, 2], 100, 10)?.points).toBe('0,0 50,10 100,5');
	expect(chart([5, 5], 100, 10)?.points).toBe('0,5 100,5');
	expect(chart([4], 100, 10)).toBeNull();
	// A limit drawn beside the values widens the scale so it stays on the chart.
	const c = chart([0, 10], 100, 10, [20])!;
	expect(c.points).toBe('0,10 100,5');
	expect(c.y(20)).toBe(0);
	expect(formatValue(141)).toBe('141');
	expect(formatValue('0.333333')).toBe('0.333');
	expect(formatValue(null)).toBe('-');
});

test('the list shows the latest value large beside its limit, with a sparkline', () => {
	// I-117: the list draws each gate with GateRow, which carries the numbers and the trend.
	expect(read('../src/lib/GateLibrary.svelte')).toMatch(/<GateRow[\s\S]*?value=\{[^}]*g\.latest/);
	const row = read('../src/lib/GateRow.svelte');
	expect(row).toMatch(/import \{[^}]*chart[^}]*formatValue[^}]*\} from '\.\/gate-numbers'/);
	expect(row).toMatch(/class="big"[^>]*>\{formatValue\(value\)\}/);
	expect(row).toMatch(/formatValue\(limit\)/);
	expect(row).toMatch(/<svg[^>]*class="spark"/);
	expect(row).toMatch(/chart\(trend/);
});

test("a gate's page shows latest, limit and baseline large over a trend of value and limit", () => {
	const view = read('../src/lib/GateView.svelte');
	expect(view).toMatch(/import \{[^}]*chart[^}]*formatValue[^}]*\} from '\.\/gate-numbers'/);
	const numbers = view.match(/<section class="numbers"[\s\S]*?<\/section>/)?.[0] ?? '';
	for (const label of ['Latest', 'Limit', 'Baseline']) expect(numbers).toContain(label);
	expect(numbers.match(/class="big"/g)?.length).toBe(3);
	const trend = view.match(/<svg[^>]*class="trend"[\s\S]*?<\/svg>/)?.[0] ?? '';
	expect(trend.match(/<polyline/g)?.length).toBe(2);
});
