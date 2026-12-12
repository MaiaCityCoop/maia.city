// Populate historical read models in local tests. No runner, authentication,
// promotion, or dispatch. The snapshot verifier has its own integration tests.
import type { OpContext } from '../../api/ops/registry';
import { judgeValue } from '../../api/gates/rule';
export type HistoricalRun = {
	sha: string;
	ref: string;
	pr: number | null;
	runId: string;
	event?: string;
	branch?: string;
};
export function historicalMain(sha: string, runId: string): HistoricalRun {
	return { sha, ref: 'refs/heads/main', pr: null, runId };
}
export function historicalPR(pr: number, sha: string, runId: string): HistoricalRun {
	return { pr, sha, ref: `refs/pull/${pr}/merge`, runId };
}
type Reading = { gate_id: string; def_hash: string; value: number; log?: string; ms?: number };
export async function seedVerdict(ctx: OpContext, r: Reading, run: HistoricalRun) {
	const [g] = await ctx.db.query<{ rule: string }>(
		'select rule from gate_def where gate_id=$1 and def_hash=$2',
		[r.gate_id, r.def_hash]
	);
	const { pass, limit } = judgeValue(g.rule, r.value, null);
	const logHash =
		r.log && !pass
			? await (await import('../../api/ops/blob-store')).storeBlob(
					ctx,
					new TextEncoder().encode(r.log),
					'text/plain'
				)
			: null;
	await ctx.db.query(
		`with m as (
 insert into measurement(id,gate_id,def_hash,commit_sha,ref,pr_number,value,ms,log_hash,run_id,status)
 values(gen_random_uuid(),$1,$2,$3,$4,$5,$6,$7,$8,$9,'accepted') returning *
 )
 insert into verdict(id,gate_id,def_hash,commit_sha,value,pass,judge,measurement_id,limit_value,ref,pr_number)
 select gen_random_uuid(),gate_id,def_hash,commit_sha,value,$10,'fixture',id,$11,ref,pr_number from m`,
		[
			r.gate_id,
			r.def_hash,
			run.sha,
			run.ref,
			run.pr,
			r.value,
			r.ms ?? null,
			logHash,
			run.runId,
			pass,
			limit
		]
	);
}
