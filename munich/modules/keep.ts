// Writes the fingerprint of a module's file into its manifest, which is the repository's list:
//
//   bun munich/modules/keep.ts table-tennis          after every change of its game.js
//   bun munich/modules/keep.ts                       all of them
//
// A script too long for one file is written in several, games/<name>/parts/1-....js and so on; they
// are put together here, one after the other, into the game.js that is played. One written in Rust,
// games/<name>/src/lib.rs, is compiled here into its game.wasm: rustc with wasm32-unknown-unknown.
import { Glob } from 'bun';
import { printOf } from './door/reader';

const GAMES = new URL('../games/', import.meta.url).pathname;

/** The script of a game out of its parts, in the order of their names; null if it has none. */
export async function joined(name: string): Promise<string | null> {
	const parts = [...new Glob(`${name}/parts/*.js`).scanSync(GAMES)].sort();
	const texts = await Promise.all(parts.map((part) => Bun.file(GAMES + part).text()));
	return parts.length ? texts.join('\n') : null;
}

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
		const file = JSON.parse(manifest).runs === 'wasm' ? 'game.wasm' : 'game.js';
		const whole = await joined(name);
		if (whole) await Bun.write(`${GAMES}${name}/game.js`, whole);
		await compiled(name);
		const print = await printOf(await Bun.file(`${GAMES}${name}/${file}`).bytes());
		const kept = manifest.replace(/"print": "[^"]*"/, `"print": "${print}"`);
		if (!kept.includes(print)) throw new Error(`${path} has no "print": "" to write it into`);
		if (kept !== manifest) await Bun.write(GAMES + path, kept);
		console.log(`${name} ${print.slice(0, 12)}${kept === manifest ? '' : ' (new)'}`);
	}
}
