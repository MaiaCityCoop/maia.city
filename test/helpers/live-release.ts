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
	const runner = 'b'.repeat(40),
		policy = registered?.policy ?? '1'.repeat(64),
		key = check?.key ?? '2'.repeat(64),
		manifest = '3'.repeat(64);
	async function activate() {
		if (registered)
			await (await import('../../api/ops/snapshot')).register(ctx.db.pool, registered);
		else
			await sql('insert into delivery.policy values($1,array[$2::delivery.digest])', [policy, key]);
		await sql('insert into delivery.stream(verified,policy,runner) values($1,$2,$3)', [
			'a'.repeat(40),
			policy,
			runner
		]);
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
		const [{ snapshot }] = await sql('select id::text as snapshot from delivery.take()');
		await sql("select delivery.compose($1,'{}',$2,$3,'{}')", [snapshot, candidate, manifest]);
		await (await import('../../api/ops/forge-outbox')).drain(ctx);
		const finish = (
			results: Record<string, boolean> = { [key]: true },
			proof = policy,
			readings: Reading[] = [{ key, value: 1 }]
		) =>
			sql('select delivery.finish($1,$2,$3,$4,$5,$6,$7)', [
				snapshot,
				candidate,
				manifest,
				proof,
				artifact,
				JSON.stringify(results),
				JSON.stringify(readings)
			]);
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
		const details = {
			bundle: artifact,
			site: manifest,
			health: digest('deployment', [snapshot, candidate, artifact, 'next', artifact, manifest])
		};
		const sample = {
			snapshot,
			candidate,
			manifest,
			artifact,
			verifier: String(recorder.dispatched.length),
			details
		};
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
			const evidence = digest('stage', [report, runner, runId, '1']);
			await stage(artifact, evidence);
			await sql(
				`insert into delivery.stage_evidence(snapshot,candidate,manifest,artifact,policy,runner_sha,run_id,attempt,evidence,details)
 values($1,$2,$3,$4,$5,$6,$7,'1',$8,$9)`,
				[
					snapshot,
					candidate,
					manifest,
					artifact,
					stagedPolicy,
					runner,
					runId,
					evidence,
					JSON.stringify(report.details)
				]
			);
			return evidence;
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
