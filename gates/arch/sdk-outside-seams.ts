// I-179 (rule 6 of I-175), read from the code by I-483: an external service's client is made only
// inside its seam, so a test can swap it and nothing else holds a connection of its own. Counts
// every value load of a service SDK in api, scripts, mods and src outside the files that own that
// service: import (anywhere on a line), export … from, require(), import x = require() and
// import(), the specifier written as a string or a plain template. `import type` and `export type`
// are fine, and so is a type position such as typeof import('pg'). Use the seam's function
// (getAdapters, getAiGateway, the mail module, polar()). Must be 0.
import ts from 'typescript';
import { files, report } from './lib';
import { imports, parse } from './parse';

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

/** True for a load that brings in types only. */
const typeOnly = (n: ts.Node) =>
	(ts.isImportDeclaration(n) && !!n.importClause?.isTypeOnly) ||
	(ts.isExportDeclaration(n) && n.isTypeOnly) ||
	(ts.isImportEqualsDeclaration(n) && n.isTypeOnly);

const found: string[] = [];
for (const path of files('api', 'scripts', 'mods', 'src')) {
	if (!/\.(ts|tsx|svelte|mjs)$/.test(path) || path.endsWith('.test.ts')) continue;
	const p = parse(path);
	for (const { node, module } of imports(p)) {
		const seam = owner(module);
		if (!seam || typeOnly(node)) continue;
		if (seam[1].some((s) => (s.endsWith('/') ? path.startsWith(s) : path === s))) continue;
		found.push(
			`${path}:${p.line(node)} imports ${module} outside its seam (${seam[1].join(', ')}): call the seam instead (rule 6, I-175).`
		);
	}
}
report(found);
