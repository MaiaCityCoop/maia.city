// The environment is read in one place. Counts reads of process.env,
// Bun.env and import.meta.env in api and src outside api/config.ts (the one config module, with
// getters for secrets), src/env.ts (the build-time public variables) and the local entry points
// that set up a run (api/dev.ts, api/local.ts). Add a field or getter to api/config.ts and read
// config instead. Must be 0. Scripts and mods are command-line entry points with their own
// environment, and are not counted.
import { files, report, text } from './lib';

const ALLOWED = new Set(['api/config.ts', 'src/env.ts', 'api/dev.ts', 'api/local.ts']);
const READ = /\b(?:process\.env|Bun\.env|import\.meta\.env)\b/;

const found: string[] = [];
for (const path of files('api', 'src')) {
	if (!/\.(ts|svelte)$/.test(path) || path.endsWith('.test.ts') || ALLOWED.has(path)) continue;
	text(path)
		.split('\n')
		.forEach((line, i) => {
			const t = line.trim();
			if (t.startsWith('//') || t.startsWith('*') || !READ.test(t)) return;
			found.push(
				`${path}:${i + 1} reads the environment: add it to api/config.ts and read config instead (rule 21).`
			);
		});
}
report(found);
