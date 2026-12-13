// G (I-27) Bun everywhere: no npm, npx, yarn or pnpm in package scripts and workflows, and no
// other package manager's lockfile.
import { tracked, text } from './lib';
const re = /(^|[\s;&|(])(npm|npx|yarn|pnpm)(\s|$)/gm;
let n = 0;
const pkg = JSON.parse(text('package.json')) as { scripts?: Record<string, string> };
for (const s of Object.values(pkg.scripts ?? {})) n += (s.match(re) ?? []).length;
for (const f of tracked().filter((f) => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(f)))
	for (const line of text(f).split('\n'))
		if (/^\s*(-\s*)?run:/.test(line) || /^\s{6,}\S/.test(line)) n += (line.match(re) ?? []).length;
for (const lock of ['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml'])
	if (tracked().includes(lock)) n++;
console.log(n);
