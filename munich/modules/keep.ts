// Builds the file of a game and writes its fingerprint into its manifest, which is the repository's
// list:
//
//   bun munich/modules/keep.ts table-tennis          after every change of its sources
//   bun munich/modules/keep.ts                       all of them
//
// games/<name>/game.ts, with whatever it imports, becomes the one script games/<name>/game.script.
// A game written in Rust, games/<name>/src/lib.rs, is compiled into its game.wasm: rustc with
// wasm32-unknown-unknown.
import { existsSync } from 'node:fs';
import { Glob } from 'bun';
import { printOf } from './door/reader';

const GAMES = new URL('../games/', import.meta.url).pathname;

/** The script of a game out of its sources, null if it has none. The same sources give the same
 * letters in any folder: the bundler's notes on where a part came from are left out. */
export async function built(name: string): Promise<string | null> {
	const entry = `${GAMES}${name}/game.ts`;
	if (!existsSync(entry)) return null;
	const done = await Bun.build({ entrypoints: [entry], target: 'browser', format: 'iife' });
	if (!done.success) throw new AggregateError(done.logs, `${name} did not build`);
	return (await done.outputs[0]!.text()).replaceAll(/^ *\/\/ \S+\.ts\n/gm, '');
}

/** The file that is played. */
export const fileOf = (name: string): string =>
	existsSync(`${GAMES}${name}/game.script`) ? 'game.script' : 'game.wasm';

/** What rustc needs to know for a module: small, no more memory than the door allows. */
const RUST = [
	...['--edition', '2021', '--crate-type', 'cdylib', '--crate-name', 'game'],
	...['--target', 'wasm32-unknown-unknown', '-C', 'opt-level=3', '-C', 'lto=fat'],
	...['-C', 'codegen-units=1', '-C', 'panic=abort', '-C', 'strip=symbols'],
	...['-C', 'link-arg=-zstack-size=262144', '-C', 'link-arg=--max-memory=16777216']
];

/** Compiles a game that is written in Rust; whoever only plays needs no compiler. */
async function compiled(name: string): Promise<void> {
	const home = GAMES + name;
	if (!(await Bun.file(`${home}/src/lib.rs`).exists())) return;
	const done = Bun.spawnSync(['rustc', ...RUST, '-o', 'game.wasm', 'src/lib.rs'], { cwd: home });
	if (done.exitCode) throw new Error(done.stderr.toString());
}

if (import.meta.main) {
	const [only] = process.argv.slice(2);
	for (const path of new Glob('*/manifest.json').scanSync(GAMES)) {
		const name = path.split('/')[0]!;
		if (only && name !== only) continue;
		const manifest = await Bun.file(GAMES + path).text();
		const script = await built(name);
		if (script) await Bun.write(`${GAMES}${name}/game.script`, script);
		await compiled(name);
		const print = await printOf(await Bun.file(`${GAMES}${name}/${fileOf(name)}`).bytes());
		const kept = manifest.replace(/"print": "[^"]*"/, `"print": "${print}"`);
		if (!kept.includes(print)) throw new Error(`${path} has no "print": "" to write it into`);
		if (kept !== manifest) await Bun.write(GAMES + path, kept);
		console.log(`${name} ${print.slice(0, 12)}${kept === manifest ? '' : ' (new)'}`);
	}
}
