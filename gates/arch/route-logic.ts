// A route is a door, not a room. Files in api/routes check the request and
// hand it to an op (runOp or an op module's function); the work, and every read or write of data,
// lives in the op. Counts lines in api/routes that reach the database: SQL text, a database handle
// (getAdapters, .db, .query(, tx() or an import of api/adapters). Move that line into an op. Must be 0.
import { files, report, text } from './lib';

const REACHES: [string, RegExp][] = [
	['SQL', /\b(?:SELECT\s+[\w*]|INSERT\s+INTO\b|UPDATE\s+\w+\s+SET\b|DELETE\s+FROM\b)/i],
	['a database handle', /\bgetAdapters\s*\(|\.db\b|\.query\s*\(|\btx\s*\(/],
	['the adapters', /from\s*['"][./]*adapters(?:\/[^'"]*)?['"]/]
];

const found: string[] = [];
for (const path of files('api/routes')) {
	if (!path.endsWith('.ts') || path.endsWith('.test.ts')) continue;
	text(path)
		.split('\n')
		.forEach((line, i) => {
			const t = line.trim();
			if (t.startsWith('//') || t.startsWith('*')) return;
			for (const [what, re] of REACHES)
				if (re.test(t)) {
					found.push(
						`${path}:${i + 1} a route reaches ${what}: move the work into an op and call it from the route.`
					);
				}
		});
}
report(found);
