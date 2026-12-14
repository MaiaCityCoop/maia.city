import { releaseFixture } from '../test/helpers/release-fixture';
import { verifyArtifact } from './artifact';
import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { collect, type SnapshotAssignment } from './verify';
import { verdicts, sourceHash } from '../api/gates/snapshot';
import { LIVE_API_URL } from '../api/urls';
import {
	dispatchSnapshot,
	snapshotResponse,
	audience,
	type Target,
	type Report
} from '../api/ops/snapshot';
import { hash, type Exercise } from './exercise-fixture';

async function assign(f: Exercise, id: string, tip: string, m: string) {
	const { submit, db, dir, git, one, rows, sign, tasks, checks, work } = f;
	const identity = { snapshot: id, candidate: tip, manifest: m };
	const planToken = await sign(identity);
	const fetchPlan = () => submit(planToken, identity, 'live', 'plan');
	const queued = await one('select body from forge_outbox where key=$1', ['snapshot:' + id]);
	assert.deepEqual(queued.body, { kind: 'dispatch', snapshot: id });
	assert.equal((await fetchPlan()).status, 409);
	await assert.rejects(rows('select delivery.assign($1,$2)', [id, id]), /invalid assignment/);
	const dispatch = () =>
		dispatchSnapshot(db, id, async (input) => {
			assert.deepEqual(input, identity);
			return id;
		});
	assert.deepEqual((await Promise.all([dispatch(), dispatch()])).sort(), [false, true]);
	await assert.rejects(rows('select delivery.assign($1,$2)', [id, id]), /invalid assignment/);
	const stale = { ...identity, manifest: hash('stale') };
	assert.equal((await submit(await sign(stale), stale, 'live', 'plan')).status, 409);
	const response = await fetchPlan();
	assert.equal(response.status, 200);
	const assigned = (await response.json()) as SnapshotAssignment;
	assert.deepEqual(assigned.checks.map((g) => g.key).sort(), tasks.map((g) => g.key).sort());
	const first = assigned.checks.find((g) => g.key === tasks[0].key)!;
	const mount = join(dir, first.path);
	assert.deepEqual(Object.keys(assigned).sort(), ['checks', 'protectedCount']);
	assert.equal(assigned.protectedCount, checks.length);
	assert.deepEqual(
		assigned.checks
			.slice(0, assigned.protectedCount)
			.map((g) => g.key)
			.sort(),
		work.required
	);
	rmSync(mount);
	await assert.rejects(collect(dir, assigned, 2), /Missing source/);
	writeFileSync(mount, 'fake');
	await assert.rejects(collect(dir, assigned, 2), /Source mismatch/);
	git('restore', '--source=' + tip, '--worktree', '--', first.path);
	const readings = await collect(dir, assigned, 2);
	assert.equal(sourceHash(readFileSync(mount)), first.check.source);

	return { identity, planToken, assigned, readings };
}

