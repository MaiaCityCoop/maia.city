// Called from the trusted workflow checkout only. Each phase has a separate runner.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { audience, report, target } from '../api/snapshot-receipt';
import { sourceHash } from '../api/gates/snapshot';
import { call, oidcToken } from '../scripts/live-call';
import { enterSandbox, install, sandboxPath, syncWorkspace } from '../scripts/gate-sandbox';
import { forProofs, toolchain } from '../scripts/lean';
import { collect, type Assignment } from './verify';

const { SNAPSHOT: snapshot, CANDIDATE: candidate, MANIFEST: manifest } = process.env;
const id = target.parse({ snapshot, candidate, manifest });
const read = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));
switch (process.argv[2]) {
	case 'plan': {
		const checks = await call<Assignment>(await oidcToken(audience(id)), 'snapshot.plan', id);
		if (!checks.checks.length) throw Error('Empty assignment');
		writeFileSync('checks.json', JSON.stringify(checks));
		break;
	}
	case 'measure': {
		if (process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN)
			throw Error('Measurement job has identity permissions');
		const git = (...args: string[]) =>
			execFileSync('git', ['-C', 'ws', ...args], { encoding: 'utf8' }).trim();
		if (git('rev-parse', 'HEAD') !== id.candidate) throw Error('Wrong checkout');
		const assignment = read('checks.json') as Assignment;
		const { checks } = assignment;
		if (!enterSandbox('ws', 'evidence')) throw Error('Sandbox required');
		git('archive', '--format=tar', '--output=../evidence/source.tar', 'HEAD');
		if (!install('ws')) throw Error('Dependency installation failed');
		syncWorkspace('ws');
		process.env.LEAN_CACHE = '/tmp/maia-lean';
		await forProofs(checks.map((c) => c.check));
		if (checks.some((c) => c.check.runner === 'proof')) sandboxPath(await toolchain());
		const readings = await collect('ws', assignment, 2);
		writeFileSync('evidence/readings.json', JSON.stringify(readings));
		break;
	}
	case 'report': {
		const bundle = sourceHash(readFileSync('evidence/source.tar'));
		const result = report.parse({ ...id, bundle, readings: read('evidence/readings.json') });
		const values = await call<Record<string, boolean>>(
			await oidcToken(audience(result)),
			'snapshot.report',
			result
		);
		if (!Object.keys(values).length || !Object.values(values).every((v) => v === true))
			throw Error('Snapshot failed');
		break;
	}
	default:
		throw Error('Unknown phase');
}
