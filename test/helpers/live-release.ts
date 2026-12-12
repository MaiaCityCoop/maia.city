import { recordingForge } from './fixtures';
import { useLocal } from './local';
import { register } from './release-key';
import { digest } from '../../api/gates/snapshot';

export function liveRelease(tag: string) {
	const recorder = recordingForge();
	const local = useLocal(tag, { forge: recorder.forge });
	const { sql, run, ctx, actors } = local;
	const runner = 'b'.repeat(40),
		policy = '1'.repeat(64),
		key = '2'.repeat(64),
		manifest = '3'.repeat(64);
	async function activate() {
		await sql('insert into delivery.policy values($1,array[$2::delivery.digest])', [policy, key]);
		await sql('insert into delivery.stream(verified,policy,runner) values($1,$2,$3)', [
			'a'.repeat(40),
			policy,
			runner
		]);
	}
	async function start(seed: string) {
		const { id } = await run('intent.create', { title: 'Candidate ' + seed, state: 'working' });
		const candidate = seed.repeat(40),
			artifact = seed.repeat(64);
		await sql('select delivery.admit($1,$2,$3)', [id, candidate, policy]);
		const [{ snapshot }] = await sql('select id::text as snapshot from delivery.take()');
		await sql("select delivery.compose($1,'{}',$2,$3,'{}')", [snapshot, candidate, manifest]);
		await (await import('../../api/ops/forge-outbox')).drain(ctx);
		const finish = (results: Record<string, boolean> = { [key]: true }) =>
			sql('select delivery.finish($1,$2,$3,$4,$5,$6,$7)', [
				snapshot,
				candidate,
				manifest,
				policy,
				artifact,
				JSON.stringify(results),
				JSON.stringify([{ key, value: 1 }])
			]);
		const stage = (bundle = artifact) =>
			sql('select delivery.stage($1,$2,$3)', [snapshot, bundle, evidence]);
		const observe = (tip = candidate, bundle = artifact) =>
			sql('select delivery.observe($1,$2,$3,$4)', [snapshot, tip, bundle, policy]);
		const phase = async () =>
			(await sql('select phase from delivery.board where intent=$1', [id]))[0].phase;
		const details = {
			bundle: artifact,
			site: manifest,
			health: digest('deployment', [snapshot, candidate, artifact, 'next', artifact, manifest])
		};
		const verifier = String(recorder.dispatched.length),
			runId = '90' + snapshot;
		const evidence = digest('stage', [
			{ snapshot, candidate, manifest, artifact, verifier, details },
			runner,
			runId,
			'1'
		]);
		async function attest() {
			await stage();
			await sql(
				`insert into delivery.stage_evidence(snapshot,candidate,manifest,artifact,policy,runner_sha,run_id,attempt,evidence,details)
 values($1,$2,$3,$4,$5,$6,$7,'1',$8,$9)`,
				[
					snapshot,
					candidate,
					manifest,
					artifact,
					policy,
					runner,
					runId,
					evidence,
					JSON.stringify(details)
				]
			);
		}
		return { id, candidate, artifact, snapshot, finish, stage, attest, observe, phase };
	}
	async function signature() {
		const assertKey = await register(sql, actors.admin.id);
		const { id: release, digest } = await run('release.pending');
		const { challenge } = await run('release.challenge', { release, digest });
		return { release, response: assertKey(challenge) };
	}
	return { ...local, activate, start, signature, recorder, key };
}
