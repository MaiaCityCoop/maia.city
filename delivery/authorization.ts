// Trusted Live reader only. Re-select immediately before deployment. This
// decision is neither a lease nor permission to execute code in the archive.
import { isDeepStrictEqual } from 'node:util';
import type { Pool } from 'pg';
import { prepareDeployment } from './deploy';
import { digest, restore, verdicts, type Reading } from '../api/gates/snapshot';
import { stageReport } from '../api/ops/snapshot';

type Evidence = Parameters<typeof restore>[0] & {
	candidate: string;
	manifest: string;
	artifact: string;
	verifier: string;
	runner: string;
	readings: Reading[];
	proof: string;
	results: Record<string, boolean>;
	details: unknown;
	stage_run: string;
	staged: string;
	signature: string;
	signed_payload: unknown;
	nonce: string;
	signed_by: string;
	credential_id: string;
	assertion: unknown;
};

const identity = stageReport.omit({ details: true });

function validateSelector(env: 'next' | 'live', snapshot: string) {
	if (
		(env !== 'next' && env !== 'live') ||
		typeof snapshot !== 'string' ||
		!/^[1-9][0-9]{0,18}$/.test(snapshot) ||
		BigInt(snapshot) > 9223372036854775807n
	)
		throw Error('Invalid release selector');
}

// One statement, so authorization, membership and evidence use one database
// snapshot. New green batches may queue behind a signed, unobserved release.
export async function selectAuthorization(
	db: Pick<Pool, 'query'>,
	env: 'next' | 'live',
	snapshot: string
) {
	validateSelector(env, snapshot);
	const { rows } = await db.query<Evidence>(
		`
 select j.candidate,j.manifest,j.artifact,j.run_id as verifier,s.runner,
 j.policy,p.required::text[] as required,j.extra::text[] as extra,
 (select jsonb_agg(jsonb_build_object('key',o.key,'mount',o.mount,'path',o.location,'check',o.spec))
  from delivery.obligation o where o.key=any(p.required || j.extra)) as definitions,
 j.readings,j.proof,j.verdicts as results,e.details,e.run_id as stage_run,r.staged,
 r.receipt as signature,r.signed_payload,r.nonce,r.signed_by,r.credential_id,r.assertion
 from delivery.snapshot j
 join delivery.stream s on s.policy=j.policy and s.runner=j.runner_sha
 join delivery.policy p on p.digest=j.policy
 left join delivery.release r on r.snapshot=j.id
 left join delivery.stage_evidence e on e.snapshot=j.id
 where j.id=$1 and j.state='green' and j.attempt='1' and j.requested_at is not null
 and not exists(select from public.release where state='pending')
 and (
 ($2='next' and r.snapshot is null and exists(select from delivery.stageable where id=j.id))
 or
 ($2='live' and r.receipt is not null and r.observed is null and r.signed_at is not null
  and r.signed_by=r.challenge_user and r.challenge is null and r.nonce is not null
  and r.credential_id=r.assertion->>'id' and r.assertion->>'type'='public-key'
  and not exists(select from delivery.release where snapshot>j.id and receipt is not null)
  and r.members=delivery.members_through(j.id) and jsonb_array_length(r.members)>0
  and e.run_id<>j.run_id and e.attempt='1' and e.runner_sha=s.runner
  and e.candidate=j.candidate and e.manifest=j.manifest and e.artifact=j.artifact
  and e.policy=j.policy and e.evidence=r.staged
  and r.consent=encode(sha256(convert_to(jsonb_build_array('maia.city/live',j.id,j.base,
    j.candidate,j.policy,j.manifest,j.artifact,j.proof,j.verdicts,r.staged,r.members)::text,'UTF8')),'hex')
  and r.signed_payload->'members'=r.members
  and r.signed_payload @> jsonb_build_object('id',r.id,'snapshot',j.id::text,'candidate',j.candidate,
   'manifest',j.manifest,'artifact',j.artifact,'verifier',j.run_id,'policy',j.policy,
   'staged',r.staged,'consent',r.consent,'stage',jsonb_build_object('run_id',e.run_id,
    'attempt',e.attempt,'runner_sha',e.runner_sha,'evidence',e.evidence,'details',e.details)))
 )`,
		[snapshot, env]
	);
	if (rows.length !== 1) throw Error('Release unavailable or unauthorized');
	const row = rows[0];
	const { candidate, manifest, artifact, verifier, runner } = row;
	const target = identity.parse({ snapshot, candidate, manifest, artifact, verifier });
	const { proof, results } = verdicts(restore(row), row.readings, snapshot, manifest, artifact);
	if (
		proof !== row.proof ||
		Object.keys(results).length !== Object.keys(row.results).length ||
		Object.keys(results).some((key) => !results[key] || row.results[key] !== true)
	)
		throw Error('Invalid verification evidence');
	if (env === 'next') return Object.freeze({ ...target, env, runner });
	const report = stageReport.parse({ ...target, details: row.details });
	const { bundle, site, health } = report.details;
	if (
		health !== digest('deployment', [snapshot, candidate, artifact, 'next', bundle, site]) ||
		row.staged !== digest('stage', [report, runner, row.stage_run, '1'])
	)
		throw Error('Invalid stage evidence');
	// Live already verified the WebAuthn assertion. Rebind the persisted receipt
	// without returning the signer's private review or authenticator data.
	const signature = digest('live-signature', [
		digest('live-release', row.signed_payload),
		row.nonce,
		row.signed_by,
		row.credential_id,
		row.assertion
	]);
	if (signature !== row.signature) throw Error('Invalid signature receipt');
	return Object.freeze({ ...target, env, runner, signature, bundle, site });
}

