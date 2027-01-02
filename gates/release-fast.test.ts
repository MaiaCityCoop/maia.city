// The way to next takes no longer than it must: code that has just passed every check is not checked
// again after its merge, and a change that cannot reach the 3D city does not wait for the city's
// tests. Whatever is in doubt is tested.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import {
	type Answer,
	type Api,
	loaded,
	modelled,
	reach,
	reachesCity,
	SUITES,
	tested,
	VISITS
} from '../scripts/ci-plan';
import { LANES, PARTS } from '../scripts/ci-lanes';

type Job = {
	needs?: string | string[];
	if?: string;
	permissions?: Record<string, string>;
	outputs?: Record<string, string>;
	strategy?: { matrix: Record<string, unknown> };
	steps?: { run?: string; env?: Record<string, string> }[];
};
const read = (name: string) =>
	(
		Bun.YAML.parse(readFileSync(`.github/workflows/${name}.yml`, 'utf8')) as {
			jobs: Record<string, Job>;
		}
	).jobs;
const [ci, deploy] = [read('ci'), read('deploy')];

const [MAIN, HEAD, MERGE] = ['a'.repeat(40), 'b'.repeat(40), 'c'.repeat(40)];
/** GitHub as it answers after an ordinary merge; `odd` changes single answers. */
const github = (odd: Record<string, Answer> = {}): Api => {
	const says: Record<string, Answer> = {
		[`git/commits/${MERGE}`]: { tree: { sha: 't1' }, parents: [{ sha: MAIN }, { sha: HEAD }] },
		[`git/commits/${HEAD}`]: { tree: { sha: 't1' }, parents: [{ sha: MAIN }] },
		[`compare/${MAIN}...${HEAD}?per_page=1`]: { behind_by: 0 },
		[`actions/workflows/ci.yml/runs?event=pull_request&head_sha=${HEAD}&status=success&per_page=1`]:
			{ total_count: 1 },
		[`actions/workflows/deploy.yml/runs?branch=main&head_sha=${MAIN}&status=success&per_page=1`]: {
			total_count: 1
		},
		...odd
	};
	return (path) => {
		if (!(path in says)) throw new Error(`nobody asked for ${path}`);
		return says[path];
	};
};

test('the merge of a tested head onto the main it was tested with is not tested again', () => {
	expect(tested(github(), MERGE).same).toBe(true);
});

test.each([
	['other code than the head', { [`git/commits/${HEAD}`]: { tree: { sha: 't2' }, parents: [] } }],
	[
		'a head that lacks the newest main',
		{ [`compare/${MAIN}...${HEAD}?per_page=1`]: { behind_by: 1 } }
	],
	['an answer without the number', { [`compare/${MAIN}...${HEAD}?per_page=1`]: {} }],
	[
		'a push without a pull request',
		{ [`git/commits/${MERGE}`]: { tree: { sha: 't1' }, parents: [{ sha: HEAD }] } }
	],
	[
		'a head whose checks did not all pass',
		{
			[`actions/workflows/ci.yml/runs?event=pull_request&head_sha=${HEAD}&status=success&per_page=1`]:
				{ total_count: 0 }
		}
	]
])('%s is tested after the merge', (_, odd) => {
	expect(tested(github(odd as Record<string, Answer>), MERGE).same).toBe(false);
});

test('when GitHub does not answer, everything is tested', () => {
	const silent: Api = () => {
		throw new Error('502');
	};
	expect(tested(silent, MERGE).same).toBe(false);
	expect(reach(silent, 'pull_request', MAIN, ['api/urls.ts'], false).city).toBe(true);
});

test('what cannot reach the city does not wait for it, and all else does', () => {
	expect(reachesCity(['api/urls.ts', 'src/lib/Inbox.svelte', 'gates/x.test.ts', 'README.md'])).toBe(
		false
	);
	for (const path of [
		'munich/engine/city.ts',
		'api/tsconfig.json',
		'src/routes/munich/+page.svelte',
		'src/routes/munich-story/+page.svelte',
		'package.json',
		'bun.lock',
		'vite.config.ts',
		'playwright.config.ts',
		'e2e/whole-city.ts',
		'.github/workflows/ci.yml',
		'scripts/ci-plan.ts',
		'something/new.ts',
		'apifoo.ts'
	])
		expect([path, reachesCity(['api/urls.ts', path])]).toEqual([path, true]);
	// Nothing changed is nothing known.
	expect(reachesCity([])).toBe(true);
});

test('the shell the city is shown in reaches it: whatever its pages load, import by import', () => {
	for (const path of [
		...['src/app.html', 'src/env.ts', 'src/app.d.ts', 'src/hooks.client.ts'],
		...['src/routes/+layout.svelte', 'src/routes/+layout.ts', 'src/lib/SignedIn.svelte'],
		...['src/lib/Auth.svelte', 'src/lib/session.ts', 'src/lib/api.ts', 'src/lib/brand/brand.css'],
		...['src/lib/brand/Button.svelte', 'src/lib/live/idb.ts', 'src/lib/assets/mark.svg']
	])
		expect([path, reachesCity([path])]).toEqual([path, true]);
	for (const path of ['src/lib/MaiaChat.svelte', 'src/routes/profile/+page.svelte'])
		expect([path, reachesCity([path])]).toEqual([path, false]);
	// An import that nobody can follow is a doubt like any other.
	const lost = (file: string) => (file === 'src/lib/SignedIn.svelte' ? "import './gone';" : '');
	expect(() => loaded(['src/lib/SignedIn.svelte'], lost)).toThrow('./gone');
});

