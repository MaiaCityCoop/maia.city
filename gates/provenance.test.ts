// A snapshot's attested archive must match the served API and reviewed candidate.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import {
	verify as verifyRelease,
	WORKFLOW,
	type Statement,
	type Health,
	type Evidence
} from '../api/provenance';
import { useLocal } from '../test/helpers/local';

const read = (f: string) => readFileSync(f, 'utf8');
const COMMIT = 'c'.repeat(40);
const BUNDLE = 'b'.repeat(64);
const archive = 'a'.repeat(64),
	runner = 'f'.repeat(40);
const evidence = { candidate: COMMIT, bundle: BUNDLE, artifact: archive, runner_sha: runner };
const verify = (h: Health, s: Statement[], b: 'live', e: Evidence | null = evidence) =>
	verifyRelease(h, s, b, e);
useLocal('provenance', { env: { MAIA_COMMIT: COMMIT, MAIA_BUNDLE: BUNDLE } });

const statement = (
	over: { commit?: string; path?: string; ref?: string; repo?: string } = {}
): Statement => ({
	subject: [{ name: 'release.tar', digest: { sha256: archive } }],
	predicate: {
		buildDefinition: {
			externalParameters: {
				workflow: {
					ref: over.ref ?? 'refs/heads/main',
					repository: `https://github.com/${over.repo ?? 'MaiaCityCoop/maia.city'}`,
					path: over.path ?? WORKFLOW
				}
			},
			resolvedDependencies: [
				{
					uri: 'git+https://github.com/MaiaCityCoop/maia.city@refs/heads/main',
					digest: { gitCommit: over.commit ?? runner }
				}
			]
		}
	}
});

test('the trusted report attests the archive and stage checks it before observation', () => {
	const report = read(WORKFLOW).split('\n  report:')[1]!;
	for (const required of [
		'id-token: write',
		'attestations: write',
		'actions/attest-build-provenance@v2',
		'subject-path: evidence/release.tar'
	])
		expect(report).toContain(required);
	const stage = read('.github/workflows/stage-snapshot.yml');
	expect(stage).toContain(
		'runner/scripts/provenance.ts evidence/release.tar "$ARTIFACT" "$GITHUB_SHA"'
	);
	expect(stage.indexOf('runner/scripts/provenance.ts')).toBeLessThan(
		stage.indexOf('runner/delivery/observe.ts')
	);
	const script = read('scripts/provenance.ts');
	for (const required of [
		'--source-ref',
		'refs/heads/main',
		'--signer-workflow',
		'--source-digest',
		'--signer-digest',
		'--deny-self-hosted-runners'
	])
		expect(script).toContain(required);
});

test('/health names the bundle it serves next to the commit', async () => {
	const app = (await import('../api/index')).app as {
		request: (path: string) => Promise<Response>;
	};
	const health = (await (await app.request('/health')).json()) as Record<string, unknown>;
	expect([health.commit, health.bundle]).toEqual([COMMIT, BUNDLE]);
});

test('live is accepted only with an attestation from the main verifier for its archive and runner', () => {
	const health = { commit: COMMIT, bundle: BUNDLE };
	expect(verify(health, [statement()], 'live')).toEqual([]);
	for (const e of [
		null,
		{ ...evidence, bundle: archive },
		{ ...evidence, candidate: runner },
		{ ...evidence, artifact: BUNDLE }
	])
		expect(verify(health, [statement()], 'live', e)).toHaveLength(1);
	// One good attestation among others is enough.
	expect(verify(health, [statement({ ref: 'refs/heads/next' }), statement()], 'live')).toEqual([]);
	const one = (s: Statement) => verify(health, [s], 'live')[0] ?? '';
	expect(one(statement({ commit: 'd'.repeat(40) }))).toContain(
		`built from ${'d'.repeat(40)}, expected runner ${runner}`
	);
	expect(one(statement({ path: '.github/workflows/evil.yml' }))).toContain(
		'built by .github/workflows/evil.yml'
	);
	expect(one(statement({ ref: 'refs/heads/next' }))).toContain(
		'built on refs/heads/next, not refs/heads/main'
	);
	expect(one(statement({ repo: 'someone/fork' }))).toContain(
		'built in https://github.com/someone/fork'
	);
	expect(verify(health, [], 'live')).toEqual([
		`no attestation for live's archive sha256:${archive}`
	]);
	const other = { ...statement(), subject: [{ name: 'x', digest: { sha256: 'e'.repeat(64) } }] };
	expect(verify(health, [other], 'live')).toEqual([
		`no attestation for live's archive sha256:${archive}`
	]);
	expect(verify({ commit: COMMIT, bundle: null }, [], 'live')).toEqual([
		'live does not name the bundle it serves'
	]);
	expect(verify({ bundle: BUNDLE }, [statement()], 'live')).toEqual([
		'live does not name the commit it serves'
	]);
});
