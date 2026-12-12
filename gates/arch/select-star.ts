// I-181 (rule 10 of I-175): a query names the columns it reads. Counts, in api, SELECT * and alias.*
// read straight from a table (SELECT * FROM a_table, SELECT m.* ... FROM a_table m): a new column then
// flows into every caller unseen, and a heavy one (a tsvector, a blob) travels where nobody asked
// for it. SELECT * over a subquery whose columns are already named, SELECT * FROM (...), is fine.
// Name the columns, or a constant that names them (MEMORY_ROW, INTENT_ROW). Must be 0.
import { files, text as read } from './lib';

/** SELECT * FROM a table (not a subquery), or alias.* anywhere in a select list. */
const STAR =
	/\bSELECT\s+\*\s+FROM\s+(?!\()|\bSELECT\s+(?:DISTINCT\s+)?(?:[^'`;]*?,\s*)?[a-z_]\w*\.\*/i;

let count = 0;
for (const f of files('api')) {
	const path = f.replaceAll('\\', '/');
	if (!path.endsWith('.ts') || path.endsWith('.test.ts')) continue;
	read(f)
		.split('\n')
		.forEach((line, i) => {
			const t = line.trim();
			if (t.startsWith('//') || t.startsWith('*') || !STAR.test(t)) return;
			count++;
			console.error(
				`${path}:${i + 1} selects * from a table: name the columns, or a constant that names them (rule 10, I-175).`
			);
		});
}
console.log(count);
