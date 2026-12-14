// GitHub OIDC keys are shared by the snapshot receiver and billing sync.
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { OpError } from './ops/registry';
import { REPOSITORY } from './urls';

export const CI_ISSUER = 'https://token.actions.githubusercontent.com';
export const CI_AUDIENCE = 'maia.city';
export const CI_REPOSITORY = REPOSITORY;
/** GitHub names this repository by its ids in every token: a renamed or recreated one is another. */
export const CI_SUBJECT = 'repo:MaiaCityCoop@179935835/maia.city@1485847852';
/** I-133: the billing sync, from main only: it may ask for billing.sync and nothing else. */
export const CI_BILLING_WORKFLOW = `${CI_REPOSITORY}/.github/workflows/billing-sync.yml@refs/heads/main`;

export type CiClaims = {
	sha: string;
	ref: string;
	runId: string;
	runner: 'billing';
	event: 'push';
	pr: null;
	branch: 'main';
};

/**
 * GitHub's published OIDC keys: what a real CI token is signed with. I-410: the /ci route hands
 * them to verifyCiToken unless the request's bindings carry another set (a test's local keys).
 */
export const githubCiKeys: JWTVerifyGetKey = createRemoteJWKSet(
	new URL(`${CI_ISSUER}/.well-known/jwks`),
	{ cacheMaxAge: 10 * 60_000 }
);

const untrusted = (why: string) => new OpError(401, `untrusted: ${why}`);

/**
 * Verifies a GitHub OIDC token against the key set it is handed and returns what it proves, or
 * throws 401 with the reason.
 */
export async function verifyCiToken(
	authorization: string | undefined,
	keys: JWTVerifyGetKey
): Promise<CiClaims> {
	const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : null;
	if (!token) throw untrusted('no token');
	let c: Record<string, unknown>;
	try {
		// I-383: GitHub signs its OIDC tokens RS256 only; no other algorithm is accepted.
		({ payload: c } = await jwtVerify(token, keys, {
			issuer: CI_ISSUER,
			audience: CI_AUDIENCE,
			algorithms: ['RS256']
		}));
	} catch {
		throw untrusted('bad signature, issuer, audience or expiry');
	}
	if (c.repository !== CI_REPOSITORY) throw untrusted('repository');
	const sha = String(c.sha ?? '');
	const ref = String(c.ref ?? '');
	const runId = String(c.run_id ?? '');
	if (c.job_workflow_ref !== CI_BILLING_WORKFLOW) throw untrusted('workflow');
	if (!/^[0-9a-f]{40}$/.test(sha)) throw untrusted('sha');
	const asked = c.event_name === 'workflow_dispatch' || c.event_name === 'workflow_run';
	if (!asked || ref !== 'refs/heads/main') throw untrusted('event');
	return { sha, ref, pr: null, event: 'push', runId, branch: 'main', runner: 'billing' };
}
