import { manifest, runner, key, dispatch, finishBatch, stageSample } from './snapshot';
import type { Local } from './local';
import { generateKeyPair, SignJWT } from 'jose';
import { digest } from '../../api/gates/snapshot';
export { activate, manifest, runner, policy, key } from './snapshot';

export async function verifiedBatch(
	local: Pick<Local, 'sql' | 'ctx'>,
	seed: string,
	dispatched: readonly unknown[]
) {
	const { sql, ctx } = local;
	const candidate = seed.repeat(40),
		artifact = seed.repeat(64);
	const target = await dispatch(local, candidate, manifest);
	const { snapshot } = target;
	await finishBatch(sql, target, '6'.repeat(64), artifact, { [key]: true }, [{ key, value: 1 }]);
	const { snapshotResponse, audience, stageWorkflow } = await import('../../api/ops/snapshot');
	const { CI_REPOSITORY, CI_ISSUER } = await import('../../api/ci');
	const { privateKey, publicKey } = await generateKeyPair('RS256');
	const run_id = String(900000 + Number(snapshot));
	const report = stageSample(target, artifact, String(dispatched.length), '7'.repeat(64));
	const token = (body: typeof report, env = 'next', claims: Record<string, unknown> = {}) =>
		new SignJWT({
			repository: CI_REPOSITORY,
			ref: 'refs/heads/main',
			event_name: 'workflow_dispatch',
			workflow_ref: stageWorkflow,
			run_id: env === 'live' ? '8' + run_id : run_id,
			run_attempt: '1',
			sha: runner,
			workflow_sha: runner,
			environment: env,
			...claims
		})
			.setIssuer(CI_ISSUER)
			.setSubject('repo:' + CI_REPOSITORY + ':environment:' + env)
			.setAudience(audience(body))
			.setIssuedAt()
			.setExpirationTime('1m')
			.setJti(crypto.randomUUID())
			.setProtectedHeader({ alg: 'RS256' })
			.sign(privateKey);
	const jwt = await token(report);
	const submit = (body: typeof report, bearer = jwt, op = 'stage') =>
		snapshotResponse(
			new Request('https://localhost/ci/snapshot.' + op, {
				method: 'POST',
				headers: { authorization: 'Bearer ' + bearer },
				body: JSON.stringify(body)
			}),
			true,
			() => ctx.db.pool,
			async () => publicKey,
			ctx.ports.forge
		);
	const observe = async (signature: string, env = 'live') => {
		const body = {
			...report,
			signature,
			details: {
				...report.details,
				health: digest('deployment', [
					snapshot,
					candidate,
					artifact,
					'live',
					report.details.bundle,
					report.details.site
				])
			}
		};
		return (await submit(body, await token(body, env), 'observe')).status;
	};

	return { observe, snapshot, candidate, artifact, run_id, report, submit, token };
}
