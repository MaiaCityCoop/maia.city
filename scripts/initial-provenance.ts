// Initial archive provenance only. This cannot authorize or install a release.
import { resolve } from 'node:path';
import { REPO, StatementSchema } from '../api/provenance';
import { verifyArtifact } from '../delivery/artifact';

const [path, digest, sha, ...extra] = process.argv.slice(2);
if (
	!path ||
	extra.length ||
	!/^[a-f0-9]{64}$/.test(digest) ||
	!/^(?!0{40}$)[a-f0-9]{40}$/.test(sha)
)
	throw Error('Expected initial archive, SHA-256 and reviewed main SHA');
const workflow = '.github/workflows/initial-build.yml';
const ref = 'refs/heads/main';
verifyArtifact(path, sha, digest);
const result = Bun.spawnSync(
	[
		'gh',
		'attestation',
		'verify',
		resolve(path),
		'--repo',
		REPO,
		'--signer-workflow',
		`${REPO}/${workflow}`,
		'--source-ref',
		ref,
		'--source-digest',
		sha,
		'--signer-digest',
		sha,
		'--deny-self-hosted-runners',
		'--format',
		'json'
	],
	{ stderr: 'inherit' }
);
if (result.exitCode !== 0) throw Error('Initial archive attestation failed');
const verified: unknown = JSON.parse(result.stdout.toString());
if (
	!Array.isArray(verified) ||
	!verified.some((row) => {
		const statement = row?.verificationResult?.statement;
		const parsed = StatementSchema.safeParse(statement);
		if (!parsed.success || statement.predicateType !== 'https://slsa.dev/provenance/v1')
			return false;
		const { subject, predicate } = parsed.data;
		const { externalParameters, resolvedDependencies } = predicate.buildDefinition;
		const w = externalParameters.workflow;
		return (
			subject.length === 1 &&
			subject[0].digest.sha256 === digest &&
			w.repository === `https://github.com/${REPO}` &&
			w.path === workflow &&
			w.ref === ref &&
			resolvedDependencies.some((d) => d.digest.gitCommit === sha)
		);
	})
)
	throw Error('Missing matching initial archive provenance');
verifyArtifact(path, sha, digest);
