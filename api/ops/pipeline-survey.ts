// I-266: the pipeline actor's survey (api/ops/pipeline-actor.ts), sent through the outbox's github
// adapter when its tick comes. It reads what the planner needs (I-252): the branch heads, open PRs and
// recent runs through the forge, and each environment's served commit; then every open PR's facts are
// read again, in case a webhook delivery was lost (I-220), and swept for stalled work (I-259). I-255:
// it also checks GitHub's rulesets against the repository's (api/rulesets.ts), and that live's bundle
// and next's were attested by deploy.yml on their branch for the commit they serve
// (api/provenance.ts). Each difference is an alarm; a read GitHub refuses or a next that does not
// answer is a warning, never drift. Its answer goes back to the actor, which plans the heals.
import { config, NEXT_API_URL } from '../config';
import { getForge, type Forge } from '../forge';
import { log } from '../log';
import { verify, type Health } from '../provenance';
import { drift, wanted } from '../rulesets';
import { egress } from '../services';
import { refreshOpen } from './github-events';
import type { OpContext } from './registry';
import { sweepAll } from './stall-sweep';

/** What next's /health says it serves, or null when it cannot say; live is this process. */
async function nextHealth(): Promise<Health | null> {
	// Unreachable: next says nothing, and the pass treats its commit as unknown.
	const res = await egress('environments', `${NEXT_API_URL}/health`).catch(() => null);
	if (!res?.ok) return null;
	// An answer that is not JSON says nothing either.
	return (await res.json().catch(() => null)) as Health | null;
}

/** I-255: GitHub's rulesets against the repository's; each difference an alarm. Counts them. */
async function checkRulesets(forge: Forge): Promise<number> {
	if (!forge.rulesets) return 0;
	const have = await forge.rulesets().catch((error: unknown) => {
		log('warn', 'reconcile.unchecked', { check: 'rulesets', error });
		return null;
	});
	if (!have) return 0;
	const found = drift(wanted(), have);
	for (const d of found) log('error', 'reconcile.alarm', { alarm: 'ruleset drift', drift: d });
	return found.length;
}

/** I-255: each environment's bundle against its attestations; each untraced one an alarm. */
async function checkProvenance(forge: Forge, served: { next: Health | null; live: Health }) {
	if (!forge.attestations) return 0;
	let unproven = 0;
	for (const branch of ['live', 'next'] as const) {
		const health = served[branch];
		if (!health) {
			log('warn', 'reconcile.unchecked', { check: 'provenance', branch, why: 'no /health' });
			continue;
		}
		const statements = health.bundle
			? await forge.attestations(health.bundle).catch((error: unknown) => {
					log('warn', 'reconcile.unchecked', { check: 'provenance', branch, error });
					return null;
				})
			: [];
		if (!statements) continue;
		const problems = verify(health, statements, branch);
		for (const p of problems) log('error', 'reconcile.alarm', { alarm: 'provenance', problem: p });
		unproven += problems.length ? 1 : 0;
	}
	return unproven;
}

/**
 * One survey: what the planner needs, and the checks around it. Throws where there is no forge to
 * ask; the outbox then tries again later. Its answer rides on the reply to the pipeline actor.
 */
export async function survey(ctx: OpContext) {
	const forge = getForge();
	if (!forge?.pipelineFacts) throw new Error('no_pipeline_facts');
	const next = await nextHealth();
	const live: Health = { commit: config.commit, bundle: config.bundle };
	const facts = await forge.pipelineFacts();
	// I-319: the open PRs just read are pr_facts' fallback refresh: no second GitHub call.
	await refreshOpen(ctx, facts.prs);
	const swept = await sweepAll(ctx);
	return {
		...facts,
		signed: await latestSigned(ctx),
		swept,
		now: Date.now(),
		served: [
			// Unreachable: next's commit is unknown (null), and the plan redeploys it.
			{ env: 'next' as const, commit: next?.commit ?? null },
			{ env: 'live' as const, commit: live.commit ?? null }
		],
		drift: await checkRulesets(forge),
		unproven: await checkProvenance(forge, { next, live })
	};
}

export async function latestSigned(ctx: OpContext) {
	const [row] = await ctx.db.query<{ next_sha: string }>(
		"SELECT next_sha FROM release WHERE state='signed' ORDER BY signed_at DESC LIMIT 1"
	);
	return row?.next_sha;
}
