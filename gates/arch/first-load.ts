// What a visitor downloads to open the app stays within a fixed budget. Builds the client as
// CI builds it, then sums, gzipped (level 9), the JavaScript the home page loads first: the files
// build/index.html names as modulepreload (the entry, the root layout and page, and what they
// import). Views fetched only when opened (dynamic imports) are not part of it. Prints the bytes;
// the rule is a fixed budget, the size on 2026-12-08 plus about 10 %.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { BUILD_ENV } from '../../scripts/ci-lanes';
import { firstLoad } from '../../scripts/first-load';

const build = Bun.spawnSync(['bun', 'run', 'build'], {
	env: { ...process.env, ...BUILD_ENV },
	stdout: 'pipe',
	stderr: 'pipe'
});
if (build.exitCode !== 0) throw new Error(`build failed: ${build.stderr.toString().slice(-2000)}`);

const files = firstLoad(readFileSync('build/index.html', 'utf8'));
if (!files.length) throw new Error('build/index.html names no modulepreload scripts');
const bytes = files.reduce(
	(n, f) => n + gzipSync(readFileSync(join('build', f)), { level: 9 }).length,
	0
);
console.error(`${files.length} files load first`);
console.log(bytes);
