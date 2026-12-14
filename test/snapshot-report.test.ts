import { expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { LIVE_API_URL } from '../api/urls';
import { releaseFixture } from './helpers/release-fixture';

test('only an exact committed verdict suppresses reject, including a red that still fails CI', () => {
	const dir = mkdtempSync(join(tmpdir(), 'maia-report-'));
	const key = 'a'.repeat(64);
	const candidate = 'b'.repeat(40);
	const output = join(dir, 'output');
	try {
		mkdirSync(join(dir, 'evidence'));
		writeFileSync(join(dir, 'evidence/release.tar'), releaseFixture(candidate));
		writeFileSync(join(dir, 'evidence/readings.json'), JSON.stringify([{ key, value: 0 }]));
		// Isolate the transport in this subprocess. No credentials or external endpoints.
		writeFileSync(
			join(dir, 'transport.js'),
			`
			globalThis.fetch = async (url, init) => {
				if (url.startsWith('https://issuer.invalid/')) return Response.json({value:'fixture'});
				if (url !== '${LIVE_API_URL}/ci/snapshot.report') throw Error('unexpected endpoint');
				console.log(JSON.parse(init.body).failure ?? 'report');
				return Response.json(JSON.parse(process.env.REPLY), { status: Number(process.env.STATUS) });
			};
		`
		);
		const report = (reply: unknown, status = 200) => {
			writeFileSync(output, '');
			const result = Bun.spawnSync(
				[
					process.execPath,
					'--no-env-file',
					'--preload',
					join(dir, 'transport.js'),
					resolve('delivery/runner.ts'),
					'report'
				],
				{
					cwd: dir,
					env: {
						SNAPSHOT: '1',
						CANDIDATE: candidate,
						MANIFEST: 'c'.repeat(64),
						GITHUB_OUTPUT: output,
						// I-444: no setting moves live's address.
						MAIA_GATE_API: 'https://elsewhere.invalid',
						ACTIONS_ID_TOKEN_REQUEST_URL: 'https://issuer.invalid/?fixture',
						ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'fixture',
						REPLY: JSON.stringify(reply),
						STATUS: String(status)
					}
				}
			);
			expect(result.stdout.toString()).toBe('report\n');
			return { code: result.exitCode, recorded: readFileSync(output, 'utf8') };
		};
		expect(report({ [key]: true })).toEqual({ code: 0, recorded: 'recorded=true\n' });
		expect(report({ [key]: false })).toEqual({ code: 1, recorded: 'recorded=true\n' });
		for (const reply of [{}, { other: true }, { [key]: false, extra: true }, { [key]: 'false' }])
			expect(report(reply)).toEqual({ code: 1, recorded: '' });
		expect(report({ [key]: false }, 409)).toEqual({ code: 1, recorded: '' });
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
