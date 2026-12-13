import { strict as assert } from 'node:assert';
import { CLAIM_LOCK } from '../api/ops/tx';
import { CI_REPOSITORY } from '../api/ci';
import { digest } from '../api/gates/snapshot';
import { dispatchSnapshot, stageWorkflow } from '../api/ops/snapshot';
import { exerciseFixture, hash } from './exercise-fixture';
import { verifier } from './exercise-verifier';
import { composeNext } from './compose';

const fixture = await exerciseFixture();
try {
	const {
		db,
		dir,
		git,
		one,
		rows,
		admit,
		heads,
		other,
		change,
		next,
		publish,
		base,
		lines,
		manifestOf,
		inspect,
		sign,
		batches,
		submit
	} = fixture;
	const { finish, exercised } = verifier(fixture);
	// Start at first admission, after fixture construction. Use the monotonic clock for elapsed
	// time and the database event clock for membership counts. Never extrapolate this burst.
	const { since } = await one('select clock_timestamp()::text as since');
	const admissionStart = performance.now();
	const ids = await Promise.all(heads.map((h) => admit(h)));
	assert.equal(new Set(ids).size, 65);
	const bad = await admit(other);
	await admit(change(66, 1), [bad]);
	const integrationStart = performance.now();
	const attempts = await Promise.all(Array.from({ length: 16 }, next));
	const leases = attempts.filter((j) => j !== null);
	assert.equal(leases.length, 1);
	let merged = 0;
	for (let job: Awaited<ReturnType<typeof next>> = leases[0]; job; job = await next()) {
		if (job.tip) {
			const parents: string[] = git(
				'rev-list',
				'--first-parent',
				'--reverse',
				'--format=%s',
				'--no-commit-header',
				base + '..' + job.tip
			).split('\n');
			assert.deepEqual(
				parents.slice(merged),
				job.members
					.filter((id) => !job.conflicts.includes(id))
					.map((id) => 'Integrate change ' + id)
			);
			await finish(job.id, job.tip, true);
			merged += job.members.length - job.conflicts.length;
		}
	}
	assert.equal(merged, 65);
	const integrated = performance.now();
	const firstRef = 'refs/heads/maia/snapshots/' + leases[0].id;
	const initial = git('ls-remote', 'origin', firstRef);
	assert.equal(initial, leases[0].tip + '\t' + firstRef);
	await assert.rejects(publish(leases[0].id, base), /Snapshot Git operation failed/);
	assert.equal(git('ls-remote', 'origin', firstRef), initial);
	console.log('Live policy and Git inventory verified. Bare remote refused snapshot replacement.');
	const state = async () => (await one('select verified from delivery.stream')).verified;
	const good = await state();
	assert.equal(
		git('show', good + ':shared.ts'),
		lines
			.map((l, i) => (i < 65 ? l.replace('= 0', '= 1') : l))
			.join('')
			.trim()
	);
	assert.equal((await one("select id from delivery.change where state='conflict'")).id, bad);
	assert.equal(
		(await one("select count(*)::int as n from delivery.change where state='ready'")).n,
		1
	);
	console.log(
		'65 independent edits to shared.ts verified, 1 conflict held, 1 dependent waiting, 16 competing selectors produced 1 lease'
	);
	const latestGreen = () =>
		one(
			"select id,candidate,artifact,manifest from delivery.snapshot where state='green' order by id desc limit 1"
		);
	const previous = await latestGreen();
	const stale = await one('select delivery.stage($1,$2,$3) as consent', [
		previous.id,
		previous.artifact,
		hash('first stage')
	]);
	assert.equal((await one('select jsonb_array_length(members) as n from delivery.pending')).n, 65);
	// An abandoned job cannot overwrite a later result. A red group is isolated by subdivision.
	const head = change(70, 1);
	const recovered = await admit(head);
	const abandoned = await next();
	assert(abandoned?.tip);
	let starts = 0;
	const lost = async () => {
		starts++;
		throw Error('response lost');
	};
	await assert.rejects(dispatchSnapshot(db, abandoned.id, lost), /response lost/);
	assert.equal(await dispatchSnapshot(db, abandoned.id, lost), false);
	assert.equal(starts, 1);
	await rows("update delivery.snapshot set deadline=now()-interval '1 minute' where id=$1", [
		abandoned.id
	]);
	await assert.rejects(
		rows("select delivery.compose($1,'{}',$2,$3,'{}')", [
			abandoned.id,
			abandoned.tip,
			manifestOf(abandoned.tip)
		])
	);
	const failing = await admit(change(67, 1));
	const sibling = await admit(change(69, 1));
	let split = false;
	for (let i = 0; i < 4; i++) {
		const j = await next();
		assert(j?.tip);
		const { tip } = j;
		const prior = await state();
		const pass = !j.members.includes(failing);
		if (j.members.length > 1) split = true;
		await finish(j.id, tip, pass);
		if (!pass) assert.equal(await state(), prior);
	}
	assert(split);
	assert.equal(
		(await one('select state from delivery.change where id=$1', [sibling])).state,
		'verified'
	);
	assert.equal(
		(await one('select state from delivery.change where id=$1', [failing])).state,
		'failed'
	);
	assert.equal(
		(await one('select state from delivery.change where id=$1', [recovered])).state,
		'verified'
	);
	console.log(
		'Expired lease recovered, red batch split, failing member held, healthy sibling verified'
	);
	assert.equal(exercised.size, 2);
	console.log(
		'Trusted plan and report commands passed over loopback HTTP for green and red snapshots'
	);
	const latest = await latestGreen();
	const { id, candidate, artifact } = latest;
	const stage = (bundle: string) =>
		one('select delivery.stage($1,$2,$3) as consent', [id, bundle, hash('stage')]);
	const authorize = (digest: string) =>
		rows('select delivery.authorize($1,$2,$3)', [id, digest, hash('fixture receipt')]);
	const observe = (tip: string, client: Pick<typeof db, 'query'> = db) =>
		client.query('select delivery.observe($1,$2,$3,$4)', [id, tip, artifact, hash('health')]);
	const count = async (phase: string) =>
		(await one('select count(*)::int as n from delivery.board where phase=$1', [phase])).n;
	assert.equal(await count('ready to sign'), 0);
	await assert.rejects(
		rows('select delivery.stage($1,$2,$3)', [previous.id, previous.artifact, hash('first stage')]),
		/stale stage/
	);
	await assert.rejects(
		rows('select delivery.authorize($1,$2,$3)', [previous.id, stale.consent, hash('obsolete')]),
		/stale release/
	);
	await assert.rejects(stage(hash('wrong artifact')));
	const bundleHash = hash('bundle'),
		site = hash('manifest');
	const staged = {
		snapshot: id,
		candidate,
		manifest: latest.manifest,
		artifact,
		verifier: id,
		details: {
			bundle: bundleHash,
			site,
			health: digest('deployment', [id, candidate, artifact, 'next', bundleHash, site])
		}
	};
	const identity = {
		workflow_ref: stageWorkflow,
		environment: 'next',
		sub: 'repo:' + CI_REPOSITORY + ':environment:next',
		run_id: '991'
	};

	const submitStage = (jwt: string) => submit(jwt, staged, 'live', 'stage');
	assert.equal((await submitStage(await sign(staged))).status, 401);
	assert.equal((await submitStage(await sign(staged, { ...identity, run_id: id }))).status, 401);
	assert.equal(
		(await submitStage(await sign(staged, { ...identity, environment: 'other' }))).status,
		401
	);
	const stageJwt = await sign(staged, identity);
	const stageStart = performance.now();
	const response = await submitStage(stageJwt);
	const stagedAt = performance.now();
	assert.equal(response.status, 200);
	assert.equal((await submitStage(stageJwt)).status, 409);
	const receipt = ((await response.json()) as { receipt: string }).receipt;
	const { consent } = await one('select consent from delivery.pending where staged=$1', [receipt]);
	assert.deepEqual(batches, [20, 20, 20, 7]);
	assert.equal(await count('ready to sign'), 67);
	const { members } = await one('select members from delivery.pending');
	assert.deepEqual(
		members.map((m: { id: string }) => m.id).sort(),
		[...ids, recovered, sibling].sort()
	);
	// Even a change to an earlier batch's review invalidates consent.
	const original = await one('select review from delivery.change where id=$1', [ids[0]]);
	await rows('update delivery.change set review=$2 where id=$1', [ids[0], hash('changed review')]);
	await assert.rejects(authorize(consent), /stage evidence changed/);
	await rows('update delivery.change set review=$2 where id=$1', [ids[0], original.review]);
	// A covered holder and an unrelated conflict must both survive rejected observations.
	await rows(
		`insert into claim(intent_id,holder,expires_at)
 select intent,'held',now()+interval '1 hour' from delivery.change where id in ($1,$2)`,
		[ids[0], bad]
	);
	const holders = async () =>
		(
			await rows(`select c.id from claim h join delivery.change c on c.intent=h.intent_id
 where h.holder is not null and h.expires_at>clock_timestamp()`)
		)
			.map((r) => r.id)
			.sort();
	await assert.rejects(observe(candidate));
	await assert.rejects(authorize(hash('wrong consent')));
	const approvalStart = performance.now();
	await authorize(consent);
	const approvedAt = performance.now();
	await assert.rejects(authorize(consent));
	await assert.rejects(observe(base));
	await assert.rejects(
		rows('select delivery.observe($1,$2,$3,$4)', [
			previous.id,
			previous.candidate,
			previous.artifact,
			hash('health')
		]),
		/unexpected deployment/
	);
	await assert.rejects(
		rows('select delivery.observe($1,$2,$3,$4)', [
			id,
			candidate,
			previous.artifact,
			hash('health')
		]),
		/unexpected deployment/
	);
	assert.equal(await count('deploying'), 67);
	assert.deepEqual(await holders(), [ids[0], bad].sort());
	// Acquire a new member claim while the observer waits on the exact claim lock.
	const writer = await db.connect();
	const observer = await db.connect();
	const member = members.find((m: { id: string }) => m.id === sibling).intent;
	const observationStart = performance.now();
	try {
		const [{ pid }] = (await observer.query('select pg_backend_pid() as pid')).rows;
		await writer.query('begin');
		await writer.query(`select pg_advisory_xact_lock(${CLAIM_LOCK('$1::uuid::text')})`, [member]);
		const result = observe(candidate, observer).then(
			() => null,
			(error: Error) => error
		);
		const until = performance.now() + 5000;
		while (
			!(
				await writer.query(
					`select 1 from pg_locks where pid=$1 and locktype='advisory' and mode='ExclusiveLock'
 and not granted and pg_backend_pid()=any(pg_blocking_pids(pid))`,
					[pid]
				)
			).rowCount
		)
			assert(performance.now() < until, 'Observation never waited for the member claim');
		await writer.query('select from delivery.stream for share nowait');
		await writer.query("insert into claim values ($1,'racing',now()+interval '1 hour')", [member]);
		await writer.query('commit');
		assert.equal(await result, null);
	} finally {
		writer.release(true);
		observer.release(true);
	}
	const observedAt = performance.now();
	assert.deepEqual(await holders(), [bad]);
	assert.equal(
		(
			await one(
				'select count(*)::int as n from claim where holder is null and expires_at<=clock_timestamp()'
			)
		).n,
		2
	);
	console.log(
		'Observation waited for claim acquisition, ended both covered leases and preserved the conflict claim.'
	);
	await assert.rejects(observe(candidate), /unexpected deployment/);
	await assert.rejects(stage(artifact), /stale stage/);
	assert.equal(
		(await one('select delivery.members_through($1) as remaining', [id])).remaining,
		null
	);
	assert.equal(await count('live'), 67);
	assert.equal(await count('building'), 3);
	console.log(
		'Consent covered 67 changes across batches. Stale stages, altered reviews, replay and mismatched deployment refused.'
	);

	const totals = await one('select * from delivery.rates($1,clock_timestamp())', [since]);
	assert.equal(totals.admitted, 70);
	assert.equal(totals.verified, merged + 2);
	assert.equal(totals.observed, members.length);
	assert.equal(totals.releases, 1);
	const elapsed = observedAt - admissionStart;
	console.log(
		JSON.stringify({
			scope:
				'Disposable PostgreSQL, local Git and loopback verifier. Fixture reviews, gates, archive, receipt and health. No hosted CI, human passkey or deployment.',
			totals,
			initialVerified: merged,
			wallMs: {
				initialAdmissions: integrationStart - admissionStart,
				initialIntegrationAndVerification: integrated - integrationStart,
				cumulativeStageAndReview: stagedAt - stageStart,
				fixtureApproval: approvedAt - approvalStart,
				fixtureObservation: observedAt - observationStart,
				firstAdmissionThroughObservationIncludingRecoveryAndNegativeControls: elapsed
			},
			localBurstReached60WithinOneHour: totals.observed >= 60 && elapsed <= 3600000
		})
	);

	await admit(change(0, 3));
	const empty = await next();
	assert(empty && !empty.tip && empty.conflicts.length === 1);
	assert.equal(
		await one('select key from forge_outbox where key=$1', ['snapshot:' + empty.id]),
		undefined
	);
	await admit(change(85, 1));
	// An inventory error ends only the current composition lease. No ten-minute wait.
	await assert.rejects(
		composeNext(
			db,
			dir,
			async () => {
				throw Error('inventory unavailable');
			},
			publish
		),
		/inventory unavailable/
	);
	assert.equal(
		(
			await one(
				'select deadline<=clock_timestamp() as expired from delivery.snapshot j join delivery.stream s on j.id=s.active'
			)
		).expired,
		true
	);
	await assert.rejects(
		composeNext(db, dir, inspect, async (id, tip) => {
			await assert.rejects(
				rows("select delivery.compose($1,'{99999}',$2,$3,'{}')", [id, tip, manifestOf(tip)]),
				/invalid conflicts/
			);
			await rows("update delivery.snapshot set deadline=now()-interval '1 minute' where id=$1", [
				id
			]);
			const renewed = await next();
			assert(renewed?.tip && renewed.id !== id);
			assert.equal(
				await one('select key from forge_outbox where key=$1', ['snapshot:' + id]),
				undefined
			);
			return publish(id, tip);
		}),
		/stale snapshot/
	);
	console.log('Conflict-only batch skipped publication and stale publication could not dispatch');
} finally {
	await fixture.close();
}
