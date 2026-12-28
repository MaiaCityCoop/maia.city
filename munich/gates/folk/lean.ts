// Loads every file with a shader twice, as it is written and as it travels (page/lean.ts), and
// prints which of the texts they hand out differ by more than comments. In a process of its own:
// it answers for the city's files.
import { Glob, plugin } from 'bun';
import { readFileSync } from 'node:fs';
import { leanShaders } from '../../page/lean';

const CITY = new URL('../../', import.meta.url).pathname;
const files = [...new Glob('engine/**/*.ts').scanSync(CITY)]
	.sort()
	.filter((file) => readFileSync(CITY + file, 'utf8').includes('/* glsl */'));

/** What a compiler reads of a shader: no comments, and blanks do not count. */
const read = (text: string) =>
	text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, ' ').replace(/\s+/g, ' ');

async function texts(): Promise<Map<string, string>> {
	const found = new Map<string, string>();
	for (const file of files)
		for (const [name, value] of Object.entries(await import(CITY + file)))
			if (typeof value === 'string') found.set(`${file} ${name}`, read(value));
	return found;
}

const written = await texts();
for (const path of Object.keys(require.cache))
	if (path.startsWith(CITY)) delete require.cache[path];
plugin({
	name: 'lean',
	setup(build) {
		build.onLoad({ filter: /\/munich\/engine\/.*\.ts$/ }, ({ path }) => ({
			contents: leanShaders(readFileSync(path, 'utf8')),
			loader: 'ts'
		}));
	}
});
const sent = await texts();
const other = [...written].filter(([name, text]) => sent.get(name) !== text).map(([name]) => name);
process.stdout.write(JSON.stringify({ texts: written.size, other }));
