// The observer checks a deployed release and cannot deploy it.
import { audience, observedReport, stageReport } from '../api/ops/snapshot';
import { checkAuth } from '../scripts/check-auth';
import { call, oidcToken } from '../scripts/live-call';
import { prepareDeployment, verifyDeployment } from './deploy';
import { wakeLive } from './pace';
import { steadily } from './wait';

const {
	SNAPSHOT: snapshot,
	CANDIDATE: candidate,
	MANIFEST: manifest,
	ARTIFACT: artifact,
	SIGNATURE: signature,
	VERIFIER: verifier
} = process.env;
if (!snapshot || !candidate || !artifact) throw Error('Missing stage target');
const env = signature ? 'live' : 'next';
const plan = prepareDeployment('evidence/release.tar', { snapshot, candidate, artifact }, 'runner');
try {
	const observe = async () => {
		try {
			return await verifyDeployment(plan, env, (url) =>
				fetch(url, {
					redirect: 'error',
					cache: 'no-store',
					signal: AbortSignal.timeout(url.endsWith('/health?ready=1') ? 3_000 : 15_000)
				})
			);
		} catch (error) {
			console.warn('Not served yet:', error instanceof Error ? error.message : 'no answer');
			return undefined;
		}
	};
	// Only the exact release, seen steadily and closed to anonymous callers, is worth an identity.
	const health = await steadily(observe, () => checkAuth(env));
	const body = (signature ? observedReport : stageReport).parse({
		...(signature ? { signature } : {}),
		snapshot,
		candidate,
		manifest,
		artifact,
		verifier,
		details: { bundle: plan.bundle, site: plan.site, health }
	});
	const result = await call<{ receipt: string }>(
		await oidcToken(audience(body)),
		signature ? 'snapshot.observe' : 'snapshot.stage',
		body
	);
	if (!/^[a-f0-9]{64}$/.test(result.receipt)) throw Error('Missing stage receipt');
	await wakeLive(); // what waited for this deployment may start
} finally {
	plan.cleanup();
}
