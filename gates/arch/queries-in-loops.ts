// No query per item. Counts, in api, an awaited database call (ctx.db.query,
// db.query, or a transaction's q(...)) inside the body of a for loop or a .map/.forEach/.flatMap
// callback: one round trip per row, which grows with the data. Read or write the set in one
// statement instead (WHERE id = ANY($1), INSERT ... SELECT unnest($1), a join). Each loop counts
// once. 14 on 2026-12-09; locked at 0.
import { files, report, text } from './lib';

const LOOP = /^\s*for\s*\(|\.(?:map|forEach|flatMap)\(\s*(?:async\s*)?\(?[\w,\s{}[\]]*\)?\s*=>/;
const QUERY = /\b(?:ctx\.db\.query|db\.query|q)\s*(?:<[^>]*>)?\(/;
const indent = (line: string) => line.length - line.trimStart().length;

const found: string[] = [];
for (const path of files('api')) {
	if (!path.endsWith('.ts') || path.endsWith('.test.ts')) continue;
	const lines = text(path).split('\n');
	for (let i = 0; i < lines.length; i++) {
		if (lines[i].trim().startsWith('//') || !LOOP.test(lines[i])) continue;
		const own = indent(lines[i]);
		// The loop's body: the following lines indented deeper, up to the line that closes it.
		for (let j = i; j < lines.length; j++) {
			const l = lines[j];
			if (j > i && l.trim() && indent(l) <= own && !/^\s*[)}\].,]/.test(l)) break;
			const awaited = /\bawait\b/.test(l) || /\bawait\s*$/.test(lines[j - 1] ?? '');
			if (QUERY.test(l) && awaited && !l.trim().startsWith('//')) {
				found.push(
					`${path}:${j + 1} queries once per item of the loop at line ${i + 1}: read or write the set in one statement (= ANY($1), unnest, a join) (rule 9).`
				);
				break;
			}
			if (j > i && indent(l) <= own && /^\s*[)}]/.test(l)) break;
		}
	}
}
report(found);
