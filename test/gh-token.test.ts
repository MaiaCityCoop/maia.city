// Read-only GitHub CLI calls still need a scoped job token.
import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';

type Step = { name?: string; run?: string; env?: Record<string, string> };
type Wf = {
	env?: Record<string, string>;
	jobs: Record<string, { env?: Record<string, string>; steps?: Step[] }>;
};

/** Our scripts that call gh themselves, directly. */
const usesGh = (script: string) => {
	const src = readFileSync(script, 'utf8');
	return /from '\.\/gh'|\['gh',|'gh'\]|spawnSync\(\['gh'/.test(src);
};
const callsGh = (run: string) =>
	/(^|\s)gh\s/.test(run) ||
	[...run.matchAll(/bun (scripts\/[\w-]+\.ts)/g)].some(([, s]) => usesGh(s));

test('every step that calls gh gets GH_TOKEN', () => {
	const missing: string[] = [];
	for (const f of readdirSync('.github/workflows').filter((f) => /\.ya?ml$/.test(f))) {
		const wf = Bun.YAML.parse(readFileSync(`.github/workflows/${f}`, 'utf8')) as Wf;
		for (const [name, job] of Object.entries(wf.jobs ?? {}))
			for (const s of job.steps ?? []) {
				if (!s.run || !callsGh(s.run)) continue;
				const token = s.env?.GH_TOKEN ?? job.env?.GH_TOKEN ?? wf.env?.GH_TOKEN;
				if (!token) missing.push(`${f} ${name}: ${s.name ?? s.run.slice(0, 40)}`);
			}
	}
	expect(missing).toEqual([]);
});

test('no workflow mints an App token', () => {
	for (const file of readdirSync('.github/workflows'))
		expect(readFileSync('.github/workflows/' + file, 'utf8')).not.toContain(
			'create-github-app-token'
		);
});
