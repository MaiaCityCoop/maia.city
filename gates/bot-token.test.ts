import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

test('verification never receives App secrets or mints an App token', () => {
	const source = readFileSync('.github/workflows/verify-snapshot.yml', 'utf8');
	const action = readFileSync('.github/actions/snapshot-runner/action.yml', 'utf8');
	const wf = Bun.YAML.parse(source) as {
		jobs: Record<string, { steps: { run?: string }[]; permissions?: unknown }>;
		permissions: unknown;
	};
	for (const phase of ['plan', 'measure', 'report']) {
		const job = wf.jobs[phase];
		expect(job.steps.some((s) => s.run?.endsWith('delivery/runner.ts ' + phase))).toBe(true);
	}
	expect([source, action].join('\n')).not.toMatch(
		/secrets[.\[\s:]|create-github-app-token|MAIA_BOT_|revert-pr\.ts|guilty_/i
	);
	expect(wf.jobs.measure.permissions ?? wf.permissions).toEqual({ contents: 'read' });
});
test('a measurement job carrying an identity token stops before touching candidate code', () => {
	const r = Bun.spawnSync([process.execPath, '--no-env-file', 'delivery/runner.ts', 'measure'], {
		env: {
			PATH: process.env.PATH,
			SNAPSHOT: '1',
			CANDIDATE: 'a'.repeat(40),
			MANIFEST: 'b'.repeat(64),
			ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'fixture'
		}
	});
	expect(r.exitCode).not.toBe(0);
	expect(r.stderr.toString()).toContain('Measurement job has identity permissions');
});
