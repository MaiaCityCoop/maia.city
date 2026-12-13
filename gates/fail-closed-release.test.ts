import { expect, test } from 'bun:test';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { deployArchive } from '../delivery/deploy-host';
import { rehearsal } from '../test/helpers/deploy-host';
import type { Pool } from 'pg';

test('production cannot deploy without Live authorization, even on a fresh install', async () => {
	for (const error of ['unreachable', 'uninitialized']) {
		const { host, calls } = rehearsal(
			process.cwd(),
			'live',
			'a'.repeat(40),
			'',
			'',
			new Uint8Array()
		);
		const db = {
			connect: async () => {
				throw Error(error);
			}
		} as unknown as Pool;
		await expect(deployArchive(db, 'live', '1', 'missing.tar', host)).rejects.toThrow(error);
		expect(calls).toHaveLength(0);
	}
});
test('provenance requires the exact package under the trusted GitHub workflow and runner', () => {
	const dir = mkdtempSync(join(tmpdir(), 'archive-proof-'));
	try {
		const archive = join(dir, 'release.tar');
		const digest = createHash('sha256').update('verified').digest('hex');
		const runner = 'b'.repeat(40);
		const cli = join(dir, 'gh');
		const run = (args: string[]) =>
			Bun.spawnSync([process.execPath, '--no-env-file', 'scripts/provenance.ts', ...args], {
				env: { PATH: dir }
			}).exitCode;
		writeFileSync(archive, 'verified');
		const args = [archive, digest, runner];
		expect(run(args)).not.toBe(0);
		writeFileSync(cli, '#!/bin/sh\nexit 1\n', { mode: 0o700 });
		expect(run(args)).not.toBe(0);
		const flags = [
			'attestation',
			'verify',
			archive,
			'--repo',
			'MaiaCityCoop/maia.city',
			'--signer-workflow',
			'MaiaCityCoop/maia.city/.github/workflows/verify-snapshot.yml',
			'--source-ref',
			'refs/heads/main',
			'--source-digest',
			runner,
			'--signer-digest',
			runner,
			'--deny-self-hosted-runners'
		];
		writeFileSync(cli, '#!/bin/sh\n[ "$*" = "' + flags.join(' ') + '" ]\n');
		expect(run(args)).toBe(0);
		for (const invalid of [
			[],
			[archive, '', runner],
			[archive, digest],
			[archive, digest, 'c'.repeat(40)],
			[archive, 'x'.repeat(64), runner],
			[archive, '0'.repeat(64), runner],
			[archive, digest, runner, 'extra']
		])
			expect(run(invalid)).not.toBe(0);
		writeFileSync(archive, 'changed');
		expect(run(args)).not.toBe(0);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
