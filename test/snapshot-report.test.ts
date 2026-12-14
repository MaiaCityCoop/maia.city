import { expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { SHARES } from '../delivery/verify';
import { releaseFixture } from './helpers/release-fixture';

test('only an exact committed verdict suppresses reject, including a red that still fails CI', () => {
	const dir = mkdtempSync(join(tmpdir(), 'maia-report-'));
	const key = 'a'.repeat(64);
	const candidate = 'b'.repeat(40);
	const output = join(dir, 'output');
	try {
		mkdirSync(join(dir, 'evidence'));
		writeFileSync(join(dir, 'evidence/release.tar'), releaseFixture(candidate));
		const readings = (at: string, shard: string) => {
			mkdirSync(join(dir, at), { recursive: true });
			writeFileSync(join(dir, at, 'readings.json'), JSON.stringify([{ key: shard, value: 0 }]));
		};
		const keys = [key, ...SHARES.map((n) => String(n).repeat(64))];
		keys.forEach((k, n) => readings(n ? `shards/snapshot-readings-${n}` : 'evidence', k));
		const all = (value: unknown) => Object.fromEntries(keys.map((k) => [k, value]));
		// Isolate the transport in this subprocess. No credentials or external endpoints.
		writeFileSync(
			join(dir, 'transport.js'),
			`
			globalThis.fetch = async (url, init) => {
				if (url.startsWith('https://issuer.invalid/')) return Response.json({value:'fixture'});
				if (url.endsWith('/jobs/advance')) return new Response('{}');
				if (url !== 'https://live.invalid/ci/snapshot.report') throw Error('unexpected endpoint');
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
						MAIA_GATE_API: 'https://live.invalid',
						ACTIONS_ID_TOKEN_REQUEST_URL: 'https://issuer.invalid/?fixture',
						ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'fixture',
						REPLY: JSON.stringify(reply),
						STATUS: String(status)
					}
				}
			);
			expect(
				result.stdout
					.toString()
					.split('\n')
					.filter((l) => /^(report|verification)$/.test(l))
			).toEqual(['report']);
			return { code: result.exitCode, recorded: readFileSync(output, 'utf8') };
		};
		expect(report(all(true))).toEqual({ code: 0, recorded: 'recorded=true\n' });
		expect(report({ ...all(true), [key]: false })).toEqual({
			code: 1,
			recorded: 'recorded=true\n'
		});
		for (const reply of [{}, { ...all(true), other: true }, { [key]: false }, all('false')])
			expect(report(reply)).toEqual({ code: 1, recorded: '' });
		expect(report({ [key]: false }, 409)).toEqual({ code: 1, recorded: '' });
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
