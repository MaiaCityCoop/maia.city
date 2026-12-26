// Keeps one version of one part for good: its code and everything that code imports, as it was, plus
// the map data it was made with. The app can then show it beside any other version, with no git
// involved. Only its white space may change, to the repository's formatting.
//
//   bun munich/versions/keep.ts <commit> <part>/<name> <entry> [<asset> ...]
//   bun munich/versions/keep.ts 5cdfed4 blocks/plain engine/facades/blocks.ts buildings
//
// Afterwards write its make.ts and add it to index.ts. A kept version is never edited again: lock.json
// holds the fingerprint of every file, and gates/versions.test.ts compares.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';

const HERE = new URL('./', import.meta.url).pathname;
const [commit, id, entry, ...assets] = process.argv.slice(2);
if (!commit || !id || !entry) throw new Error('say which: <commit> <part>/<name> <entry> [assets]');
const repo = process.env.MUNICH_REPO ?? join(HERE, '../..');

const read = (path: string): Buffer | null => {
	const got = Bun.spawnSync(['git', 'show', `${commit}:munich/${path}`], { cwd: repo });
	return got.success ? got.stdout : null;
};
const print = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

/** The file an import names: itself, with .ts, or a folder's index. */
function find(path: string): [string, Buffer] | null {
	for (const at of [path, `${path}.ts`, `${path}/index.ts`]) {
		const bytes = /\.\w+$/.test(at) ? read(at) : null;
		if (bytes) return [at, bytes];
	}
	return null;
}

const files = new Map<string, Buffer>();
const wanted = [entry];
while (wanted.length) {
	const hit = find(wanted.pop()!);
	if (!hit) throw new Error('an import leads nowhere');
	const [path, bytes] = hit;
	if (files.has(path)) continue;
	files.set(path, bytes);
	for (const [, to] of bytes.toString().matchAll(/(?:from|import)\s*\(?'(\.[^']+)'/g))
		wanted.push(normalize(join(dirname(path), to!)));
}

const lockPath = `${HERE}lock.json`;
const lock: Record<string, string> = existsSync(lockPath)
	? JSON.parse(readFileSync(lockPath, 'utf8'))
	: {};
/** The repository's own formatting, so a version caught mid-work passes the same lint as all code. */
function tidy(path: string, bytes: Buffer): Buffer {
	if (!path.endsWith('.ts')) return bytes;
	const cmd = ['bunx', 'biome', 'format', `--stdin-file-path=${path}`];
	const done = Bun.spawnSync(cmd, { cwd: join(HERE, '../..'), stdin: bytes });
	if (!done.success) throw new Error(`${path} cannot be formatted`);
	return done.stdout;
}
const save = (path: string, raw: Buffer) => {
	const bytes = tidy(path, raw);
	const mark = print(bytes);
	if (lock[path] && lock[path] !== mark) throw new Error(`${path} is kept already and differs`);
	mkdirSync(dirname(HERE + path), { recursive: true });
	writeFileSync(HERE + path, bytes);
	lock[path] = mark;
};
for (const [path, bytes] of files) save(`${id}/src/${path}`, bytes);
for (const asset of assets) {
	const bytes = read(`assets/${asset}.bin`);
	if (!bytes) throw new Error(`no ${asset}.bin at ${commit}`);
	const name = `${asset}-${print(bytes).slice(0, 8)}`;
	save(`data/${name}.bin`, bytes);
	console.log(`data ${name}`);
}
const sorted = Object.fromEntries(Object.entries(lock).sort(([a], [b]) => (a < b ? -1 : 1)));
writeFileSync(lockPath, `${JSON.stringify(sorted, null, '\t')}\n`);
console.log(`${id}: ${files.size} files from ${commit}`);
