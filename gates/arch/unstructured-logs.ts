// I-180 (rule 32 of I-175): the API logs only through api/log.ts, one JSON line per event with a
// stable event name, its fields and the error spelled out, sensitive fields redacted. Counts console.*
// calls in api outside api/log.ts and the command-line entry points that talk to a person at a
// terminal (api/dev.ts, api/local.ts, api/migrate.ts, api/reset-env.ts). Use log(level, event,
// fields) instead. Must be 0.
import { files, text as read } from './lib';

const ALLOWED = new Set([
	'api/log.ts',
	'api/dev.ts',
	'api/local.ts',
	'api/migrate.ts',
	'api/reset-env.ts'
]);
const CALL = /\bconsole\.(?:log|info|warn|error|debug|trace)\s*\(/;

let count = 0;
for (const f of files('api')) {
	const path = f.replaceAll('\\', '/');
	if (!path.endsWith('.ts') || path.endsWith('.test.ts') || ALLOWED.has(path)) continue;
	read(f)
		.split('\n')
		.forEach((line, i) => {
			const t = line.trim();
			if (t.startsWith('//') || t.startsWith('*') || !CALL.test(t)) return;
			count++;
			console.error(
				`${path}:${i + 1} logs with console: use log(level, 'area.event', { fields }) from api/log.ts (rule 32, I-175).`
			);
		});
}
console.log(count);
