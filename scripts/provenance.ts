// Bind the complete delivered package to the trusted verifier checkout.
// The verifier runs on main. The candidate itself is inside the verified archive.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { REPOSITORY, snapshotWorkflow } from '../api/urls';

const [path, artifact, runner, ...extra] = process.argv.slice(2);
if (!path || extra.length || !/^[a-f0-9]{64}$/.test(artifact) || !/^[a-f0-9]{40}$/.test(runner))
	throw Error('Expected release archive, SHA-256 and trusted runner SHA');
if (createHash('sha256').update(readFileSync(path)).digest('hex') !== artifact)
	throw Error('Unexpected release archive digest');
const verified = Bun.spawnSync(
	[
		'gh',
		'attestation',
		'verify',
		resolve(path),
		'--repo',
		REPOSITORY,
		'--signer-workflow',
		REPOSITORY + '/.github/workflows/' + snapshotWorkflow,
		'--source-ref',
		'refs/heads/main',
		'--source-digest',
		runner,
		'--signer-digest',
		runner,
		'--deny-self-hosted-runners'
	],
	{ stdout: 'inherit', stderr: 'inherit' }
);
if (verified.exitCode !== 0) throw Error('Missing or invalid archive provenance');