test('only a pull request onto a main that has passed everything may leave the city out', () => {
	const app = ['src/lib/Inbox.svelte'];
	expect(reach(github(), 'pull_request', MAIN, app, false)).toMatchObject({
		city: false,
		suites: SUITES
	});
	expect(reach(github(), 'push', MAIN, app, false).city).toBe(true);
	const red = {
		[`actions/workflows/deploy.yml/runs?branch=main&head_sha=${MAIN}&status=success&per_page=1`]: {
			total_count: 0
		}
	};
	expect(reach(github(red), 'pull_request', MAIN, app, false).city).toBe(true);
	const whole = reach(github(), 'pull_request', MAIN, ['munich/engine/city.ts'], false);
	expect(whole).toMatchObject({ city: true, suites: [...SUITES, ...VISITS] });
});

test('while the city is paused no change waits for it, and the app is tested all the same', () => {
	for (const event of ['pull_request', 'push'])
		expect(reach(github(), event, MAIN, ['munich/engine/city.ts'], true)).toMatchObject({
			city: false,
			suites: ['journey', 'app']
		});
});

test('every browser suite there is belongs to one of the two lists', async () => {
	const files = [...new Bun.Glob('*.spec.ts').scanSync('e2e')].map((f) =>
		f.replace('.spec.ts', '')
	);
	expect([...SUITES, ...VISITS].sort()).toEqual(files.sort());
	expect(SUITES).toContain('munich');
});

test('the city takes nothing from the folders that are said not to reach it', async () => {
	const out: string[] = [];
	for await (const file of new Bun.Glob('**/*.{ts,svelte}').scan('munich')) {
		if (file.startsWith('.cache/')) continue;
		const text = await Bun.file(`munich/${file}`).text();
		for (const [, from] of text.matchAll(/(?:from|import)\s*\(?\s*'([.#][^']*)'/g)) {
			const at = from!.startsWith('#')
				? 'src/lib'
				: relative('.', resolve('munich', dirname(file), from!));
			if (!reachesCity([at])) out.push(`${file}: ${from}`);
		}
	}
	for (const file of new Bun.Glob('**/tsconfig*.json').scanSync('munich')) {
		const { extends: from } = Bun.JSONC.parse(readFileSync(`munich/${file}`, 'utf8')) as {
			extends?: string;
		};
		if (from && !reachesCity([relative('.', resolve('munich', dirname(file), from))]))
			out.push(`${file}: ${from}`);
	}
	expect(out).toEqual([]);
});

test('the model is checked unless the change leaves it alone and main has passed everything', () => {
	const asks = (paths: string[], event = 'pull_request', api = github()) =>
		modelled(api, event, MAIN, paths);
	expect(asks(['api/urls.ts', 'gates/actor-model.test.ts', 'src/lib/Inbox.svelte'])).toBe(false);
	for (const path of [
		'gates/proofs/models/ActorEngine.tla',
		'gates/proofs/models/ActorEngine.strict.cfg',
		'scripts/tlc.ts',
		'scripts/ci-plan.ts',
		'.github/workflows/ci.yml',
		'package.json'
	])
		expect([path, asks(['api/urls.ts', path])]).toEqual([path, true]);
	// In doubt it runs: nothing known, no pull request, a main that is not through, no answer.
	expect(asks([])).toBe(true);
	expect(asks(['api/urls.ts'], 'push')).toBe(true);
	const red = {
		[`actions/workflows/deploy.yml/runs?branch=main&head_sha=${MAIN}&status=success&per_page=1`]: {
			total_count: 0
		}
	};
	expect(asks(['api/urls.ts'], 'pull_request', github(red))).toBe(true);
	const silent: Api = () => {
		throw new Error('502');
	};
	expect(asks(['api/urls.ts'], 'pull_request', silent)).toBe(true);
});

test('all lanes run, each on one runner, and every quarter of the tests has its own', () => {
	const { part } = ci.lanes!.strategy!.matrix as { part: string[] };
	expect(part).toEqual(Object.keys(PARTS));
	expect(ci.lanes!.steps!.at(-1)!.run).toBe('bun run ci:lanes ${{ matrix.part }}');
	const shards = LANES.flat().filter((s) => s.startsWith('test '));
	expect(shards.map((s) => s.match(/--shard=(\S+)/)?.[1])).toEqual(
		shards.map((_, i) => `${i + 1}/${shards.length}`)
	);
	expect(LANES.flat().filter((s) => !s.startsWith('test ') && s !== 'munich:types')).toEqual([
		...['lint', 'typecheck', 'build', 'check:neon', 'test:bundle', 'checks', 'engine']
	]);
});