// Refuse overlaps even when a single-connection pool would otherwise queue
// another local request. PostgreSQL coordinates independent trusted hosts.
const busy = new Set<'next' | 'live'>();
type Authorization = Awaited<ReturnType<typeof selectAuthorization>>;
type Prepared = ReturnType<typeof prepareDeployment>;

// This is a bounded preflight, not a durable deployment lease. Only a trusted
// callback may use the private directory. Finish all reads before returning
// and honor cancellation on connection loss. Never forward the Live reader's credentials.
export async function withDeploymentPreflight<T>(
	db: Pool,
	env: 'next' | 'live',
	snapshot: string,
	archivePath: string,
	trustedRoot: string,
	use: (
		plan: Prepared,
		authorization: Authorization,
		signal: AbortSignal,
		confirm: () => Promise<void>
	) => Promise<T>
) {
	validateSelector(env, snapshot);
	if (busy.has(env)) throw Error('Deployment target busy');
	busy.add(env);
	try {
		const client = await db.connect();
		const stop = new AbortController();
		const lost = () => stop.abort(Error('Deployment lock lost'));
		client.on('error', lost);
		client.on('end', lost);
		let released = false;
		try {
			await client.query('begin read only');
			const lock = await client.query<{ held: boolean }>(
				'select pg_try_advisory_xact_lock(hashtextextended($1,0)) as held',
				['maia.city/deployment/' + env]
			);
			if (lock.rows[0]?.held !== true) throw Error('Deployment target busy');
			const before = await selectAuthorization(client, env, snapshot);
			const plan = prepareDeployment(archivePath, before, trustedRoot);
			try {
				const confirm = async () => {
					stop.signal.throwIfAborted();
					const latest = await selectAuthorization(client, env, snapshot);
					if (!isDeepStrictEqual(before, latest)) throw Error('Deployment authorization changed');
					stop.signal.throwIfAborted();
				};
				if (before.env === 'live' && (plan.bundle !== before.bundle || plan.site !== before.site))
					throw Error('Package differs from staged bytes');
				await confirm();
				stop.signal.throwIfAborted();
				const result = await use(plan, before, stop.signal, confirm);
				stop.signal.throwIfAborted();
				return result;
			} finally {
				plan.cleanup();
			}
		} finally {
			try {
				await client.query('rollback');
				released = true;
			} finally {
				client.off('error', lost);
				client.off('end', lost);
				client.release(!released);
			}
		}
	} finally {
		busy.delete(env);
	}
}
