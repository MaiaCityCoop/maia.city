// I-178 (rule 19 of I-175): values never enter SQL as text. Counts `${...}` inside SQL template
// literals (a query(...) or sql`...` call, or any template that starts like a statement) whose
// expression is not a constant fragment: it must start with a SCREAMING_CASE name (a fragment, a
// table of fragments or a fragment builder, such as COLUMNS, FILTER[f] or NEWEST_PASS('g.id')).
// Everything else is a value and goes in as a $n parameter. Scans api, scripts, mods, db and src.
// Must be 0. Run with VERBOSE=1 to list each one.
import { files, text as read } from './lib';

/** A template literal: its text and where it starts. Nested templates inside ${} are skipped. */
function* templates(src: string): Generator<{ at: number; body: string }> {
	for (let i = 0; i < src.length; i++) {
		const ch = src[i];
		if (ch === '/' && src[i + 1] === '/')
			i = src.indexOf('\n', i) === -1 ? src.length : src.indexOf('\n', i);
		else if (ch === '/' && src[i + 1] === '*') i = src.indexOf('*/', i + 2) + 1 || src.length;
		else if (ch === "'" || ch === '"') {
			for (i++; i < src.length && src[i] !== ch; i++) if (src[i] === '\\') i++;
		} else if (ch === '`') {
			const at = i;
			let depth = 0;
			for (i++; i < src.length; i++) {
				if (src[i] === '\\') i++;
				else if (depth === 0 && src[i] === '`') break;
				else if (src[i] === '$' && src[i + 1] === '{') (depth++, i++);
				else if (depth > 0 && src[i] === '{') depth++;
				else if (depth > 0 && src[i] === '}') depth--;
			}
			yield { at, body: src.slice(at + 1, i) };
		}
	}
}

/** The top-level ${...} expressions of a template body. */
const holes = (body: string): string[] => {
	const out: string[] = [];
	for (let i = 0; i < body.length; i++) {
		if (body[i] !== '$' || body[i + 1] !== '{') continue;
		let depth = 1;
		const start = i + 2;
		for (i = start; i < body.length && depth > 0; i++) {
			if (body[i] === '{') depth++;
			else if (body[i] === '}') depth--;
		}
		out.push(body.slice(start, i - 1).trim());
	}
	return out;
};

const STATEMENT =
	/^\s*\(?\s*(SELECT|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|WITH\s+\w+\s+AS)\b/;
const CALL_BEFORE = /\b(?:query|sql|exec)\s*(?:<[^>]*>)?\(\s*$|\bsql\s*$/;
const CONSTANT = /^[A-Z][A-Z0-9_]*\b/;

let count = 0;
for (const f of files('api', 'scripts', 'mods', 'db', 'src')) {
	if (!/\.(ts|svelte)$/.test(f) || f.endsWith('.test.ts')) continue;
	const src = read(f);
	for (const t of templates(src)) {
		const sql = STATEMENT.test(t.body) || CALL_BEFORE.test(src.slice(Math.max(0, t.at - 40), t.at));
		if (!sql) continue;
		for (const h of holes(t.body)) {
			if (CONSTANT.test(h)) continue;
			count++;
			const line = src.slice(0, t.at).split('\n').length;
			console.error(
				`${f}:${line} SQL interpolates \${${h}}: pass the value as a $n parameter, or name a constant SQL fragment in SCREAMING_CASE (rule 19, I-175).`
			);
		}
	}
}
console.log(count);
