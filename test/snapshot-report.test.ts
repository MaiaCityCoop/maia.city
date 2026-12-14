import { expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { SHARES } from '../delivery/verify';
import { releaseFixture } from './helpers/release-fixture';

/** One shard's evidence, as the measuring step writes it. */
function saveReadings(dir: string, decides: unknown[], informs: unknown[]) {
	writeFileSync(join(dir, 'readings.json'), JSON.stringify(decides));
	writeFileSync(join(dir, 'old.json'), JSON.stringify(informs));
}

test('the measuring step keeps old versions apart from what decides', () => {
	const runner = readFileSync('delivery/runner.ts', 'utf8');
	const step = runner.slice(runner.indexOf("case 'measure'"), runner.indexOf("case 'verify'"));
	expect(step.match(/readings\.push|collectOld\(.*|writeFileSync\('evidence.*/g)).toEqual([
		"collectOld('ws', old);",
		"writeFileSync('evidence/readings.json', JSON.stringify(readings));",
		"writeFileSync('evidence/old.json', JSON.stringify(informs));"
	]);
});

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
			saveReadings(join(dir, at), [{ key: shard, value: 0 }], []);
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
				const body = JSON.parse(init.body);
				require('node:fs').writeFileSync('sent.json', JSON.stringify(body.readings ?? null));
				console.log(body.failure ?? 'report');
				return Response.json(JSON.parse(process.env.REPLY), { status: Number(process.env.STATUS) });
			};
		`
		);
		const report = (reply: unknown, status = 200, sent = ['report']) => {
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
			).toEqual(sent);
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

		// I-488: a replaced Security check runs in its old version too. It decides nothing, so Live
		// answers no verdict for it, and the run still ends green.
		const [first, third] = ['e'.repeat(64), 'f'.repeat(64)];
		const shard3 = join(dir, 'shards/snapshot-readings-3');
		const decides = keys.map((k) => ({ key: k, value: 0 }));
		const informs = [
			{ key: first, value: 1 },
			{ key: third, value: null }
		];
		saveReadings(join(dir, 'evidence'), [decides[0]], [informs[0]]);
		saveReadings(shard3, [decides[3]], [informs[1]]);
		expect(report(all(true))).toEqual({ code: 0, recorded: 'recorded=true\n' });
		// Live gets every one of them: what decides, and what each shard's old versions said.
		expect(JSON.parse(readFileSync(join(dir, 'sent.json'), 'utf8'))).toEqual([
			...decides,
			...informs
		]);
		expect(report({ ...all(true), [key]: false })).toEqual({
			code: 1,
			recorded: 'recorded=true\n'
		});
		const { [key]: _, ...short } = all(true);
		for (const reply of [short, { ...short, [first]: true }, { ...all(true), [first]: true }])
			expect(report(reply)).toEqual({ code: 1, recorded: '' });
		// A check that decides is no old version as well, and evidence without a whole list is not
		// whole. Neither reaches Live, which would record a result this run cannot confirm.
		for (const wrong of [[decides[0]], informs[1], null]) {
			writeFileSync(join(shard3, 'old.json'), JSON.stringify(wrong));
			expect(report(all(true), 200, [])).toEqual({ code: 1, recorded: '' });
		}
		rmSync(join(shard3, 'old.json'));
		expect(report(all(true), 200, [])).toEqual({ code: 1, recorded: '' });
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