test('the required check lets the city or the model be missing only where the plan says so', () => {
	const { run, env } = ci.ci!.steps![0]!;
	const passes = (changed: Record<string, string>) => {
		const all = { WHAT: 'success', LANES: 'success', MODEL: 'success', PROOFS: 'success' };
		const seen = {
			...all,
			E2E: 'success',
			CITY: 'success',
			REACHED: 'true',
			MODELLED: 'true',
			...changed
		};
		return Bun.spawnSync(['bash', '-eo', 'pipefail', '-c', run!], { env: seen }).exitCode === 0;
	};
	expect(Object.keys(env!).sort()).toEqual(
		['WHAT', 'LANES', 'MODEL', 'PROOFS', 'E2E', 'CITY', 'REACHED', 'MODELLED'].sort()
	);
	expect(ci.ci!.needs).toEqual(['what', 'lanes', 'model', 'proofs', 'e2e', 'city']);
	expect(passes({})).toBe(true);
	expect(passes({ CITY: 'skipped', REACHED: 'false' })).toBe(true);
	expect(passes({ CITY: 'skipped' })).toBe(false);
	expect(passes({ CITY: 'skipped', REACHED: '' })).toBe(false);
	expect(passes({ CITY: 'failure', REACHED: 'false' })).toBe(false);
	expect(passes({ MODEL: 'skipped', MODELLED: 'false' })).toBe(true);
	expect(passes({ MODEL: 'skipped', MODELLED: '' })).toBe(false);
	expect(passes({ MODEL: 'failure', MODELLED: 'false' })).toBe(false);
	for (const one of ['WHAT', 'LANES', 'MODEL', 'PROOFS', 'E2E', 'CITY'])
		for (const end of ['failure', 'cancelled', 'skipped'])
			expect([one, end, passes({ [one]: end })]).toEqual([one, end, false]);
});

test('CI follows the plan', () => {
	expect(ci.what!.steps!.at(-1)!.run).toContain('scripts/ci-plan.ts reach');
	expect(ci.city!.if).toBe("needs.what.outputs.city == 'true'");
	expect(ci.city!.needs).toBe('what');
	expect(ci.model!.if).toBe("needs.what.outputs.model == 'true'");
	expect(ci.model!.needs).toBe('what');
	expect(ci.e2e!.needs).toBe('what');
	expect(ci.e2e!.strategy!.matrix.suite).toBe('${{ fromJSON(needs.what.outputs.suites) }}');
});

test('next takes what passed all checks, before the merge or after it, and nothing else', () => {
	expect(deploy.tested!.steps!.at(-1)!.run).toContain('scripts/ci-plan.ts tested');
	expect(deploy.ci!.needs).toBe('tested');
	expect(deploy.ci!.if).toBe("needs.tested.outputs.same != 'true'");
	expect(deploy.next!.needs).toEqual(['tested', 'ci']);
	const says = (ref: string, same: string, result: string, cancelled = false) => {
		const words = deploy
			.next!.if!.replaceAll('needs.ci.result', JSON.stringify(result))
			.replaceAll('needs.tested.outputs.same', JSON.stringify(same))
			.replaceAll('github.ref', JSON.stringify(ref))
			.replaceAll('cancelled()', String(cancelled));
		return new Function(`return ${words}`)() as boolean;
	};
	const main = 'refs/heads/main';
	expect(says(main, 'true', 'skipped')).toBe(true);
	expect(says(main, 'false', 'success')).toBe(true);
	expect(says(main, 'false', 'skipped')).toBe(false);
	expect(says(main, '', 'skipped')).toBe(false);
	for (const end of ['failure', 'cancelled']) expect(says(main, 'true', end)).toBe(false);
	expect(says('refs/heads/other', 'true', 'skipped')).toBe(false);
	expect(says(main, 'true', 'skipped', true)).toBe(false);
	// A called workflow gets no more rights than its caller has: without this the run cannot start.
	expect(deploy.ci!.permissions).toEqual({ contents: 'read', actions: 'read' });
	expect(ci.what!.permissions).toEqual({ contents: 'read', actions: 'read' });
});

// Without a limit git waits for ever for a server that says nothing: once a job of five minutes sat
// in its checkout until it was cancelled. A fetch that fails, actions/checkout tries again by itself.
test('a checkout that hears nothing from GitHub is given up while there is time to try again', () => {
	for (const name of ['ci', 'deploy']) {
		const all = Bun.YAML.parse(readFileSync(`.github/workflows/${name}.yml`, 'utf8')) as {
			env?: Record<string, string>;
		};
		expect(Number(all.env?.GIT_HTTP_LOW_SPEED_LIMIT)).toBeGreaterThan(0);
		// Three tries and the breaks between them fit into the shortest job with a plan to make.
		expect(Number(all.env?.GIT_HTTP_LOW_SPEED_TIME ?? Infinity)).toBeLessThanOrEqual(60);
	}
});
