import { config, NEXT_API_URL } from '../config';
import { getForge, type Forge } from '../forge';
import { log } from '../log';
import { verify, type Health } from '../provenance';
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

/** I-255: each environment's bundle against its attestations; each untraced one an alarm. */
async function checkProvenance(forge: Reader, served: { next: Health | null; live: Health }) {
	let unproven = 0;
	let unchecked = 0;
	for (const branch of ['live', 'next'] as const) {
		const health = served[branch];
		if (!health) {
			unchecked++;
			log('warn', 'guard.unchecked', { check: 'provenance', branch, why: 'no /health' });
			continue;
		}
		const statements = health.bundle
			? await forge.attestations(health.bundle).catch((error: unknown) => {
					log('warn', 'guard.unchecked', { check: 'provenance', branch, error });
					return null;
				})
			: [];
		if (!statements) {
			unchecked++;
			continue;
		}
		const problems = verify(health, statements, branch);
		for (const p of problems) log('error', 'guard.alarm', { alarm: 'provenance', problem: p });
		unproven += problems.length ? 1 : 0;
	}
	return { unproven, unchecked };
}

type Reader = Required<Pick<Forge, 'rulesets' | 'attestations'>>;

// Advisory only. A failed read is unknown. The release verifier remains authoritative.
export async function inspectGuards(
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
		nextHealth().then((next) => checkProvenance(reader, { live, next }))
	]);
	return { drift, unproven: proof.unproven, unchecked: proof.unchecked + Number(drift === null) };
}
