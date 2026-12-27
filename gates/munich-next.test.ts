// The 3D city is tried out on next before it is merged: each push to its branch puts the site, and
// only the site, on next once CI is green. Live never sees it, and people come in with an account.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const FILE = '.github/workflows/munich-next.yml';
const text = readFileSync(FILE, 'utf8');
type Step = { run?: string; env?: Record<string, string> };
type Job = {
	uses?: string;
	needs?: string;
	environment?: { name: string; url: string };
	steps?: Step[];
};
const flow = Bun.YAML.parse(text) as {
	on: Record<string, { branches?: string[] } | null>;
	permissions: Record<string, string>;
	concurrency: { group: string };
	jobs: Record<string, Job>;
};

test('only a push to the branch of the city starts it, never a pull request of a stranger', () => {
	expect(Object.keys(flow.on)).toEqual(['push']);
	expect(flow.on.push!.branches).toEqual(['aven/eloquent-wozniak-vci4ni']);
	expect(flow.permissions).toEqual({ contents: 'read' });
	// It may not push a waiting deploy of main out of that queue.
	expect(flow.concurrency.group).not.toBe('deploy');
});

test('the site goes to next after CI, with the one key it needs', () => {
	expect(Object.keys(flow.jobs)).toEqual(['ci', 'next']);
	const { ci, next } = flow.jobs as { ci: Job; next: Job };
	expect(ci.uses).toBe('./.github/workflows/ci.yml');
	expect(next.needs).toBe('ci');
	expect(next.environment).toEqual({ name: 'next', url: 'https://next.maia.city/munich/' });
	const runs = next.steps!.flatMap(({ run }) => run ?? []).join('\n');
	expect(runs).toContain('scripts/deploy.ts build next');
	expect(runs).toContain('scripts/deploy.ts site next');
	expect(runs).not.toContain('ship');
	expect([...text.matchAll(/secrets\.(\w+)/g)].map(([, name]) => name)).toEqual([
		'NEXT_PAGES_DEPLOY_KEY'
	]);
});

test('a site without its API goes to next and never to live', () => {
	const { exitCode, stderr } = Bun.spawnSync(
		['bun', '--no-env-file', 'scripts/deploy.ts', 'site', 'live'],
		{ env: { PATH: process.env.PATH, GITHUB_SHA: 'a'.repeat(40) } }
	);
	expect(exitCode).toBe(1);
	expect(stderr.toString()).toContain('Only next takes a site alone');
});

test('both views of the city ask for an account before they load', () => {
	for (const route of ['munich', 'munich-story']) {
		const page = readFileSync(`src/routes/${route}/+page.svelte`, 'utf8');
		expect(page).toMatch(/<SignedIn>\s*<Munich view="\w+" \/>\s*<\/SignedIn>/);
	}
});
