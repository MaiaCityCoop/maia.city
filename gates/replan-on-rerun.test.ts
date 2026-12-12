// An attempt stays pinned. The next attempt sees an explicit receipt and new gate versions.
import { afterEach, expect, test } from 'bun:test';
import type { CiClaims } from '../api/ci';
import { useBrain } from '../test/helpers/brain';
import { b64, claims as ciClaims, gateDef, recordingForge } from '../test/helpers/fixtures';

const { run, sql } = useBrain('replan-on-rerun');

const claims = (pr: number, attempt: number): CiClaims =>
	ciClaims.pr(pr, 'd'.repeat(40), { runId: `run-${pr}`, attempt });
type Planned = { gate_id: string; def_hash: string; name: string };
type Plan = { intent: string | null; gates: Planned[] };
const ci = async (name: string, input: object, c: CiClaims) =>
	(await import('../api/ops')).runCiOp(name, input, c) as Promise<any>;
const plan = (pr: number, attempt: number) =>
	ci('gate.plan', {}, claims(pr, attempt)) as Promise<Plan>;

afterEach(async () => (await import('../api/forge')).setForge(null));

const source = (s: string) => ({ base64: b64(`// ${s}`) });

/** A defined intent proposing a new gate. */
async function intentWithGate(title: string, scope = 'referenced') {
	const intent = await run('intent.create', { title });
	await sql(`UPDATE intent SET state = 'defined' WHERE id = $1`, [intent.id]);
	const def = gateDef(`gates/${intent.id}.test.ts`, {
		intent: intent.id,
		title: `${title} holds`,
		scope
	});
	const gate = await run('gate.define', { ...def, source: source(`${title} v1`) });
	const [{ seq }] = await sql(`SELECT seq FROM intent WHERE id = $1`, [intent.id]);
	const redefine = async (v: string) =>
		(await run('gate.define', { ...def, id: gate.id, source: source(`${title} ${v}`) }))
			.def_hash as string;
	return {
		id: intent.id as string,
		seq: String(seq),
		gate: gate.id as string,
		def: gate.def_hash as string,
		redefine
	};
}
const versionOf = (p: Plan, gate: string) => p.gates.find((g) => g.gate_id === gate)?.def_hash;

test('a re-run measures a gate version proposed after the run planned', async () => {
	const i = await intentWithGate('Redefined later');
	await sql(`UPDATE intent SET pr_number = 961, state = 'working' WHERE id = $1`, [i.id]);
	expect(versionOf(await plan(961, 1), i.gate)).toBe(i.def);
	const v2 = await i.redefine('v2');
	// The same attempt keeps its plan: its jobs are measuring it.
	expect(versionOf(await plan(961, 1), i.gate)).toBe(i.def);
	// A re-run plans again, and the judge takes the new version's report and passes it.
	const p2 = await plan(961, 2);
	expect(versionOf(p2, i.gate)).toBe(v2);
	const c2 = claims(961, 2);
	for (const g of p2.gates)
		await ci('gate.report', { gate_id: g.gate_id, def_hash: g.def_hash, value: 1 }, c2);
	const f = await ci('gate.finish', { head_sha: 'e'.repeat(40) }, c2);
	expect([f.failing, f.missing]).toEqual([[], []]);
});

test('a new attempt sees a receipt that arrived after the first plan', async () => {
	const i = await intentWithGate('Linked later');
	const p1 = await plan(962, 1);
	expect(p1.intent).toBeNull();
	expect(versionOf(p1, i.gate)).toBeUndefined();
	await run('intent.claim', { intent: i.id });
	await run('intent.update', { intent: i.id, branch: 'codex/later' });
	(await import('../api/forge')).setForge(recordingForge({ openPr: async () => 962 }).forge);
	await run('intent.pr', { intent: i.id, title: 'Linked later (I-' + i.seq + ')' });
	expect((await plan(962, 1)).intent).toBeNull();
	const p2 = await plan(962, 2);
	expect(p2.intent).toBe(`I-${i.seq}`);
	expect(versionOf(p2, i.gate)).toBe(i.def);
});

test('a re-run with nothing changed keeps the pinned plan (I-76)', async () => {
	const i = await intentWithGate('Unchanged');
	await sql(`UPDATE intent SET pr_number = 963, state = 'working' WHERE id = $1`, [i.id]);
	const p1 = await plan(963, 1);
	const p2 = await plan(963, 2);
	expect(p2.gates).toEqual(p1.gates);
});

test('a re-run measures a gate another merge activated since (I-298)', async () => {
	const i = await intentWithGate('Overtaken');
	await sql(`UPDATE intent SET pr_number = 965, state = 'working' WHERE id = $1`, [i.id]);
	const p1 = await plan(965, 1);
	// Another intent's gate goes active meanwhile: within the attempt the plan stays pinned.
	const other = await intentWithGate('Someone else', 'global');
	await sql(`UPDATE gate SET state = 'active', def_hash = $2 WHERE id = $1`, [
		other.gate,
		other.def
	]);
	expect((await plan(965, 1)).gates).toEqual(p1.gates);
	// The re-run plans again and measures it.
	expect((await plan(965, 2)).gates.map((g) => g.gate_id)).toContain(other.gate);
});
