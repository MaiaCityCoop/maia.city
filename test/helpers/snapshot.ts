import { digest, type Reading } from '../../api/gates/snapshot';
import type { StageReport, Target } from '../../api/ops/snapshot';
import type { Local } from './local';

type Sql = Local['sql'];

export const manifest = '3'.repeat(64),
	runner = 'b'.repeat(40),
	policy = '1'.repeat(64),
	key = '2'.repeat(64);

export async function activate(sql: Sql, registeredPolicy?: string) {
	if (!registeredPolicy)
		await sql('insert into delivery.policy values($1,array[$2::delivery.digest])', [policy, key]);
	await sql('insert into delivery.stream(verified,policy,runner) values($1,$2,$3)', [
		'a'.repeat(40),
		registeredPolicy ?? policy,
		runner
	]);
}

// Queue tests assign directly. Release tests exercise the real outbox.
export async function assign(sql: Sql, id: string, runner: string) {
	await sql('update delivery.snapshot set requested_at=now(),runner_sha=$2 where id=$1', [
		id,
		runner
	]);
	await sql('select delivery.assign($1,$2)', [id, id]);
}

export async function dispatch(
	{ sql, ctx }: Pick<Local, 'sql' | 'ctx'>,
	candidate: string,
	manifest: string
) {
	const [{ snapshot }] = await sql('select id::text as snapshot from delivery.take()');
	await sql("select delivery.compose($1,'{}',$2,$3,'{}')", [snapshot, candidate, manifest]);
	await (await import('../../api/ops/forge-outbox')).drain(ctx);
	return { snapshot, candidate, manifest };
}

export function finishBatch(
	sql: Sql,
	target: Target,
	proof: string,
	artifact: string,
	results: Record<string, boolean>,
	readings: Reading[]
) {
	const { snapshot, candidate, manifest } = target;
	const pins = [snapshot, candidate, manifest, proof, artifact];
	return sql('select delivery.finish($1,$2,$3,$4,$5,$6,$7)', [
		...pins,
		JSON.stringify(results),
		JSON.stringify(readings)
	]);
}

export function stageSample(
	target: Target,
	artifact: string,
	verifier: string,
	site = target.manifest
) {
	const { snapshot, candidate } = target;
	const health = digest('deployment', [snapshot, candidate, artifact, 'next', artifact, site]);
	return { ...target, artifact, verifier, details: { bundle: artifact, site, health } };
}

export async function saveStage(
	sql: Sql,
	sample: StageReport,
	policy: string,
	runner: string,
	run: string,
	report = sample
) {
	const { snapshot, candidate, manifest, artifact } = sample;
	const evidence = digest('stage', [report, runner, run, '1']);
	await sql('select delivery.stage($1,$2,$3)', [snapshot, artifact, evidence]);
	const pins = [snapshot, candidate, manifest, artifact, policy, runner, run];
	await sql(
		`insert into delivery.stage_evidence(snapshot,candidate,manifest,artifact,policy,runner_sha,run_id,attempt,evidence,details)
 values($1,$2,$3,$4,$5,$6,$7,'1',$8,$9)`,
		[...pins, evidence, JSON.stringify(report.details)]
	);
	return evidence;
}
