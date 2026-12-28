// Why gates of people disturbed each other in one process: every model is made once, and which
// models there are is read from the body that is shown while engine/people/pieces.ts loads. A page
// shows one body from its first second to its last. A process of many gates does not: a file found
// the models, the switch and the bytes of whatever ran before it.
// So a file that names its body, by importing folk/grown or folk/measured, loads the city anew, and
// the next file does too. All others go on sharing what is loaded, which is much quicker.
import { plugin } from 'bun';
import { readFileSync } from 'node:fs';

const CITY = new URL('../../', import.meta.url).pathname;
const GATE = /\/munich\/gates\/[^/]+\.test\.ts$/;
/** The one file of the page with macros, which Bun does not run once a plugin is here. */
const MACRO = /\/munich\/page\/files\.ts$/;
const NAMED = /^\.\/folk\/(grown|measured)$/;
const words = new Bun.Transpiler({ loader: 'ts' });

/** Whether a gate says which body it asks about. */
export const namesBody = (text: string): boolean =>
	words.scanImports(text).some(({ path }) => NAMED.test(path));

/** Forgets the whole city, not only its people: whoever keeps a model keeps the old one. */
function forget(): void {
	for (const path of Object.keys(require.cache))
		if (path.startsWith(CITY)) delete require.cache[path];
}

/**
 * From here on, before a gate is read: `show` puts the shown body in place again. A file is read
 * after the tests of the last one are over and before anything it imports is looked up.
 */
export function ownModels(show: () => Promise<void>): void {
	let named = false;
	const onLoad = async ({ path }: { path: string }) => {
		const contents = readFileSync(path, 'utf8');
		const names = namesBody(contents);
		if (names || named) {
			forget();
			await show();
		}
		named = names;
		return { contents, loader: 'ts' as const };
	};
	// Outside a build the folders may as well be asked while the gate runs: the answer is the same.
	const asked = ({ path }: { path: string }) => ({
		contents: readFileSync(path, 'utf8').replaceAll(" with { type: 'macro' }", ''),
		loader: 'ts' as const
	});
	plugin({
		name: 'own models',
		setup(build) {
			build.onLoad({ filter: GATE }, onLoad);
			build.onLoad({ filter: MACRO }, asked);
		}
	});
}
