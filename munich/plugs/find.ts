// Finds plugs and slots by looking into their folders. No list of them is kept by hand or committed,
// so a hundred branches that each add one have nothing to clash over. For Bun: gates, tools and the
// stand-alone page, which has to work without a net. The app fetches a plug by its name: served().
import { type BunPlugin, Glob } from 'bun';
import type { Files } from './index';
import type { Slot } from './slot';

const HERE = new URL('./', import.meta.url).pathname;
export const KEPT = `${HERE}kept`;

const paths = (folder: string): string[] => [...new Glob('*/*.json').scanSync(folder)].sort();

export const files = (folder = KEPT): Files =>
	Object.fromEntries(paths(folder).map((path) => [path, () => import(`${folder}/${path}`)]));

/** The files that hold slots, and what is in one of them: whatever it exports that has a promise. */
export const slotFiles = (folder = `${HERE}slots`): string[] =>
	[...new Glob('*.ts').scanSync(folder)].sort().map((file) => `${folder}/${file}`);
export const slotsIn = async (file: string): Promise<Slot<any>[]> =>
	Object.values(await import(file)).filter((s): s is Slot => !!(s as Slot | null)?.own);

/** Every slot there is. A file somebody is still writing is told and left out, so it stops nobody. */
export async function slots(
	folder?: string,
	say: (trouble: string) => void = console.warn
): Promise<Slot<any>[]> {
	const all = slotFiles(folder).map((file) =>
		slotsIn(file).catch((error) => {
			say(`${file} does not load: ${error}`);
			return [];
		})
	);
	return (await Promise.all(all)).flat();
}

/**
 * What the main branch holds in the folder of kept plugs, by git alone, or null where git knows no
 * main branch. A pull request is checked out as a merge, and main is its first parent.
 */
export function onMain(folder = KEPT): Set<string> | null {
	for (const main of ['origin/main', 'HEAD^1']) {
		const got = Bun.spawnSync(['git', 'ls-tree', '-r', '--name-only', main, '.'], { cwd: folder });
		if (got.success) return new Set(got.stdout.toString().split('\n').filter(Boolean));
	}
	return null;
}

/** Lets a page say `import { files } from 'munich:plugs'`: the list is written while it is built. */
export const plugin: BunPlugin = {
	name: 'munich:plugs',
	setup(build) {
		build.onResolve({ filter: /^munich:plugs$/ }, ({ path }) => ({ path, namespace: 'plugs' }));
		build.onLoad({ filter: /./, namespace: 'plugs' }, () => {
			const rows = paths(KEPT).map((p) => `'${p}': () => import('${KEPT}/${p}')`);
			return { contents: `export const files = {\n${rows.join(',\n')}\n};`, loader: 'js' };
		});
	}
};
