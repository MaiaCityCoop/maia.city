// I-178 (rule 18 of I-175): logs never carry credentials or personal data. Counts console.* calls
// in api, scripts and mods whose logged values (the code, not the words of a string) name a
// sensitive field: a token, secret, password, key, authorization or cookie header, a session, or
// an email address. Log the event and an id instead (user id, mail id), never the value itself.
// Must be 0. Every violation is printed with its file and line.
import { files, text as read } from './lib';

const SENSITIVE =
	/\b\w*(?:token|secret|password|passwd|apikey|api_key|privatekey|authorization|cookie|session|email)\w*\b/i;

/** The text of a call's arguments with string contents blanked; template holes are kept. */
const code = (args: string) =>
	args
		.replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g, "''")
		.replace(/`(?:[^`\\]|\\.)*`/g, (t) =>
			[...t.matchAll(/\$\{([^}]*)\}/g)].map((m) => m[1]).join(' ')
		);

/** The argument text of every console.*( call, balanced on parentheses. */
function* calls(src: string): Generator<{ at: number; args: string }> {
	for (const m of src.matchAll(/\bconsole\.(?:log|info|warn|error|debug|trace)\s*\(/g)) {
		const start = (m.index ?? 0) + m[0].length;
		let depth = 1;
		let i = start;
		for (; i < src.length && depth > 0; i++) {
			if (src[i] === '(') depth++;
			else if (src[i] === ')') depth--;
		}
		yield { at: m.index ?? 0, args: src.slice(start, i - 1) };
	}
}

let count = 0;
for (const f of files('api', 'scripts', 'mods')) {
	if (!/\.(ts|js|mjs)$/.test(f) || f.endsWith('.test.ts')) continue;
	const src = read(f);
	for (const c of calls(src)) {
		const hit = code(c.args).match(SENSITIVE);
		if (!hit) continue;
		count++;
		console.error(
			`${f}:${src.slice(0, c.at).split('\n').length} logs ${hit[0]}: log the event and an id, never a credential or personal value (rule 18, I-175).`
		);
	}
}
console.log(count);
