import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { sourceHash } from '../api/gates/snapshot';

// Compare every byte with our single canonical USTAR layout. No extensions,
// link targets, device nodes, executable bits, user IDs or hidden suffixes.
export function artifactHeader(path: string, size: number) {
	const h = Buffer.alloc(512);
	h.write(path);
	h.write(
		'0000644\0' +
			'0000000\0'.repeat(2) +
			size.toString(8).padStart(11, '0') +
			'\0' +
			'00000000000\0' +
			'        0',
		100
	);
	h.write('ustar\0' + '00', 257);
	const checksum = h.reduce((total, x) => total + x, 0);
	h.write(checksum.toString(8).padStart(6, '0') + '\0 ', 148);
	return h;
}

const required = new Set([
	'candidate',
	'dist/fn/index.mjs',
	'api/jobs.ts',
	'api/migrate.mjs',
	'neon.ts',
	'package.json',
	'bun.lock',
	'db/seed.sql',
	'db/migrations/lock.json',
	'build/index.html',
	'build/404.html',
	'build/.nojekyll',
	'build/build-manifest.txt'
]);
const sql = /^db\/migrations\/(accounts|env)\/[\w-]+\.sql$/;
const lock = /^db\/migrations\/lock\/(accounts|env)\/[\w-]+\.sql\.blake3$/;
const asset = /^build\/(?:[\w-][\w.-]*\/)*[\w-][\w.-]*$/;
const zero = (bytes: Buffer) => !bytes.some((x) => x !== 0);

function inspect(archive: Buffer) {
	const files = new Map<string, Buffer>();
	let prev = '',
		at = 0;
	while (at + 512 <= archive.length && archive[at]) {
		const h = archive.subarray(at, at + 512);
		const path = h.toString('latin1', 0, 100).split('\0')[0];
		const size = parseInt(h.toString('latin1', 124, 135), 8);
		if (
			path <= prev ||
			(!required.has(path) && !asset.test(path) && !sql.test(path) && !lock.test(path))
		)
			throw Error('Unsafe or duplicate artifact path');
		if (!Number.isSafeInteger(size) || size < 0 || !artifactHeader(path, size).equals(h))
			throw Error('Invalid artifact header');
		if (size === 0 && path !== 'build/.nojekyll') throw Error('Empty output ' + path);
		const start = at + 512,
			end = start + size;
		at = start + Math.ceil(size / 512) * 512;
		if (at > archive.length || !zero(archive.subarray(end, at)))
			throw Error('Invalid artifact payload');
		files.set(path, archive.subarray(start, end));
		prev = path;
	}
	if (archive.length % 512 || at + 1024 > archive.length || !zero(archive.subarray(at)))
		throw Error('Invalid artifact trailer');
	for (const path of required) if (!files.has(path)) throw Error('Missing output ' + path);
	return files;
}

function verifyOutputs(files: Map<string, Buffer>) {
	const site: string[] = [];
	const locks = new Map<string, string>(
		Object.entries(JSON.parse(files.get('db/migrations/lock.json')!.toString()))
	);
	const migrations = new Map<string, string>();
	for (const [path, bytes] of files) {
		if (/^build\/CNAME(?:\/|$)/i.test(path)) throw Error('Site overrides deployment domain');
		if (path.startsWith('build/') && path !== 'build/build-manifest.txt')
			site.push(createHash('sha256').update(bytes).digest('hex') + '  ./' + path.slice(6) + '\n');
		if (sql.test(path)) migrations.set(path.slice('db/migrations/'.length), sourceHash(bytes));
		if (lock.test(path)) {
			const name = path.slice('db/migrations/lock/'.length, -'.blake3'.length);
			if (locks.has(name)) throw Error('Duplicate migration lock');
			locks.set(name, bytes.toString().trim());
		}
	}
	if (!files.get('build/build-manifest.txt')!.equals(Buffer.from(site.join(''))))
		throw Error('Site manifest mismatch');
	for (const entry of ['app', 'start'])
		if (
			![...files.keys()].some(
				(path) =>
					path.startsWith('build/_app/immutable/entry/' + entry + '.') && path.endsWith('.js')
			)
		)
			throw Error('Missing site entry ' + entry);
	if (
		locks.size !== migrations.size ||
		!['accounts', 'env'].every((scope) =>
			[...migrations.keys()].some((k) => k.startsWith(scope + '/'))
		)
	)
		throw Error('Missing migration');
	for (const [name, hash] of migrations)
		if (locks.get(name) !== hash) throw Error('Migration mismatch ' + name);
}

// The reporting job records the returned digest with authenticated evidence.
// Deployment must supply the digest authorized by Live, never a package sidecar.
export function verifyArtifact(path: string, candidate: string, expected?: string) {
	return verifiedArtifact(path, candidate, expected).hash;
}

export function verifiedArtifact(path: string, candidate: string, expected?: string) {
	const stat = lstatSync(path);
	if (!stat.isFile() || stat.size > 128 * 1024 * 1024) throw Error('Invalid artifact file');
	const bytes = readFileSync(path);
	// GitHub Sigstore and Live must agree on the exact archive SHA-256.
	const hash = createHash('sha256').update(bytes).digest('hex');
	if (expected !== undefined && expected !== hash) throw Error('Artifact digest mismatch');
	const files = inspect(bytes);
	if (
		!/^[a-f0-9]{40}$/.test(candidate) ||
		!files.get('candidate')!.equals(Buffer.from(candidate + '\n'))
	)
		throw Error('Artifact candidate mismatch');
	verifyOutputs(files);
	return { hash, files };
}
