import type { OpContext } from './registry';
import { config, NEXT_API_URL } from '../config';
import { getForge, type Forge } from '../forge';
import { log } from '../log';
import { verify, type Health, type Evidence } from '../provenance';
import { drift, wanted } from '../rulesets';
import { egress } from '../services';

/** What next's /health says it serves, or null when it cannot say; live is this process. */
async function nextHealth(): Promise<Health | null> {
	// Unreachable: no evidence is available.
	const res = await egress('environments', `${NEXT_API_URL}/health`).catch(() => null);
	if (!res?.ok) return null;
	// An answer that is not JSON says nothing either.
	const remote = (await res.json().catch(() => null)) as Health | null;
	if (
		!remote ||
		!/^[0-9a-f]{64}$/.test(remote.bundle ?? '') ||
		!/^[0-9a-f]{40}$/.test(remote.commit ?? '')
	)
		return null;
	return remote;
}

/** I-255: GitHub's rulesets against the repository's; each difference an alarm. Counts them. */
async function checkRulesets(forge: Reader): Promise<number | null> {
	const have = await forge.rulesets().catch((error: unknown) => {
		log('warn', 'guard.unchecked', { check: 'rulesets', error });
		return null;
	});
	if (!have) return null;
	const found = drift(wanted(), have);
	for (const d of found) log('error', 'guard.alarm', { alarm: 'ruleset drift', drift: d });
	return found.length;
}

// Select the latest deployment first. A stale release must never explain a rollback.
type Context = Pick<OpContext, 'db'>;
async function latest(ctx: Context, branch: 'next' | 'live') {
	const [row] = await ctx.db.query<Evidence>(
		`
 with last_release as (
 select snapshot,staged,receipt,signed_at from delivery.release where not $1::boolean or observed is not null
 order by snapshot desc limit 1
 )
 select e.candidate,e.details->>'bundle' as bundle,e.artifact,e.runner_sha
 from last_release r join delivery.stage_evidence e using(snapshot)
 join delivery.snapshot j on j.id=r.snapshot
 where j.state='green' and e.evidence=r.staged and e.runner_sha=j.runner_sha
 and e.candidate=j.candidate and e.artifact=j.artifact and e.policy=j.policy and e.manifest=j.manifest
 and e.run_id<>j.run_id and e.attempt='1'
 and (not $1 or (r.receipt is not null and r.signed_at is not null))`,
		[branch === 'live']
	);
	return row ?? null;
}

async function checkProvenance(
	ctx: Context,
	forge: Reader,
	served: { next: Health | null; live: Health }
) {
	let unproven = 0;
	let unchecked = 0;
	for (const branch of ['live', 'next'] as const) {
		const health = served[branch];
		if (!health) {
			unchecked++;
			log('warn', 'guard.unchecked', { check: 'provenance', branch, why: 'no /health' });
			continue;
		}
		let problems: string[];
		try {
			const evidence = await latest(ctx, branch);
			const statements = evidence ? await forge.attestations(evidence.artifact) : [];
			problems = verify(health, statements, branch, evidence);
		} catch (error) {
			log('warn', 'guard.unchecked', { check: 'provenance', branch, error });
			unchecked++;
			continue;
		}
		for (const p of problems) log('error', 'guard.alarm', { alarm: 'provenance', problem: p });
		unproven += problems.length ? 1 : 0;
	}
	return { unproven, unchecked };
}

type Reader = Required<Pick<Forge, 'rulesets' | 'attestations'>>;

// Advisory only. A failed read is unknown. The release verifier remains authoritative.
export async function inspectGuards(
	ctx: Context,
	live: Health = { commit: config.commit, bundle: config.bundle }
) {
	const forge = getForge();
	if (!forge?.rulesets || !forge.attestations) {
		log('warn', 'guard.unchecked', { check: 'rulesets and provenance', why: 'no forge' });
		return { drift: null, unproven: 0, unchecked: 3 };
	}
	const reader = { rulesets: forge.rulesets, attestations: forge.attestations };
	const [drift, proof] = await Promise.all([
		checkRulesets(reader),
		nextHealth().then((next) => checkProvenance(ctx, reader, { live, next }))
	]);
	return { drift, unproven: proof.unproven, unchecked: proof.unchecked + Number(drift === null) };
}
