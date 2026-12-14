// The bounded model checks all interleavings. Replay its stale-consent witness
// through the real delivery transactions with synthetic external evidence.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { CHECKS } from '../scripts/tlc';
import { queueFixture } from '../test/helpers/live-queue';

test('TLC checks isolation and release safety, and must find the stale approval witness', () => {
	const checks = CHECKS.filter((c) => c.spec === 'models/Pipeline.tla');
	expect(checks).toEqual([
		{ spec: 'models/Pipeline.tla', cfg: 'models/Pipeline.cfg' },
		{ spec: 'models/Pipeline.tla', cfg: 'models/Pipeline.stale.cfg', violates: 'FreshConsent' }
	]);
	const [normal, mutant] = checks.map((c) => readFileSync(c.cfg, 'utf8'));
	expect(normal).toContain('RequireFresh = TRUE');
	expect(mutant).toContain('RequireFresh = FALSE');
	for (const rule of [
		'OwnGatesMeasured',
		'OnlyGreen',
		'FreshConsent',
		'OnlyProven',
		'CumulativeConsent',
		'NoRegression',
		'PeersAdvance',
		'StageCatchesUp',
		'SignedProgress'
	])
		expect(normal.trim().split(/\s+/)).toContain(rule);
});

const { add, take, prepare, sql, states, key } = queueFixture('pipeline-model');
test('red and conflicting revisions isolate, a release proven on next is signable until a newer one is proven there, and signing is cumulative', async () => {
	const one = await add(1);
	const bad = await add(3);
	const conflict = await add(4);
	const group = await take();
	const batch = await prepare(group.id, [conflict.id]);
	await expect(batch.finish(true, batch.tip, undefined, {})).rejects.toThrow('incomplete');
	await batch.finish(false);
	expect(await states()).toEqual(['ready', 'ready', 'conflict']);
	const stage = async (id: string) =>
		(await sql('select delivery.stage($1,$2,$2) as digest', [id, key]))[0].digest;
	const authorize = (id: string, digest: string) =>
		sql('select delivery.authorize($1,$2,$3)', [id, digest, key]);
	let first = '';
	for (let i = 0; i < 2; i++) {
		const retry = await take();
		expect(retry.members).toHaveLength(1);
		const proof = await prepare(retry.id);
		if (retry.members[0] === one.id) {
			await proof.finish(true);
			first = retry.id;
		} else {
			expect(retry.members).toEqual([bad.id]);
			await proof.finish(false);
		}
	}
	expect(await states()).toEqual(['verified', 'failed', 'conflict']);
	const stale = await stage(first);
	const two = await add(2);
	const second = await take();
	const proof = await prepare(second.id);
	await proof.finish(true);
	// I-467: a newer verification alone takes nothing away, but never goes out under the old consent.
	const signable = async () =>
		(await sql('select snapshot::text as id,consent from delivery.pending')) as {
			id: string;
			consent: string;
		}[];
	expect(await signable()).toEqual([{ id: first, consent: stale }]);
	await expect(authorize(second.id, stale)).rejects.toThrow('stale release');
	await expect(stage(first)).rejects.toThrow('stale stage');
	const current = await stage(second.id);
	expect(await signable()).toEqual([{ id: second.id, consent: current }]);
	await expect(authorize(first, stale)).rejects.toThrow('stale release');
	const [pending] = await sql('select members from delivery.pending');
	expect(pending.members.map((m: { id: string }) => m.id)).toEqual([one.id, two.id]);
	await expect(authorize(second.id, stale)).rejects.toThrow('consent mismatch');
	await authorize(second.id, current);
	expect(await signable()).toEqual([]);
	await expect(authorize(second.id, current)).rejects.toThrow('stale release');
	const observe = (tip: string) =>
		sql('select delivery.observe($1,$2,$3,$3)', [second.id, tip, key]);
	await expect(observe(batch.tip)).rejects.toThrow('unexpected deployment');
	await observe(proof.tip);
	await expect(observe(proof.tip)).rejects.toThrow('unexpected deployment');
	expect(await sql("select id::text from delivery.board where phase='live' order by id")).toEqual([
		{ id: one.id },
		{ id: two.id }
	]);
});
