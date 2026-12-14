import { verifySupport } from './support';
// Called from the trusted workflow checkout only. Each phase has a separate runner.
import { checkout } from './checkout';
import { buildRelease } from './build';
import { appendFileSync, chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import type { Reading } from '../api/gates/snapshot';
import { audience, rejection, report, target } from '../api/ops/snapshot';
import { verifyArtifact } from './artifact';
import { call, oidcToken } from '../scripts/live-call';
import { enterSandbox, install, sandboxPath, syncWorkspace } from '../scripts/gate-sandbox';
import { forProofs, toolchain } from '../scripts/lean';
import { verifyManifest } from './runtime';
import {
	collect,
	collectOld,
	joinReadings,
	SHARES,
	shardOf,
	type Assignment,
	type SnapshotAssignment
} from './verify';
import { stopwatch, wakeLive } from './pace';

const { SNAPSHOT: snapshot, CANDIDATE: candidate, MANIFEST: manifest } = process.env;
const id = target.parse({ snapshot, candidate, manifest });
const read = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));
switch (process.argv[2]) {
	case 'plan': {
		const checks = await call<Assignment>(await oidcToken(audience(id)), 'snapshot.plan', id);
		if (!checks.checks.length) throw Error('Empty assignment');
		writeFileSync('checks.json', JSON.stringify(checks));
		break;
	}
	case 'measure': {
		if (process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN)
			throw Error('Measurement job has identity permissions');
		const all = read('checks.json') as SnapshotAssignment;
		const took = stopwatch();
		const inventory = checkout('ws', id.candidate, all.checks);
		if (!enterSandbox('ws', 'evidence')) throw Error('Sandbox required');
		verifySupport(
			'ws',
			id.candidate,
			all.checks.slice(0, all.protectedCount),
			'runner',
			process.env.GITHUB_SHA ?? ''
		);
		verifyManifest('ws', id.manifest, all, inventory);
		// Every runner checked the whole assignment. From here each does its own share of it.
		const shard = Number(process.env.SHARD || Number.NaN);
		const checks = shardOf([...all.checks, ...(all.old ?? [])], shard);
		const decides = new Set(all.checks.map((c) => c.key));
		const assignment: Assignment = { checks: checks.filter((c) => decides.has(c.key)) };
		const old = (all.old ?? []).filter((o) => checks.some((c) => c.key === o.key));
		if (!install('ws')) throw Error('Dependency installation failed');
		took('checkout, sandbox, install');
		if (shard === 0) {
			buildRelease('ws', 'evidence/release.tar', id.candidate);
			took('build');
		}
		syncWorkspace('ws');
		took('sync');
		// Never trust a pre-existing toolchain. Each run verifies the pinned archive before use.
		process.env.LEAN_CACHE = mkdtempSync('/tmp/maia-lean-');
		chmodSync(process.env.LEAN_CACHE, 0o755);
		await forProofs(checks.map((c) => c.check));
		if (checks.some((c) => c.check.runner === 'proof')) sandboxPath(await toolchain());
		took('proof tools');
		const readings: Reading[] = await collect('ws', assignment, 2);
		took(assignment.checks.length + ' checks');
		// Last and alone: an old version can no longer touch what decides.
		const informs = await collectOld('ws', old);
		took(old.length + ' old versions');
		writeFileSync('evidence/readings.json', JSON.stringify(readings));
		writeFileSync('evidence/old.json', JSON.stringify(informs));
		break;
	}
	case 'verify':
		verifyArtifact('evidence/release.tar', id.candidate);
		break;
	case 'reject': {
		const failure = rejection.parse({ ...id, failure: 'verification' });
		await call(await oidcToken(audience(failure)), 'snapshot.report', failure);
		break;
	}
	case 'report': {
		const bundle = verifyArtifact('evidence/release.tar', id.candidate);
		const parts = ['evidence', ...SHARES.map((n) => `shards/snapshot-readings-${n}`)];
		const decides = joinReadings(parts.map((dir) => read(dir + '/readings.json')));
		// I-488: the old versions of replaced Security checks, apart from what decides. They only
		// inform the signer: Live keeps them and answers no verdict for them.
		const informs = parts.flatMap((dir) => read(dir + '/old.json') as Reading[]);
		const readings = [...decides, ...informs];
		if (new Set(readings.map((r) => r.key)).size !== readings.length)
			throw Error('Repeated evidence');
		const result = report.parse({ ...id, bundle, readings });
		const values = await call<Record<string, boolean>>(
			await oidcToken(audience(result)),
			'snapshot.report',
			result
		);
		// Live replies only after committing the verdicts. A measured red still fails
		// the job, but no longer needs a second call to release the consumed lease.
		if (
			Object.keys(values).length !== decides.length ||
			decides.some(({ key }) => typeof values[key] !== 'boolean')
		)
			throw Error('Invalid verdicts');
		if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, 'recorded=true\n');
		await wakeLive();
		if (Object.values(values).includes(false)) throw Error('Snapshot failed');
		break;
	}
	default:
		throw Error('Unknown phase');
}
