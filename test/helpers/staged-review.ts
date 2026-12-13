import { digest } from '../../api/gates/snapshot';
import type { Local } from './local';

// A verified batch with a distinct stage attestation, using real membership and consent.
export async function stagedReview(sql: Local['sql'], ids: string[]) {
	const candidate = 'f'.repeat(40),
		base = (ids.length === 1 ? 'b' : 'a').repeat(40),
		policy = '1'.repeat(64),
		artifact = '2'.repeat(64),
		manifest = '3'.repeat(64);
	await sql('insert into delivery.policy values($1,array[$1::delivery.digest])', [policy]);
	await sql('insert into delivery.stream(verified,policy,runner) values($1,$2,$3)', [
		candidate,
		policy,
		base
	]);
	const members = await sql(
		`insert into delivery.change(intent,head,review,state)
 select id,lpad(ord::text,40,'0'),$2,'verified' from unnest($1::uuid[]) with ordinality as i(id,ord) returning id`,
		[ids, policy]
	);
	const [{ snapshot }] = await sql(
		`insert into delivery.snapshot(base,policy,members,candidate,manifest,artifact,proof,state,run_id)
 values($1,$2,$3,$4,$5,$6,$2,'green','7') returning id::text as snapshot`,
		[base, policy, members.map((x) => x.id), candidate, manifest, artifact]
	);
	const details = {
		bundle: artifact,
		site: manifest,
		health: digest('deployment', [snapshot, candidate, artifact, 'next', artifact, manifest])
	};
	const evidence = digest('stage', [
		{ snapshot, candidate, manifest, artifact, verifier: '7', details },
		base,
		'8',
		'1'
	]);
	await sql('select delivery.stage($1,$2,$3)', [snapshot, artifact, evidence]);
	await sql(
		`insert into delivery.stage_evidence(snapshot,candidate,manifest,artifact,policy,runner_sha,run_id,attempt,evidence,details)
 values($1,$2,$3,$4,$5,$6,'8','1',$7,$8)`,
		[snapshot, candidate, manifest, artifact, policy, base, evidence, JSON.stringify(details)]
	);
}
