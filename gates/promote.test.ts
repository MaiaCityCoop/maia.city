// A merge to main reaches next by itself. Live changes only when a person promotes what next has.
import { expect, test } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

type Step = { run?: string; env?: Record<string, string> };
type Job = {
	uses?: string;
	needs?: string | string[];
	if?: string;
	environment?: { name: string };
	permissions?: Record<string, string>;
	steps?: Step[];
};
type Flow = {
	on: Record<string, unknown>;
	concurrency: { group: string; 'cancel-in-progress': boolean };
	jobs: Record<string, Job>;
};
const read = (name: string) =>
	Bun.YAML.parse(readFileSync(`.github/workflows/${name}.yml`, 'utf8')) as Flow;
const runs = (job: Job) => (job.steps ?? []).flatMap(({ run }) => run ?? []).join('\n');
const deploy = read('deploy');
const promote = read('promote');

test('a push to main ends on next', () => {
	expect(Object.keys(deploy.jobs)).toEqual(['tested', 'ci', 'next']);
	expect(deploy.jobs.next!.needs).toEqual(['tested', 'ci']);
	const steps = deploy.jobs.next!.steps!.map(({ run }) => run ?? '');
	// The site goes out only once the API it needs answers.
	const api = steps.findIndex((s) => s.includes('scripts/deploy.ts api next'));
	const site = steps.findIndex((s) => s.includes('scripts/deploy.ts site next'));
	expect(api).toBeGreaterThan(-1);
	expect(site).toBeGreaterThan(api);
	expect(readFileSync('.github/workflows/deploy.yml', 'utf8')).not.toMatch(/deploy\.ts \w+ live/);
});

test('next is red when its site or its contract fails, though they run side by side', () => {
	const step = deploy.jobs.next!.steps!.find(({ run }) => run?.includes('deploy.ts site next'))!;
	const go = (site: number, contract: number) => {
		const dir = mkdtempSync(join(tmpdir(), 'maia-next-'));
		try {
			mkdirSync(join(dir, 'tools/neon-cli/node_modules/.bin'), { recursive: true });
			writeFileSync(join(dir, 'tools/neon-cli/node_modules/.bin/neon'), '#!/bin/sh\n', {
				mode: 0o755
			});
			const key = '[ -z "$NEXT_PAGES_DEPLOY_KEY" ] || exit 9';
			const bun = `#!/bin/bash\ncase "$*" in *"site next"*) sleep 0.3; touch published; exit ${site};; *contract.test.ts*) ${key}; exit ${contract};; esac\n`;
			writeFileSync(join(dir, 'bun'), bun, { mode: 0o755 });
			const { exitCode } = Bun.spawnSync(['bash', '-eo', 'pipefail', '-c', step.run!], {
				cwd: dir,
				env: {
					PATH: `${dir}:${process.env.PATH}`,
					RUNNER_TEMP: dir,
					NEON_API_KEY: 'x',
					NEXT_PAGES_DEPLOY_KEY: 'y'
				}
			});
			// A contract that fails does not cut the publishing short.
			expect(existsSync(join(dir, 'published'))).toBe(true);
			return exitCode;
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	};
	expect(go(0, 0)).toBe(0);
	expect(go(1, 0)).not.toBe(0);
	expect(go(0, 1)).not.toBe(0);
});

test('only a person starts a promotion, from main, and it is never cancelled half way', () => {
	expect(Object.keys(promote.on)).toEqual(['workflow_dispatch']);
	expect(promote.jobs.live!.if).toBe("github.ref == 'refs/heads/main'");
	expect(promote.jobs.live!.environment!.name).toBe('live');
	expect(runs(promote.jobs.live!)).toContain('scripts/deploy.ts ship live');
	// A waiting promotion must not be pushed out of the queue by the next merge.
	expect(promote.concurrency).toEqual({ group: 'live', 'cancel-in-progress': false });
});

/** Runs the workflow's own check with a stand-in for `gh` that knows `count` finished deploys. */
function tested(count: string, exit = 0) {
	const check = runs(promote.jobs.tested!);
	const gh = `gh() { echo "$*" >&2; echo '${count}'; return ${exit}; }\n`;
	const r = Bun.spawnSync(['bash', '-eo', 'pipefail', '-c', gh + check], {
		env: { PATH: process.env.PATH, GITHUB_REPOSITORY: 'a/b', GITHUB_SHA: 'c'.repeat(40) }
	});
	return { ok: r.exitCode === 0, said: r.stdout.toString(), asked: r.stderr.toString() };
}

test('live takes only a commit that next carries and whose checks there passed', () => {
	expect(promote.jobs.live!.needs).toBe('tested');
	const good = tested('1');
	expect(good.ok).toBe(true);
	expect(good.asked).toContain('repos/a/b/actions/workflows/deploy.yml/runs');
	for (const part of [`head_sha=${'c'.repeat(40)}`, 'status=success', 'branch=main'])
		expect(good.asked).toContain(part);
	expect(tested('0').ok).toBe(false);
	expect(tested('0').said).toContain('::error::');
	expect(tested('', 1).ok).toBe(false);
});
