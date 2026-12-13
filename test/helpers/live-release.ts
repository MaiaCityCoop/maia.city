import * as batch from './snapshot';
import { recordingForge } from './fixtures';
import { useLocal } from './local';
import { register } from './release-key';
import { digest, plan, verdicts, type Bound, type Reading } from '../../api/gates/snapshot';

function reviewedForge() {
	const approvals = new Map<number, { branch: string; head: string; review: string }>();
	const recorder = recordingForge({
		pulls: async (numbers, withReview) =>
			Object.fromEntries(
				numbers.map((pr) => [
					pr,
					{
						conflict: false,
						review: false,
						queued: false,
						checks: [],
						approved: withReview ? approvals.get(pr) : undefined
					}
				])
			)
	});
	return { approvals, recorder };
}

export function liveRelease(tag: string, check?: Bound) {
	const registered = check && plan([check], [check]);
	const reviews = reviewedForge();
	const local = useLocal(tag, { forge: reviews.recorder.forge });
	const { approvals, recorder } = reviews;
	const { sql, run, ctx, actors } = local;
	const { runner, manifest } = batch;
	const policy = registered?.policy ?? batch.policy;
	const key = check?.key ?? batch.key;
	async function activate() {
		if (registered)
			await (await import('../../api/ops/snapshot')).register(ctx.db.pool, registered);
		await batch.activate(sql, registered?.policy);
	}
	async function start(seed: string, artifact = seed.repeat(64)) {
		const { id } = await run('intent.create', { title: 'Candidate ' + seed, state: 'working' });
		const candidate = seed.repeat(40);
		const pr = approvals.size + 1;
		const approval = { branch: 'release/' + id, head: candidate, review: 'review-' + pr };
		approvals.set(pr, approval);
		await sql('update intent set branch=$2,pr_number=$3 where id=$1', [id, approval.branch, pr]);
		await sql('select delivery.admit($1,$2,$3)', [
			id,
			candidate,
			digest('review', [id, pr, approval, []])
		]);
		const target = await batch.dispatch(local, candidate, manifest);
		const { snapshot } = target;
		const finish = (
			results: Record<string, boolean> = { [key]: true },
			proof = policy,
			readings: Reading[] = [{ key, value: 1 }]
		) => batch.finishBatch(sql, target, proof, artifact, results, readings);
		async function measured(readings: Reading[]) {
			if (!registered) throw Error('A registered plan is required');
			const { proof, results } = verdicts(registered, readings, snapshot, manifest, artifact);
			await finish(results, proof, readings);
			return proof;
		}
		const observe = (tip = candidate, bundle = artifact) =>
			sql('select delivery.observe($1,$2,$3,$4)', [snapshot, tip, bundle, '1'.repeat(64)]);
		const phase = async () =>
			(await sql('select phase from delivery.board where intent=$1', [id]))[0].phase;
		const sample = batch.stageSample(target, artifact, String(recorder.dispatched.length));
		const sampleRun = '90' + snapshot;
		const stage = (
			bundle = artifact,
			evidence = digest('stage', [sample, runner, sampleRun, '1'])
		) => sql('select delivery.stage($1,$2,$3)', [snapshot, bundle, evidence]);
		async function attest({
			report = sample,
			runId = sampleRun,
			policy: stagedPolicy = policy
		} = {}) {
			return batch.saveStage(sql, sample, stagedPolicy, runner, runId, report);
		}
		return { id, candidate, artifact, snapshot, finish, measured, stage, attest, observe, phase };
	}
	async function signature(id?: string) {
		const assertKey = await register(sql, actors.admin.id, id);
		const { id: release, digest } = await run('release.pending');
		const { challenge } = await run('release.challenge', { release, digest });
		return { release, response: assertKey(challenge) };
	}
	return { ...local, activate, start, signature, recorder, key, runner, manifest, policy };
}
