// Writes the fingerprint of a module's file into its manifest, which is the repository's list:
//
//   bun munich/modules/keep.ts table-tennis          after every change of its game.js
//   bun munich/modules/keep.ts                       all of them
import { Glob } from 'bun';
import { printOf } from './door/reader';

const GAMES = new URL('../games/', import.meta.url).pathname;

if (import.meta.main) {
	const [only] = process.argv.slice(2);
	for (const path of new Glob('*/manifest.json').scanSync(GAMES)) {
		const name = path.split('/')[0]!;
		if (only && name !== only) continue;
		const manifest = await Bun.file(GAMES + path).text();
		const file = JSON.parse(manifest).runs === 'wasm' ? 'game.wasm' : 'game.js';
		const print = await printOf(await Bun.file(`${GAMES}${name}/${file}`).bytes());
		const kept = manifest.replace(/"print": "[^"]*"/, `"print": "${print}"`);
		if (!kept.includes(print)) throw new Error(`${path} has no "print": "" to write it into`);
		if (kept !== manifest) await Bun.write(GAMES + path, kept);
		console.log(`${name} ${print.slice(0, 12)}${kept === manifest ? '' : ' (new)'}`);
	}
}
