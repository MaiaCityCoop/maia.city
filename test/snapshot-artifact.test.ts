import { createHash } from 'node:crypto';
import { afterAll, expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { verifyArtifact } from '../delivery/artifact';
import { releaseFixture } from './helpers/release-fixture';

const candidate = 'a'.repeat(40);
const dir = mkdtempSync(join(tmpdir(), 'maia-release-'));
const path = join(dir, 'release.tar');
const check = (bytes: Buffer, digest?: string) => {
	writeFileSync(path, bytes);
	return verifyArtifact(path, candidate, digest);
};
afterAll(() => rmSync(dir, { recursive: true, force: true }));

test('only the exact approved candidate and package can deploy', () => {
	const bytes = releaseFixture(candidate);
	const digest = createHash('sha256').update(bytes).digest('hex');
	expect(check(bytes)).toBe(digest);
	expect(check(bytes, digest)).toBe(digest);
	expect(() => verifyArtifact(path, 'b'.repeat(40))).toThrow('candidate mismatch');
	const altered = releaseFixture(candidate, (f) => f.set('dist/fn/index.mjs', 'export default 2'));
	expect(() => check(altered, digest)).toThrow('digest mismatch');
});

test('missing outputs, site or database drift block even the initial report', () => {
	for (const key of [
		'dist/fn/index.mjs',
		'api/migrate.mjs',
		'build/index.html',
		'build/build-manifest.txt',
		'db/migrations/lock.json'
	]) {
		expect(() => check(releaseFixture(candidate, (f) => f.delete(key)))).toThrow('Missing output');
	}
	expect(() =>
		check(releaseFixture(candidate, (f) => f.set('build/index.html', 'altered')))
	).toThrow('Site manifest mismatch');
	expect(() =>
		check(releaseFixture(candidate, (f) => f.set('db/migrations/env/0001_init.sql', 'select 2')))
	).toThrow('Migration mismatch');
	expect(() =>
		check(releaseFixture(candidate, (f) => f.delete('db/migrations/env/0001_init.sql')))
	).toThrow('Missing migration');
});

test('the verifier refuses unsafe paths, links, duplicate members and trailing data', () => {
	for (const path of [
		'build/../outside',
		'/absolute',
		'build//asset',
		'build/./app',
		'build/hidden\\file',
		'build/.env',
		'deploy.sh'
	]) {
		expect(() => check(releaseFixture(candidate, (f) => f.set(path, 'x')))).toThrow('Unsafe');
	}
	const bytes = releaseFixture(candidate);
	const link = Buffer.from(bytes);
	link[156] = 50;
	expect(() => check(link)).toThrow('header');
	expect(() => check(Buffer.concat([bytes.subarray(0, 1024), bytes]))).toThrow('duplicate');
	expect(() => check(bytes.subarray(0, -512))).toThrow('trailer');
	expect(() => check(Buffer.concat([bytes, bytes]))).toThrow('trailer');
});
