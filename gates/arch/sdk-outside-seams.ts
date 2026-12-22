// An external service's client is made only inside its seam, so a test can
// swap it and nothing else holds a connection of its own. Counts value imports (static or dynamic;
// `import type` is fine) of a service SDK in api, scripts, mods and src outside the files that own
// that service. Use the seam's function (getAdapters, getAiGateway, the mail module, polar()).
// Must be 0.
import { files, report, text } from './lib';

/** Package prefix -> the files or folders that may import it. */
const SEAMS: [string, string[]][] = [
	['openai', ['api/ai.ts']],
	['@phala/', ['api/ai.ts', 'api/asr.ts']],
	['postmark', ['api/mail/index.ts', 'scripts/postmark-sync.ts']],
	['@polar-sh/sdk', ['api/billing/polar.ts']],
	['@aws-sdk/', ['api/adapters/']],
	['@neon/realtime', ['api/adapters/', 'src/lib/live/']],
	['pg', ['api/adapters/']],
	['@electric-sql/pglite', ['api/adapters/', 'api/local.ts']]
];
const owner = (pkg: string) =>
	SEAMS.find(([p]) => (p.endsWith('/') ? pkg.startsWith(p) : pkg === p || pkg.startsWith(`${p}/`)));

const STATIC = /^\s*import\s+(?!type\b)[^'"]*?from\s+['"]([^'"]+)['"]/gm;
const DYNAMIC = /(?<!type\s+\w+\s*=\s*|:\s*)\bimport\(\s*['"]([^'"]+)['"]\s*\)(?!\.[A-Z])/g;

const found: string[] = [];
for (const path of files('api', 'scripts', 'mods', 'src')) {
	if (!/\.(ts|tsx|svelte|mjs)$/.test(path) || path.endsWith('.test.ts')) continue;
	const src = text(path);
	for (const m of [...src.matchAll(STATIC), ...src.matchAll(DYNAMIC)]) {
		const seam = owner(m[1]);
		if (!seam || seam[1].some((s) => (s.endsWith('/') ? path.startsWith(s) : path === s))) continue;
		found.push(
			`${path}:${src.slice(0, m.index).split('\n').length} imports ${m[1]} outside its seam (${seam[1].join(', ')}): call the seam instead (rule 6).`
		);
	}
}
report(found);
