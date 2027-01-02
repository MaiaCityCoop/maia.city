// Two questions the release asks so that it does not take longer than it must. After a merge: did
// this very code already pass every check? Before one: can the change reach the 3D city, whose tests
// take most of the time? Whatever is in doubt is tested: no answer from GitHub, a file nobody has
// thought of, a main that has not passed itself.
import { appendFileSync, existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** What GitHub says, as far as anybody here reads it. */
export type Answer = {
	tree?: { sha: string };
	parents?: { sha: string }[];
	behind_by?: number;
	total_count?: number;
};
/** Asks GitHub about this repository; throws when there is no answer. */
export type Api = (path: string) => Answer;

/** The 3D city (munich/) is paused: its gates, its types and its browser visits do not run, for any
 * change, and nothing tests what is changed in there. Set to false to have all of it back. */
export const CITY_PAUSED = true;

/** The browser suites every change runs, and the visits that wait for the whole city. */
export const SUITES = ['journey', 'app', 'munich'];
export const VISITS = ['munich-whole', 'munich-sendlinger', 'munich-marien', 'munich-phone'];

/** What the city is not made of and does not use. All else reaches it, new places included. */
const APART = [
	...['api/', 'db/', 'gates/', 'test/', 'scripts/', 'tools/', 'design/', '.claude/', '.vscode/'],
	...['README.md', 'CLAUDE.md', '.env.example', 'neon.ts']
];
/** Exceptions: this plan, and the settings munich/tsconfig.json builds upon. */
const REACHING = ['scripts/ci-plan.ts', 'api/tsconfig.json'];
/** The app's pages other than the city's, and what they are made of; the city's own pages load some
 * of the latter too. */
const APP = /^src\/(lib|routes\/(?!munich)[^/]+)\//;

const among = (list: readonly string[], path: string) =>
	list.some((start) => (start.endsWith('/') ? path.startsWith(start) : path === start));

const IMPORT =
	/^\s*(?:import|export)\s(?!type\s)[^;'"]*?\bfrom\s*['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]|@import\s+(?:url\()?['"]([^'"]+)['"]/gm;
const isFile = (path: string) => existsSync(path) && statSync(path).isFile();

/** Whatever these files of the app load, import by import. Read afresh every time, so that no list
 * can fall behind; an import that leads nowhere throws. The city's own files need no following. */
export function loaded(
	from: readonly string[],
	read = (file: string) => readFileSync(file, 'utf8')
): Set<string> {
	const all = new Set(from);
	for (const file of all) {
		if (!/\.(ts|js|svelte|css)$/.test(file)) continue;
		for (const [, ...names] of read(file).matchAll(IMPORT)) {
			const name = names.find(Boolean)!.replace(/[?].*$/, '');
			if (!/^(\.|#lib)/.test(name)) continue;
			const at = name[0] === '#' ? name.replace('#', 'src/') : join(dirname(file), name);
			const found = [at, `${at}.ts`, `${at}.svelte`, `${at}/index.ts`, `${at}/index.js`].find(
				isFile
			);
			if (!found) throw new Error(`${file} loads ${name}, which is nowhere`);
			if (!found.startsWith('munich/')) all.add(found);
		}
	}
	return all;
}
/** What the city's pages stand in and load. */
function shell(): Set<string> {
	const pages = ['+layout*', 'munich*/**/*'].flatMap((all) => [
		...new Bun.Glob(`src/routes/${all}`).scanSync('.')
	]);
	if (pages.length < 5) throw new Error(`only ${pages.length} pages of the city found`);
	return loaded(pages);
}

export function reachesCity(paths: readonly string[]): boolean {
	const rest = paths.filter((path) => !among(APART, path) || REACHING.includes(path));
	if (!paths.length || rest.some((path) => !APP.test(path))) return true;
	const ours = rest.length ? shell() : new Set();
	return rest.some((path) => ours.has(path));
}

/** What the model check reads and is started by; it uses nothing else of the repository. */
const MODEL = [
	...['gates/proofs/models/', 'scripts/tlc.ts', 'scripts/ci-plan.ts'],
	...['.github/workflows/ci.yml', 'package.json']
];

const passed = (api: Api, flow: string, query: string): boolean =>
	(api(`actions/workflows/${flow}.yml/runs?${query}&status=success&per_page=1`).total_count ?? 0) >=
	1;

/** True when `sha` merges a head that has passed CI, holds the same files as that head, and that
 * head already held all of main: then what CI has tested is this, byte for byte. */
export function tested(api: Api, sha: string): { same: boolean; why: string } {
	const no = (why: string) => ({ same: false, why });
	try {
		const merge = api(`git/commits/${sha}`);
		const [main, head, more] = (merge.parents ?? []).map((p) => p.sha);
		if (!main || !head || more) return no('this is not the merge of a pull request');
		const tree = api(`git/commits/${head}`).tree?.sha;
		if (!tree || tree !== merge.tree?.sha) return no('the merge holds other files than its head');
		if (api(`compare/${main}...${head}?per_page=1`).behind_by !== 0)
			return no('the head was tested without the newest main');
		if (!passed(api, 'ci', `event=pull_request&head_sha=${head}`))
			return no(`CI has not passed on ${head}`);
		return { same: true, why: `CI has passed on ${head}, and the merge holds the same files` };
	} catch (error) {
		return no(`no answer from GitHub: ${error}`);
	}
}

/** What CI runs. The city may be left out only in a pull request onto a main that has itself passed
 * everything on its way to next, so that nothing untested can stay behind. */
export function reach(
	api: Api,
	event: string,
	main: string,
	paths: readonly string[],
	paused = CITY_PAUSED
) {
	if (paused) {
		const suites = SUITES.filter((suite) => !suite.startsWith('munich'));
		return { city: false, suites, why: 'the city is paused (CITY_PAUSED)' };
	}
	const plan = (city: boolean, why: string) => ({
		city,
		suites: city ? [...SUITES, ...VISITS] : SUITES,
		why
	});
	if (event !== 'pull_request') return plan(true, `everything on ${event}`);
	try {
		if (reachesCity(paths)) return plan(true, 'the change can reach the city');
		return passed(api, 'deploy', `branch=main&head_sha=${main}`)
			? plan(false, 'the change cannot reach the city, and main has passed everything')
			: plan(true, 'main has not passed everything yet');
	} catch (error) {
		return plan(true, `in doubt: ${error}`);
	}
}

/** Whether CI checks the model of the actor engine: always, but for a pull request that leaves it
 * as it is on a main that has passed everything. */
export function modelled(api: Api, event: string, main: string, paths: readonly string[]): boolean {
	if (event !== 'pull_request' || !paths.length) return true;
	if (paths.some((path) => among(MODEL, path))) return true;
	try {
		return !passed(api, 'deploy', `branch=main&head_sha=${main}`);
	} catch (error) {
		console.log(`The model in doubt: ${error}`);
		return true;
	}
}

const out = (command: string[]): string => {
	const r = Bun.spawnSync(command);
	if (r.exitCode !== 0) throw new Error(`${command.slice(0, 2).join(' ')}: ${r.stderr}`);
	return r.stdout.toString();
};

/** The files a pull request changes; empty when that cannot be told. A file that moved counts at
 * both places. HEAD is GitHub's trial merge, its first parent the main it was merged onto. */
function change(): { main: string; paths: string[] } {
	try {
		const [, main, head, more] = out(['git', 'rev-list', '--parents', '-n1', 'HEAD'])
			.trim()
			.split(' ');
		if (!main || !head || more) return { main: '', paths: [] };
		const names = out(['git', 'diff', '--name-only', '--no-renames', '-z', main, 'HEAD']);
		return { main, paths: names.split('\0').filter(Boolean) };
	} catch (error) {
		console.log(String(error));
		return { main: '', paths: [] };
	}
}

if (import.meta.main) {
	const { GITHUB_REPOSITORY, GITHUB_SHA, GITHUB_EVENT_NAME, GITHUB_OUTPUT } = process.env;
	const api: Api = (path) => JSON.parse(out(['gh', 'api', `repos/${GITHUB_REPOSITORY}/${path}`]));
	const say = (name: string, value: unknown) =>
		appendFileSync(GITHUB_OUTPUT!, `${name}=${value}\n`);
	const asked = process.argv[2];
	if (asked === 'tested') {
		const { same, why } = tested(api, GITHUB_SHA!);
		console.log(`${same ? 'Straight to next' : 'All checks again'}: ${why}.`);
		say('same', same);
	} else if (asked === 'reach') {
		const { main, paths } = change();
		const { city, suites, why } = reach(api, GITHUB_EVENT_NAME!, main, paths);
		console.log(`${city ? 'Everything' : 'All but the city'}: ${why}.`);
		say('city', city);
		say('suites', JSON.stringify(suites));
		const model = modelled(api, GITHUB_EVENT_NAME!, main, paths);
		console.log(`The model is ${model ? 'checked' : 'as main has it: not checked again'}.`);
		say('model', model);
	} else throw new Error(`ci-plan.ts tested | reach, not ${asked}`);
}
