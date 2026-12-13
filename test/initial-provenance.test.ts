import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { REPOSITORY } from '../api/urls';
import { releaseFixture } from './helpers/release-fixture';

test('initial archive requires its own trusted main build and matching signed subject', () => {
	const dir = mkdtempSync(join(tmpdir(), 'initial-review-'));
	try {
		const archive = join(dir, 'release.tar');
		const sha = 'a'.repeat(40);
		const bytes = releaseFixture(sha);
		const digest = createHash('sha256').update(bytes).digest('hex');
		writeFileSync(archive, bytes);
		const workflow = {
			repository: `https://github.com/${REPOSITORY}`,
			path: '.github/workflows/initial-build.yml',
			ref: 'refs/heads/main'
		};
		const statement = {
			predicateType: 'https://slsa.dev/provenance/v1',
			subject: [{ name: 'release.tar', digest: { sha256: digest } }],
			predicate: {
				buildDefinition: {
					externalParameters: { workflow },
					resolvedDependencies: [{ digest: { gitCommit: sha } }]
				}
			}
		};
		const pins = [archive, digest, sha];
		const run = (
			args = pins,
			output = JSON.stringify([{ verificationResult: { statement } }]),
			exit = '0'
		) =>
			Bun.spawnSync([process.execPath, '--no-env-file', 'scripts/initial-provenance.ts', ...args], {
				env: { PATH: dir, OUTPUT: output, EXIT: exit }
			}).exitCode;
		expect(run()).not.toBe(0);
		const expected = `attestation verify ${archive} --repo ${REPOSITORY} --signer-workflow ${REPOSITORY}/.github/workflows/initial-build.yml --source-ref refs/heads/main --source-digest ${sha} --signer-digest ${sha} --deny-self-hosted-runners --format json`;
		writeFileSync(
			join(dir, 'gh'),
			`#!/bin/sh
[ "$*" = "${expected}" ] || exit 2
printf '%s' "$OUTPUT"
exit "$EXIT"
`,
			{ mode: 0o700 }
		);
		expect(run()).toBe(0);
		expect(run(pins, undefined, '1')).not.toBe(0);
		for (const bad of ['', '[]', '{}', JSON.stringify([{ statement }])])
			expect(run(pins, bad)).not.toBe(0);
		for (const wrong of [
			{ path: '.github/workflows/verify-snapshot.yml' },
			{ ref: 'refs/heads/next' },
			{ repository: 'https://github.com/other/repo' }
		]) {
			const changed = structuredClone(statement);
			Object.assign(changed.predicate.buildDefinition.externalParameters.workflow, wrong);
			expect(run(pins, JSON.stringify([{ verificationResult: { statement: changed } }]))).not.toBe(
				0
			);
		}
		const output = JSON.stringify([{ verificationResult: { statement } }]);
		for (const token of [digest, sha, statement.predicateType])
			expect(run(pins, output.replace(token, 'wrong'))).not.toBe(0);
		for (const bad of [
			[archive, digest],
			[archive, '', sha],
			[...pins, 'extra']
		])
			expect(run(bad)).not.toBe(0);
		writeFileSync(archive, releaseFixture('b'.repeat(40)));
		expect(run()).not.toBe(0);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
