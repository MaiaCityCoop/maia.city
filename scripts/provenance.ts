// Bind the complete delivered package to the trusted verifier checkout.
// The verifier runs on main. The candidate itself is inside the verified archive.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { REPOSITORY, snapshotWorkflow } from '../api/urls';

export function attestation(phase: 'initial' | 'snapshot') {
	const [path, digest, sha, ...extra] = process.argv.slice(2);
	if (
		!path ||
		extra.length ||
		!/^[a-f0-9]{64}$/.test(digest) ||
		!/^(?!0{40}$)[a-f0-9]{40}$/.test(sha)
	)
		throw Error('Expected release archive, SHA-256 and trusted main SHA');
	const ref = 'refs/heads/main';
	const workflow = `.github/workflows/${phase === 'initial' ? 'initial-build.yml' : snapshotWorkflow}`;
	const command = [
		'gh',
		'attestation',
		'verify',
		resolve(path),
		'--repo',
		REPOSITORY,
		'--signer-workflow',
		`${REPOSITORY}/${workflow}`,
		'--source-ref',
		ref,
		'--source-digest',
		sha,
		'--signer-digest',
		sha,
		'--deny-self-hosted-runners'
	];
	return { path, digest, sha, ref, workflow, command };
}

if (import.meta.main) {
	const { path, digest, command } = attestation('snapshot');
	if (createHash('sha256').update(readFileSync(path)).digest('hex') !== digest)
		throw Error('Unexpected release archive digest');
	const verified = Bun.spawnSync(command, {
		stdout: 'inherit',
		stderr: 'inherit'
	});
	if (verified.exitCode !== 0) throw Error('Missing or invalid archive provenance');
}
