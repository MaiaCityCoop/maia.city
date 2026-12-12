// The first plan reads an explicit PR receipt. Planning has no permission to link a title.
import { afterEach, expect, test } from 'bun:test';
import type { CiClaims } from '../api/ci';
import { useBrain } from '../test/helpers/brain';
import { b64, claims as ciClaims, gateDef, recordingForge } from '../test/helpers/fixtures';

const { run, sql } = useBrain('pr-first-plan');

const claims = (pr: number, runId: string): CiClaims => ciClaims.pr(pr, 'c'.repeat(40), { runId });
async function plan(pr: number, runId: string) {
	const ops = await import('../api/ops');
	return (await ops.runCiOp('gate.plan', {}, claims(pr, runId))) as {
		intent: string | null;
		gates: { gate_id: string; def_hash: string }[];
	};
}
afterEach(async () => (await import('../api/forge')).setForge(null));

/** A defined intent with a newly proposed gate on it, and no PR yet. */
async function definedWithGate(title: string, state = 'defined') {
	const intent = await run('intent.create', { title });
	await sql(`UPDATE intent SET state = $2 WHERE id = $1`, [intent.id, state]);
	const gate = await run('gate.define', {
		intent: intent.id,
		...gateDef(`gates/${intent.id}.test.ts`, {
			title: `${title} holds`,
			source: { base64: b64(`// ${title}`) }
		})
	});
	const [{ seq }] = await sql(`SELECT seq FROM intent WHERE id = $1`, [intent.id]);
	return { id: intent.id as string, seq: String(seq), gate: gate.id as string, def: gate.def_hash };
}
const prOf = async (id: string) =>
	(await sql(`SELECT pr_number, state FROM intent WHERE id = $1`, [id]))[0];

test('the first plan measures the gate version on the requested PR, with the exact title suffix', async () => {
	const i = await definedWithGate('Requested first', 'working');
	await run('intent.claim', { intent: i.id });
	await run('intent.update', { intent: i.id, branch: 'codex/first' });
	const { setForge } = await import('../api/forge');
	let opened = 0;
	setForge(
		recordingForge({
			openPr: async () => {
				opened++;
				return 901;
			}
		}).forge
	);
	const title = 'Requested first (I-' + i.seq + ')';
	for (const invalid of ['No suffix', title + ' and more', 'Wrong intent (I-99999)']) {
		await expect(run('intent.pr', { intent: i.id, title: invalid })).rejects.toThrow('bad_input');
	}
	expect(opened).toBe(0);
	expect((await run('intent.pr', { intent: i.id, title })).sent).toBe('sent');
	expect(opened).toBe(1);
	expect(await prOf(i.id)).toEqual({ pr_number: 901, state: 'working' });
	const p = await plan(901, 'run-901');
	expect(p.intent).toBe('I-' + i.seq);
	expect(p.gates).toContainEqual(expect.objectContaining({ gate_id: i.gate, def_hash: i.def }));
});

test('an unknown PR cannot take a linked intent, idea or defined intent', async () => {
	const taken = await definedWithGate('Already on a PR', 'working');
	await sql(`UPDATE intent SET pr_number = 950 WHERE id = $1`, [taken.id]);
	const idea = await definedWithGate('Still an idea', 'idea');
	const quiet = await definedWithGate('GitHub away');
	for (const [pr, runId] of [
		[902, 'run-902'],
		[903, 'run-903'],
		[904, 'run-904'],
		[905, 'run-905']
	] as const) {
		const p = await plan(pr, runId);
		expect(p.intent, `PR #${pr}`).toBeNull();
	}
	expect(await prOf(taken.id)).toEqual({ pr_number: 950, state: 'working' });
	expect(await prOf(idea.id)).toEqual({ pr_number: null, state: 'idea' });
	expect(await prOf(quiet.id)).toEqual({ pr_number: null, state: 'defined' });
	// The gate run on the linked PR keeps using pr_number, never asking GitHub again.

	expect((await plan(950, 'run-950')).intent).toBe(`I-${taken.seq}`);
});
