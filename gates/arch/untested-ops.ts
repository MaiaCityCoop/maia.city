// Every op is exercised by a test. Our tests do not sit beside
// the code (gates/ and test/ run by hash and by bun test), so "colocated unit tests" becomes: every
// op of the registry, as surface() in scripts/golden.ts reads it from the code, is named in
// quotes by a test under test/, gates/ or e2e/. An op no test runs is an op nobody knows still works.
// Must be 0.
import { join } from 'node:path';
import { files, report, text } from './lib';

const { surface } = (await import(join(process.cwd(), 'scripts/golden.ts'))) as {
	surface: () => Promise<{ ops: { name: string }[] }>;
};
const tests = files('test', 'gates', 'e2e')
	.filter((f) => /\.(ts|tsx)$/.test(f) && !f.startsWith('gates/arch/') && !f.includes('/golden/'))
	.map(text)
	.join('\n');

report(
	(await surface()).ops
		.map((o) => o.name)
		.filter((op) => !["'", '"', '`'].some((q) => tests.includes(`${q}${op}${q}`)))
		.map(
			(op) =>
				`${op} is run by no test: call it from a test under test/ or gates/ and check its answer (rule 50).`
		)
);
