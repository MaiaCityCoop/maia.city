// Disposable, read-only workflow. No Live plan, report, attestation or deployment.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { digest, manifest, verdicts, type Plan } from '../api/gates/snapshot';
import { report } from '../api/ops/snapshot';
import { verifyArtifact } from './artifact';
import { review } from './rehearse';
import { snapshotInputs } from './runtime';
import type { SnapshotAssignment } from './verify';

export function checkRehearsal(
	p: Plan,
	candidate: string,
	fingerprint: string,
	archive: string,
	readings: unknown
) {
	const bundle = verifyArtifact(archive, candidate);
	const result = report.parse({
		snapshot: '1',
		candidate,
		manifest: fingerprint,
		bundle,
		readings
	});
	const { results } = verdicts(p, result.readings, result.snapshot, fingerprint, bundle);
	const failed = [...p.protected, ...p.candidate].filter((c) => !results[c.key]).map((c) => c.path);
	if (failed.length) throw Error('Failed checks ' + JSON.stringify(failed));
	return {
		candidate,
		policy: p.policy,
		manifest: fingerprint,
		bundle,
		passed: result.readings.length
	};
}

if (import.meta.main) {
	if (process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN || process.env.ACTIONS_ID_TOKEN_REQUEST_URL)
		throw Error('Identity forbidden in rehearsal');
	const git = (repo: string, ref: string) =>
		execFileSync('git', ['-C', repo, 'rev-parse', ref], { encoding: 'utf8' }).trim();
	const candidate = git('runner', 'HEAD');
	const { p } = review('ws', candidate, 'preview.json');
	const fingerprint = manifest(p, {
		...snapshotInputs('ws', candidate),
		tree: digest('tree', git('ws', 'HEAD^{tree}'))
	});
	const assignment: SnapshotAssignment = {
		checks: [...p.protected, ...p.candidate],
		protectedCount: p.protected.length
	};
	writeFileSync('checks.json', JSON.stringify(assignment), { flag: 'wx' });
	console.log(
		JSON.stringify({
			candidate,
			policy: p.policy,
			required: p.required.length,
			extra: p.candidate.length
		})
	);
	execFileSync(process.execPath, ['--no-env-file', 'runner/delivery/runner.ts', 'measure'], {
		stdio: 'inherit',
		env: {
			PATH: process.env.PATH,
			HOME: process.env.HOME,
			MAIA_GATE_SANDBOX: '1',
			GITHUB_SHA: candidate,
			CANDIDATE: candidate,
			SNAPSHOT: '1',
			MANIFEST: fingerprint
		}
	});
	const readings = JSON.parse(readFileSync('evidence/readings.json', 'utf8'));
	console.log(
		JSON.stringify(checkRehearsal(p, candidate, fingerprint, 'evidence/release.tar', readings))
	);
}
