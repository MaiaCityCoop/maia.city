// I-178 (rule 17 of I-175): what comes from outside is checked against a schema before it is used.
// Every op's input is a zod schema that runOp parses (the op doors: /api/op, /api/stream, /ci, the
// MCP and avenMAIA's execute). Counts, in api, the places that take outside data past that door
// unchecked:
//   - JSON.parse(...) cast with `as SomeType` (a cast checks nothing; `as unknown` is fine, it
//     forces a check);
//   - a request body (req.json(), req.text(), req.parseBody()) handed to anything but runOp, sseOp,
//     runCiOp or a signature check.
// Parse it with a zod schema (Schema.parse / safeParse) instead. 7 on 2026-12-09; locked at 0 by I-244.
import { files, text as read } from './lib';

const CAST = /JSON\.parse\((?:[^()]|\([^()]*\))*\)\s+as\s+(?!unknown\b)[\w{[]/;
const BODY = /\breq\.(?:json|parseBody)\(\)/;
const DOOR = /\b(?:runOp|sseOp|runCiOp)\s*\(|\.catch\(\s*\(\)\s*=>\s*null\s*\)/;

let count = 0;
for (const f of files('api')) {
	if (!f.endsWith('.ts') || f.endsWith('.test.ts')) continue;
	read(f)
		.split('\n')
		.forEach((line, i) => {
			const t = line.trim();
			if (t.startsWith('//') || t.startsWith('*')) return;
			const what = CAST.test(t)
				? 'casts parsed JSON'
				: BODY.test(t) && !DOOR.test(t)
					? 'uses a request body'
					: null;
			if (!what) return;
			count++;
			console.error(
				`${f}:${i + 1} ${what} without a schema: parse it with a zod schema (safeParse) first (rule 17, I-175).`
			);
		});
}
console.log(count);
