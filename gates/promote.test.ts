// A merge to main reaches next by itself. Live changes only when a person promotes what next has.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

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
	expect(runs(deploy.jobs.next!)).toContain('scripts/deploy.ts ship next');
	expect(readFileSync('.github/workflows/deploy.yml', 'utf8')).not.toContain('ship live');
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
