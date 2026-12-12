// I-181 (rule 15 of I-175): a request never waits on the disk synchronously. Counts, in api, the
// blocking node:fs calls (readFileSync, writeFileSync, existsSync, readdirSync, statSync, mkdirSync,
// and the rest of the *Sync family) outside the local entry points that set up a run before any
// request (api/dev.ts, api/local.ts, api/migrate.ts, api/reset-env.ts) and the PGlite adapter's disk
// store, which runs only locally. Use node:fs/promises or Bun.file. Must be 0.
import { files, text as read } from './lib';

const ALLOWED = new Set([
	'api/dev.ts',
	'api/local.ts',
	'api/migrate.ts',
	'api/reset-env.ts',
	'api/adapters/pglite.ts'
]);
const SYNC = /\b[a-z][A-Za-z]*Sync\s*\(/;
const FS =
	/\b(?:readFile|writeFile|appendFile|exists|readdir|stat|lstat|mkdir|mkdtemp|rm|rmdir|unlink|copyFile|rename|open|access|realpath|chmod|truncate)Sync\s*\(/;

let count = 0;
for (const f of files('api')) {
	const path = f.replaceAll('\\', '/');
	if (!path.endsWith('.ts') || path.endsWith('.test.ts') || ALLOWED.has(path)) continue;
	read(f)
		.split('\n')
		.forEach((line, i) => {
			const t = line.trim();
			if (t.startsWith('//') || t.startsWith('*') || !SYNC.test(t) || !FS.test(t)) return;
			count++;
			console.error(
				`${path}:${i + 1} blocks on the disk while serving: use node:fs/promises or Bun.file (rule 15, I-175).`
			);
		});
}
console.log(count);
