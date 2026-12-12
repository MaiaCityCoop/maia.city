// Discover every tracked architecture entry point, regardless of how it reports its value.
// This inventory checks for an associated assertion. Only executing the planted cases can
// prove behavior. A helper exports reusable functions, a metric runs at module scope.
import { text, tracked } from './lib';

const paths = tracked();
const all = paths
	.filter((f) => f.endsWith('.test.ts') && /^(gates|test)\//.test(f))
	.map(text)
	.filter((src) => /\bexpect\s*\(/.test(src));
const tests = all.filter((src) => src.includes('gates/arch') || src.includes('./helpers/measure'));
/** The app modules a measure imports (../../scripts/x and the like): proved where they live. */
const wrapped = (src: string) =>
	[...src.matchAll(/from '(?:\.\.\/)+((?:api|scripts|src|mods)\/[\w./-]+)'/g)].map((m) => m[1]);

const measures = paths
	.filter((f) => !f.endsWith('.test.ts') && /^gates\/arch\/[^/]+\.ts$/.test(f))
	.map((f) => f.slice('gates/arch/'.length));

if (!measures.length) throw new Error('No architecture measures');
let count = 0;
for (const f of measures) {
	const src = text('gates/arch/' + f);
	if (/^export (const|function)/m.test(src)) continue;
	const name = f.slice(0, -3);
	const named = new RegExp(`['"\`/]${name.replace(/[-]/g, '\\-')}(\\.ts)?['"\`]`);
	if (tests.some((t) => named.test(t))) continue;
	if (wrapped(src).some((m) => all.some((t) => t.includes(`${m}'`)))) continue;
	count++;
	console.error(
		`gates/arch/${f} is not proved: add a test that plants the violation it counts on a throwaway tree and expects the count to rise (I-186).`
	);
}
console.log(count);
