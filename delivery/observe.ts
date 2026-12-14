// The observer checks a deployed release and cannot deploy it.
import { audience, observedReport, stageReport } from '../api/ops/snapshot';
import { call, oidcToken } from '../scripts/live-call';
import { prepareDeployment, verifyDeployment } from './deploy';
import { wakeLive } from './pace';
import { until } from './wait';

const {
	SNAPSHOT: snapshot,
	CANDIDATE: candidate,
	MANIFEST: manifest,
	ARTIFACT: artifact,
	SIGNATURE: signature,
	VERIFIER: verifier
} = process.env;
if (!snapshot || !candidate || !artifact) throw Error('Missing stage target');
const plan = prepareDeployment('evidence/release.tar', { snapshot, candidate, artifact }, 'runner');
try {
	const observe = async () => {
		try {
			return await verifyDeployment(plan, signature ? 'live' : 'next', (url) =>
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
	// For about a minute after the switch Neon's old version may still answer now and then. Only the
	// exact release ends this, and a release that never shows ends it red.
	const health = await until(observe, 90_000, 2_000);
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
