// The page is served in two ways, each with its own list of files: alone (page/files.ts), which the
// other gates measure, and by the app's bundler (ui/files.ts), which visitors get. A set that only
// one of them hands over is missing in the other without a word: once every famous building far from
// where a phone had opened the city was a plain block, and no gate had seen it.
import { expect, test } from 'bun:test';
import { basename } from 'node:path';
import { files as alone, modules } from '../page/files';

const UI = new URL('../ui/', import.meta.url).pathname;

/** ui/files.ts as the bundler reads it, with the files' names for their addresses. */
async function served(): Promise<Record<string, unknown>> {
	const text = await Bun.file(`${UI}files.ts`).text();
	const plain = text
		.replace(/^import (\w+) from '([^']+)\?[^']*';$/gm, "const $1 = '$2';")
		.replace(/^import \{ modules \}.*$/m, 'const modules = {};')
		.replace(/import\.meta\.glob(<string>)?\(/g, 'glob(')
		.replace('export const files', 'const files');
	const glob = (pattern: string) =>
		Object.fromEntries([...new Bun.Glob(pattern).scanSync(UI)].map((path) => [path, path]));
	const script = new Bun.Transpiler({ loader: 'ts' }).transformSync(plain);
	return new Function('glob', `${script}; return files;`)(glob);
}

/** Every name in the list, as `tiles.stone.landmarks.alter-peter`, and the file it leads to. */
function names(list: unknown, path = ''): Record<string, string> {
	if (typeof list === 'string') return { [path]: basename(list) };
	return Object.assign(
		{},
		...Object.entries(list as object).map(([k, v]) => names(v, path ? `${path}.${k}` : k))
	);
}

test('visitors get every file that the page alone gets, under the same name', async () => {
	const [here, there] = [names(await served()), names(alone)];
	const of = (list: Record<string, string>) =>
		Object.keys(list).filter((name) => !name.startsWith('modules'));
	expect(of(here).length).toBeGreaterThan(300);
	expect(of(there).filter((name) => !(name in here))).toEqual([]);
	expect(of(here).filter((name) => !(name in there))).toEqual([]);
	// The builder is written by each bundler itself; all else is the very same file.
	const other = of(there).filter((name) => here[name] !== there[name] && name !== 'tiles.worker');
	expect(other).toEqual([]);
	expect(Object.keys(modules).length).toBeGreaterThan(2);
});
