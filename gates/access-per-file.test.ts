// Adding a capability touches one file in api/access: its area's declaration, where it
// also names the groups that hold it. A replay of a week of main and found the shared access
// registries conflicting 9 times (groups.json 4, the matrix golden 3, capabilities.json 2). Pinned:
//   - a capability `<area>.<rest>` is declared in api/access/capabilities/<area>.json, with its own
//     `groups`; every file there is loaded (the index misses none, invents none);
//   - groups.json says who is in which group and what a group includes, and grants nothing: no
//     capability name appears in it, nor in the index;
//   - the one registry every capability shared is gone (capabilities.json, matrix.json);
//   - the golden matrix is one file per capability, test/golden/access/<capability>.json, the
//     groups that hold it (includes followed), and none for a capability that is gone.
import { expect, test } from 'bun:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { declared, matrix } from '../api/access';

const DIR = 'api/access/capabilities';
const GOLDEN = 'test/golden/access';
const read = (f: string) => JSON.parse(readFileSync(f, 'utf8'));
const areas = () =>
	existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith('.json')) : ([] as string[]);

test('the shared registries are gone', () => {
	expect(existsSync('api/access/capabilities.json')).toBe(false);
	expect(existsSync(`${GOLDEN}/matrix.json`)).toBe(false);
});

test('each capability is declared in its area file, with the groups that hold it', () => {
	expect(areas().length).toBeGreaterThan(10);
	const fromFiles: Record<string, unknown> = {};
	for (const f of areas()) {
		const area = f.replace(/\.json$/, '');
		for (const [name, spec] of Object.entries(read(`${DIR}/${f}`) as Record<string, any>)) {
			expect(name.split('.')[0], `${name} in ${f}`).toBe(area);
			expect(Array.isArray(spec.groups), `${name}.groups`).toBe(true);
			fromFiles[name] = spec;
		}
	}
	// The index loads exactly the files: none missed, none added elsewhere.
	expect(declared() as Record<string, unknown>).toEqual(fromFiles);
});

test('groups.json and the index grant nothing: no capability is named there', () => {
	const groups = read('api/access/groups.json');
	for (const g of Object.values(groups.groups) as Record<string, unknown>[])
		expect(g.grants, JSON.stringify(g)).toBeUndefined();
	const index = readFileSync(`${DIR}/index.ts`, 'utf8');
	const text = JSON.stringify(groups);
	for (const name of Object.keys(declared())) {
		expect(text.includes(`"${name}"`), `groups.json names ${name}`).toBe(false);
		expect(index.includes(`'${name}'`), `index names ${name}`).toBe(false);
	}
});

test('the golden matrix is one file per capability', () => {
	const m = matrix();
	const want = new Map<string, string[]>();
	for (const name of Object.keys(declared()))
		want.set(
			`${name}.json`,
			Object.keys(m)
				.filter((g) => m[g]!.includes(name))
				.sort()
		);
	const have = existsSync(GOLDEN) ? readdirSync(GOLDEN).filter((f) => f.endsWith('.json')) : [];
	expect(have.sort()).toEqual([...want.keys()].sort());
	for (const [f, holders] of want) expect(read(`${GOLDEN}/${f}`), f).toEqual(holders);
});
