import { verifyGate } from '../test/helpers/verified-gate';
// I-226. A card counts only its own verified snapshot, matching the gate version
// this intent proposes or the active version. A historical branch cannot change progress.
import { expect, test } from 'bun:test';
import type { User } from '../api/identity';
import { activeGate } from '../test/helpers/active-gate';
import { gateDef, b64 } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

type Counts = { gates: number; green: number; todos: number; done: number };
type Detail = { gates: { required: boolean; pass: boolean | null }[] };
const admin: User = {
	id: 'u-own-tree',
	name: 'Ada',
	role: 'admin',
	liveRole: 'admin',
	agent: false
};
const { run, sql, ctx } = useLocal('gate-own-tree', { as: admin });

let clock = Date.parse('2026-12-09T12:00:00Z');
/** A verdict, each newer than the last. */
async function verdict(
	gate: { id: string; def_hash: string },
	pass: boolean,
	ref: string,
	pr: number | null
) {
	clock += 60_000;
	await sql(
		`INSERT INTO verdict (id, gate_id, def_hash, commit_sha, value, pass, judge, ref, pr_number, at)
		 VALUES (gen_random_uuid(), $1, $2, 'fixture', $3, $4, 'fixture', $5, $6, $7)`,
		[gate.id, gate.def_hash, pass ? 1 : 0, pass, ref, pr, new Date(clock).toISOString()]
	);
}
const prRef = (pr: number) => `refs/pull/${pr}/merge`;

async function gate(title: string) {
	return activeGate(admin, gateDef(`gates/${title}.test.ts`, { title }));
}
async function intent(title: string, pr: number | null, g: { id: string }) {
	const { id } = (await run('intent.create', { title })) as { id: string };
	if (pr != null) await run('intent.update', { intent: id, pr_number: pr });
	await run('intent.require', { intent: id, gate: g.id });
	return id;
}
/** Green gates of an intent, by intent.progress, checked against intent.get. */
async function green(id: string) {
	const all = (await run('intent.progress')) as Record<string, Counts>;
	const detail = (await run('intent.get', { intent: id })) as Detail;
	const own = detail.gates.filter((x) => x.required);
	expect(own.filter((x) => x.pass === true).length).toBe(all[id]!.green);
	return all[id]!.green;
}

test("another intent's red PR does not turn this intent's gate red", async () => {
	const g = await gate('own-tree-pr');
	const a = await intent('Own tree A', 9101, g);
	await verdict(g, true, prRef(9101), 9101);
	expect(await green(a)).toBe(0);
	await verifyGate(ctx, a, g);
	await verdict(g, false, prRef(9102), 9102);
	expect(await green(a)).toBe(1);
	await verdict(g, false, prRef(9101), 9101);
	expect(await green(a)).toBe(1);
	await sql("insert into pr_facts(pr_number,head_sha,facts) values(9101,$1,'{}')", [
		'c'.repeat(40)
	]);
	expect(await green(a)).toBe(0);
});

test('a passing verdict elsewhere does not turn this intent green before its own PR is', async () => {
	const g = await gate('own-tree-elsewhere');
	const a = await intent('Own tree B', 9201, g);
	await verdict(g, true, 'refs/heads/main', null);
	await verdict(g, true, prRef(9202), 9202);
	expect(await green(a)).toBe(0);
});

test('an intent without a PR needs its own snapshot', async () => {
	const g = await gate('own-tree-main');
	const a = await intent('Own tree C', null, g);
	await verdict(g, true, 'refs/heads/main', null);
	await verdict(g, false, prRef(9301), 9301);
	expect(await green(a)).toBe(0);
	await verifyGate(ctx, a, g);
	expect(await green(a)).toBe(1);
});

test('a stored shipping label cannot turn branch verdicts into evidence', async () => {
	const g = await gate('own-tree-merged');
	const a = await intent('Own tree D', 9401, g);
	await sql(`UPDATE intent SET state = 'shipping' WHERE id = $1`, [a]);
	await verdict(g, true, 'refs/heads/next', null);
	await verdict(g, false, prRef(9402), 9402);
	expect(await green(a)).toBe(0);
	await verifyGate(ctx, a, g);
	expect(await green(a)).toBe(1);
	await verdict(g, false, 'refs/heads/main', null);
	expect(await green(a)).toBe(1);
	await sql(
		'update delivery.snapshot set conflicts=members where candidate=(select verified from delivery.stream)'
	);
	expect(await green(a)).toBe(0);
});

test('only the gate version the intent relies on counts', async () => {
	const g = await gate('own-tree-version');
	const mine = await intent('Own tree E', 9501, g);
	const other = await intent('Own tree F', 9502, g);
	const proposed = await run('gate.define', {
		id: g.id,
		intent: mine,
		...gateDef('gates/own-tree-version.test.ts', { source: { base64: b64('// revised check') } })
	});
	await verdict(g, true, prRef(9501), 9501);
	await verdict(proposed, true, prRef(9501), 9501);
	expect(await green(mine)).toBe(0);
	await verifyGate(ctx, mine, proposed);
	expect(await green(mine)).toBe(1);
	expect(await green(other)).toBe(0);
	await sql('delete from gate_change where intent_id=$1 and gate_id=$2', [mine, g.id]);
	expect(await green(mine)).toBe(0);
	await verifyGate(ctx, other, g);
	expect(await green(other)).toBe(1);
	expect(await green(mine)).toBe(0);
});
