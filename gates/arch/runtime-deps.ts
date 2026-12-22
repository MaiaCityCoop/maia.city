// Every runtime dependency is one more thing to ship and trust. Counts package.json
// dependencies (not devDependencies). 24 on 2026-12-08. Prints the count; the rule is <= 24.
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as {
	dependencies?: Record<string, string>;
};
console.log(Object.keys(pkg.dependencies ?? {}).length);