async function verifyCli(
	f: Exercise,
	identity: Target,
	planToken: string,
	payload: Report,
	token: string,
	assigned: SnapshotAssignment,
	evidence: string,
	ok: boolean
) {
	const { db, dir, keys } = f;
	const { snapshot: id, candidate: tip, manifest: m } = identity;
	const { readings } = payload;
	// Exercise the actual trusted job CLI across HTTP. Only the issuer and identity are fixtures.
	const secret = randomUUID();
	const server = Bun.serve({
		hostname: '127.0.0.1',
		port: 0,
		async fetch(req) {
			const url = new URL(req.url);
			if (url.pathname === '/token') {
				if (req.headers.get('authorization') !== 'Bearer ' + secret)
					return new Response(null, { status: 401 });
				const aud = url.searchParams.get('audience');
				if (aud === audience(identity)) return Response.json({ value: planToken });
				if (aud === audience(payload)) return Response.json({ value: token });
				return new Response(null, { status: 400 });
			}
			return snapshotResponse(req, true, () => db, keys);
		}
	});
	// The CLI calls live's fixed address. Its fetch is the seam: live's requests reach this server.
	const transport = join(dir, 'transport.js');
	writeFileSync(
		transport,
		`const real = globalThis.fetch;
globalThis.fetch = (url, init) =>
	real(String(url).replace(${JSON.stringify(LIVE_API_URL)}, ${JSON.stringify(server.url.origin)}), init);
`
	);
	const cli = async (phase: string) => {
		const child = Bun.spawn(
			[
				process.execPath,
				'--no-env-file',
				'--preload',
				transport,
				join(import.meta.dir, 'runner.ts'),
				phase
			],
			{
				cwd: dir,
				env: {
					SNAPSHOT: id,
					CANDIDATE: tip,
					MANIFEST: m,
					ACTIONS_ID_TOKEN_REQUEST_URL: server.url.origin + '/token?test=1',
					ACTIONS_ID_TOKEN_REQUEST_TOKEN: secret
				},
				stderr: 'pipe'
			}
		);
		const log = await new Response(child.stderr).text();
		return { code: await child.exited, log };
	};
	try {
		const planned = await cli('plan');
		assert.equal(planned.code, 0, planned.log);
		assert.deepEqual(JSON.parse(readFileSync(join(dir, 'checks.json'), 'utf8')), assigned);
		writeFileSync(join(evidence, 'readings.json'), JSON.stringify(readings));
		const sent = await cli('report');
		assert.equal(sent.code, ok ? 0 : 1, sent.log);
		if (!ok) assert.match(sent.log, /Snapshot failed/);
	} finally {
		await server.stop(true);
	}
}

export function verifier(f: Exercise) {
	const { manifestOf, dir, file, git, submit, sign, one, work } = f;
	const exercised = new Set<boolean>();
	const finish = async (id: string, tip: string, ok: boolean) => {
		const m = manifestOf(tip);
		writeFileSync(file, git('show', tip + ':shared.ts') + '\n');
		const evidence = join(dir, 'evidence');
		mkdirSync(evidence, { recursive: true });
		const archive = join(evidence, 'release.tar');
		writeFileSync(archive, releaseFixture(tip));
		const bundle = verifyArtifact(archive, tip);
		const { identity, planToken, assigned, readings } = await assign(f, id, tip, m);
		const refused = async (status: number, jwt: string, body: unknown = payload, env = 'live') =>
			assert.equal((await submit(jwt, body, env)).status, status);
		assert.throws(() => verdicts(work, readings.slice(1), id, m, bundle));
		assert.throws(() => verdicts(work, [...readings, readings[0]], id, m, bundle));
		const payload = { snapshot: id, candidate: tip, manifest: m, bundle, readings };
		const token = await sign(payload);
		await refused(404, token, payload, 'next');
		await refused(401, '');
		await refused(400, token, {});
		await refused(401, planToken, payload);
		await refused(401, token, { ...payload, bundle: hash('wrong') });
		await refused(401, token, { ...payload, readings: readings.slice(1) });
		await refused(409, await sign(payload, { sha: tip, workflow_sha: tip }));
		const duplicate = { ...payload, readings: [...readings, readings[0]] };
		await refused(400, await sign(duplicate), duplicate);
		const missing = { ...payload, readings: readings.slice(1) };
		await refused(400, await sign(missing), missing);
		await refused(409, await sign(payload, { run_attempt: '2' }));
		await refused(401, await sign(payload, { workflow_ref: 'wrong' }));
		let accepted: Record<string, boolean>;
		if (!exercised.has(ok)) {
			await verifyCli(f, identity, planToken, payload, token, assigned, evidence, ok);
			accepted = verdicts(work, readings, id, m, bundle).results;
			exercised.add(ok);
		} else {
			const responses = await Promise.all([submit(token, payload), submit(token, payload)]);

			assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409]);
			accepted = (await responses.find((r) => r.ok)!.json()) as Record<string, boolean>;
			assert.equal(Object.values(accepted).every(Boolean), ok);
		}
		await refused(409, token);
		const stored = await one('select readings,verdicts from delivery.snapshot where id=$1', [id]);
		assert.deepEqual(stored.readings, readings);
		assert.deepEqual(stored.verdicts, accepted);
	};

	return { finish, exercised };
}
