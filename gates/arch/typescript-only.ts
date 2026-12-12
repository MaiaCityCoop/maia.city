// I-372: TypeScript is a rule, not a ratchet. One fact, one gate: every source file this
// repository tracks is TypeScript, and the TypeScript in gates, test and e2e type-checks (I-90:
// api's strict options; src, api and scripts are held by `bun run typecheck`). Counts tracked
// .js/.mjs/.cjs/.jsx files anywhere plus tsc errors in gates, test and e2e. Only files git tracks
// count: the gates workspace also holds sources written from live, which are not this
// repository's code. Prints the count; the rule is == 0 (it replaced G-31's <= 2 and G-124's
// <= 33 ratchets).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { tracked } from './lib';
const files = tracked();

const javascript = files.filter((f) => /\.(js|mjs|cjs|jsx)$/.test(f));
for (const f of javascript) console.error(`JavaScript: ${f}`);

const checked = files.filter((f) => /^(gates|test|e2e)\/.*\.ts$/.test(f));
// Inside node_modules, so tsc finds the bun and node types as it does from the repository root.
mkdirSync('node_modules/.cache', { recursive: true });
const dir = mkdtempSync(join('node_modules/.cache', 'maia-tsc-'));
const config = join(dir, 'tsconfig.json');
writeFileSync(
	config,
	JSON.stringify({ extends: resolve('api/tsconfig.json'), files: checked.map((f) => resolve(f)) })
);
const p = Bun.spawnSync(['bunx', 'tsc', '-p', config, '--pretty', 'false']);
rmSync(dir, { recursive: true, force: true });
const out = p.stdout.toString() + p.stderr.toString();
const errors = out.split('\n').filter((l) => /error TS\d+/.test(l));
for (const e of errors) console.error(e);
if (p.exitCode !== 0 && !errors.length) throw new Error(`tsc failed without errors: ${out}`);

console.log(javascript.length + errors.length);
