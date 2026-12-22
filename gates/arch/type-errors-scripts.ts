// Scripts are typechecked. Nothing checked them, so scripts/revert-pr.ts called a must()
// that did not exist and the revert job threw on every red main. Counts tsc errors in
// scripts/ (scripts/tsconfig.json, strict). Prints the count; the rule is == 0.
export {};

const p = Bun.spawnSync(['bunx', 'tsc', '-p', 'scripts/tsconfig.json', '--pretty', 'false']);
const out = p.stdout.toString() + p.stderr.toString();
const errors = out.split('\n').filter((l) => /error TS\d+/.test(l));
for (const e of errors) console.error(e);
if (p.exitCode !== 0 && !errors.length) throw new Error(`tsc failed without errors: ${out}`);
console.log(errors.length);
