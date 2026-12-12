// Tests and gates share one setup, one set of fixtures and one measure framework, and read the
// code instead of a committed mirror of it. Counts:
// - test files outside test/helpers that start the local database themselves (startLocal), the
//   migrate-once gate excepted;
// - measure scripts in gates/arch that list files themselves instead of the shared lib.ts;
// - files of the committed API surface mirror (test/golden/surface);
// - hand-written gate definitions, CI identities and recording forges outside test/helpers.
// Prints the sum. Target 0.
import { files as inputs, text as read } from './lib';

const files = inputs('gates', 'test').filter(Boolean);
const helper = (f: string) => f.startsWith('test/helpers/');
const ts = files.filter((f) => f.endsWith('.ts') && !helper(f));
let total = 0;
const add = (n: number, why: string) => {
	if (n > 0) console.error(`${n} ${why}`);
	total += n;
};
add(
	ts.filter((f) => f !== 'gates/migrate-once.test.ts' && /\bstartLocal\(/.test(read(f))).length,
	'test files starting the local database themselves: use the one fixture'
);
add(
	ts.filter(
		(f) =>
			/^gates\/arch\/[^/]+\.ts$/.test(f) &&
			!/\/lib\.ts$/.test(f) &&
			/\breaddirSync\s*\(|['"]ls-files['"]|new Glob\s*\(/.test(read(f))
	).length,
	'measures listing files themselves: use gates/arch/lib.ts'
);
add(
	files.filter((f) => f.startsWith('test/golden/surface/')).length,
	'files mirroring the API surface: read surface() from the code'
);
const fixtures = ts
	.filter((f) => /\.test\.ts$/.test(f))
	.reduce((n, f) => {
		const t = read(f);
		return (
			n +
			(t.match(/\bstrength:\s*'/g) ?? []).length +
			(t.match(/\bevent:\s*'(?:push|pull_request)'/g) ?? []).length +
			(t.match(/\bcheck:\s*async\b/g) ?? []).length
		);
	}, 0);
add(
	fixtures,
	'hand-written gate definitions, CI identities and forges in tests: use test/helpers fixtures'
);
console.log(total);
