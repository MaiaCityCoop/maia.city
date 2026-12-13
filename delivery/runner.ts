import { verifySupport } from './support';
// Called from the trusted workflow checkout only. Each phase has a separate runner.
import { checkout } from './checkout';
import { buildRelease } from './build';
import { appendFileSync, chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { audience, rejection, report, target } from '../api/ops/snapshot';
import { verifyArtifact } from './artifact';
import { call, oidcToken } from '../scripts/live-call';
import { enterSandbox, install, sandboxPath, syncWorkspace } from '../scripts/gate-sandbox';
import { forProofs, toolchain } from '../scripts/lean';
import { verifyManifest } from './runtime';
import { collect, type Assignment, type SnapshotAssignment } from './verify';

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
		const assignment = read('checks.json') as SnapshotAssignment;
		const { checks } = assignment;
		const inventory = checkout('ws', id.candidate, checks);
		if (!enterSandbox('ws', 'evidence')) throw Error('Sandbox required');
		verifySupport(
			'ws',
			id.candidate,
			checks.slice(0, assignment.protectedCount),
			'runner',
			process.env.GITHUB_SHA ?? ''
		);
		verifyManifest('ws', id.manifest, assignment, inventory);
		if (!install('ws')) throw Error('Dependency installation failed');
		buildRelease('ws', 'evidence/release.tar', id.candidate);
		syncWorkspace('ws');
		// Never trust a pre-existing toolchain. Each run verifies the pinned archive before use.
		process.env.LEAN_CACHE = mkdtempSync('/tmp/maia-lean-');
		chmodSync(process.env.LEAN_CACHE, 0o755);
		await forProofs(checks.map((c) => c.check));
		if (checks.some((c) => c.check.runner === 'proof')) sandboxPath(await toolchain());
		const readings = await collect('ws', assignment, 2);
		writeFileSync('evidence/readings.json', JSON.stringify(readings));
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
		const result = report.parse({ ...id, bundle, readings: read('evidence/readings.json') });
		const values = await call<Record<string, boolean>>(
			await oidcToken(audience(result)),
			'snapshot.report',
			result
		);
		// Live replies only after committing the verdicts. A measured red still fails
		// the job, but no longer needs a second call to release the consumed lease.
		const keys = new Set(result.readings.map((r) => r.key));
		if (
			keys.size !== result.readings.length ||
			Object.keys(values).length !== keys.size ||
			[...keys].some((key) => typeof values[key] !== 'boolean')
		)
			throw Error('Invalid verdicts');
		if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, 'recorded=true\n');
		if (Object.values(values).includes(false)) throw Error('Snapshot failed');
		break;
	}
	default:
		throw Error('Unknown phase');
}
