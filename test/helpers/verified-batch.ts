import type { Local } from './local';
import { generateKeyPair, SignJWT } from 'jose';
import { digest } from '../../api/gates/snapshot';
export const manifest = '3'.repeat(64),
	runner = 'b'.repeat(40),
	policy = '1'.repeat(64),
	key = '2'.repeat(64);

export async function activate(sql: Local['sql']) {
	await sql('insert into delivery.policy values($1,array[$2::delivery.digest])', [policy, key]);
	await sql('insert into delivery.stream(verified,policy,runner) values($1,$2,$3)', [
		'a'.repeat(40),
		policy,
		runner
	]);
}

export async function verifiedBatch(
	{ sql, ctx }: Pick<Local, 'sql' | 'ctx'>,
	seed: string,
	dispatched: readonly unknown[]
) {
	const { drain } = await import('../../api/ops/forge-outbox');
	const candidate = seed.repeat(40),
		artifact = seed.repeat(64);
	const [{ snapshot }] = await sql('select id::text as snapshot from delivery.take()');
	await sql("select delivery.compose($1,'{}',$2,$3,'{}')", [snapshot, candidate, manifest]);
	await drain(ctx);
	await sql('select delivery.finish($1,$2,$3,$4,$5,$6,$7)', [
		snapshot,
		candidate,
		manifest,
		'6'.repeat(64),
		artifact,
		JSON.stringify({ [key]: true }),
		JSON.stringify([{ key, value: 1 }])
	]);
	const { snapshotResponse, audience, stageWorkflow } = await import('../../api/ops/snapshot');
	const { CI_REPOSITORY, CI_ISSUER } = await import('../../api/ci');
	const { privateKey, publicKey } = await generateKeyPair('RS256');
	const run_id = String(900000 + Number(snapshot));
	const report = {
		snapshot,
		candidate,
		artifact,
		manifest,
		verifier: String(dispatched.length),
		details: {
			bundle: artifact,
			site: '7'.repeat(64),
			health: digest('deployment', [
				snapshot,
				candidate,
				artifact,
				'next',
				artifact,
				'7'.repeat(64)
			])
		}
	};
	const token = (body: typeof report, env = 'next') =>
		new SignJWT({
			repository: CI_REPOSITORY,
			ref: 'refs/heads/main',
			event_name: 'workflow_dispatch',
			workflow_ref: stageWorkflow,
			run_id: env === 'live' ? '8' + run_id : run_id,
			run_attempt: '1',
			sha: runner,
			workflow_sha: runner,
			environment: env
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

	return { observe, snapshot, candidate, artifact, run_id, report, submit };
}
