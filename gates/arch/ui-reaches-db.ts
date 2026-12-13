// I-183 (rule 2 of I-175): the UI never reaches the database. Counts imports (static, dynamic or type)
// in src of anything under api or db and of a database driver. The UI reads and writes only through
// the ops (/api/op) and its live queries (src/lib/live). Ask an op for the data instead. Must be 0.
// I-374: one exception, api/shared, the pure code both layers read (a model's types, labels and
// rules), imported through its index. It stays pure because this measure also counts every import
// in api/shared of anything outside it, a package included: what imports nothing reaches no data.
import { files, text as read } from './lib';
import { dirname, join, normalize } from 'node:path';

const SPEC =
	/\bfrom\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]\s*\)/gm;
const DRIVERS =
	/^(?:pg|postgres|@electric-sql\/pglite|@neondatabase\/serverless|drizzle-orm|kysely)(?:\/|$)/;
const SHARED = /^api\/shared(?:\/index(?:\.ts)?)?$/;

/** Every import in the files under dir: its file, line and where it points. */
const inputs = files('src', 'api/shared');
const imports = (dir: string) =>
	inputs
		.filter((f) => f.startsWith(dir + '/'))
		.flatMap((f) => {
			const path = f.replaceAll('\\', '/');
			if (!/\.(ts|js|svelte)$/.test(path) || path.endsWith('.test.ts')) return [];
			return read(f)
				.split('\n')
				.flatMap((line, i) =>
					[...line.matchAll(SPEC)].map((m) => {
						const spec = m[1] ?? m[2] ?? m[3];
						const to = spec.startsWith('.')
							? normalize(join(dirname(path), spec)).replaceAll('\\', '/')
							: spec;
						return { at: `${path}:${i + 1}`, to };
					})
				);
		});

let count = 0;
for (const { at, to } of imports('src')) {
	if (SHARED.test(to)) continue;
	if (!to.startsWith('api/') && !to.startsWith('db/') && !DRIVERS.test(to)) continue;
	count++;
	console.error(
		`${at} imports ${to}: the UI reaches data only through an op (/api/op) or src/lib/live (I-183).`
	);
}
for (const { at, to } of imports('api/shared')) {
	if (to.startsWith('api/shared/')) continue;
	count++;
	console.error(
		`${at} imports ${to}: api/shared is pure, the UI reads it, so it imports nothing outside itself (I-374).`
	);
}
console.log(count);
