import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { sourceHash } from '../api/gates/snapshot';
import { REPOSITORY } from '../api/urls';
import { verifyBootstrap } from '../delivery/bootstrap';
import { releaseFixture } from './helpers/release-fixture';

const sha = (bytes: string | Buffer) => createHash('sha256').update(bytes).digest('hex');

test('offline bootstrap pins the local main ref and archive and rejects a self-consistent substitute', () => {
	const temp = realpathSync(mkdtempSync(join(tmpdir(), 'maia-bootstrap-')));
	const root = join(temp, 'repo');
	const archive = join(temp, 'release.tar');
	const git = (...args: string[]) =>
		execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
	try {
		mkdirSync(root);
		git('init', '-q');
		git('remote', 'add', 'origin', `https://github.com/${REPOSITORY}.git`);
		releaseFixture('', (files) => {
			for (const [name, content] of files) {
				if (/^(candidate$|build\/|dist\/|api\/migrate.mjs$)/.test(name)) continue;
				const path = join(root, name);
				mkdirSync(dirname(path), { recursive: true });
				writeFileSync(path, content);
			}
		});
		git('add', '.');
		const commit = () =>
			git(
				'-c',
				'user.name=Fixture',
				'-c',
				'user.email=test@example.invalid',
				'commit',
				'--allow-empty',
				'-qm',
				'reviewed'
			);
		commit();
		const previous = git('rev-parse', 'HEAD');
		commit();
		const main = git('rev-parse', 'HEAD');
		const pin = (value: string) => git('update-ref', 'refs/remotes/origin/main', value);
		pin(previous);
		let site = '';
		const bytes = releaseFixture(main, (files) => {
			site = sha(files.get('build/build-manifest.txt')!);
		});
		const digest = sha(bytes);
		const verify = () => verifyBootstrap(root, main, archive, digest);
		writeFileSync(archive, bytes);
		expect(verify).toThrow('Stale runner');
		pin(main);
		expect(verify()).toEqual({
			runner: main,
			artifact: digest,
			bundle: sha('export default 1'),
			site
		});
		expect(() => verifyBootstrap(root, previous, archive, digest)).toThrow('checkout changed');
		for (const value of ['', digest.slice(0, 63), 'a'.repeat(64)])
			expect(() => verifyBootstrap(root, main, archive, value)).toThrow('digest');
		const substitute = (edit: (files: Map<string, string>) => void) => {
			const replacement = releaseFixture(main, edit);
			writeFileSync(archive, replacement);
			return () => verifyBootstrap(root, main, archive, sha(replacement));
		};
		expect(substitute((files) => files.set('candidate', `${previous}\n`))).toThrow(
			'candidate mismatch'
		);
		for (const name of ['api/jobs.ts', 'neon.ts', 'bun.lock', 'package.json', 'db/seed.sql'])
			expect(substitute((files) => files.set(name, 'changed'))).toThrow('Bootstrap input');
		expect(
			substitute((files) => {
				const sql = 'select 2';
				const name = 'env/0001_init.sql';
				files.set(`db/migrations/${name}`, sql);
				files.set(
					'db/migrations/lock.json',
					JSON.stringify({
						...JSON.parse(files.get('db/migrations/lock.json')!),
						[name]: sourceHash(Buffer.from(sql))
					})
				);
			})
		).toThrow('Bootstrap input');
		expect(
			substitute((files) => {
				const sql = 'select 2';
				files.set('db/migrations/env/extra.sql', sql);
				files.set('db/migrations/lock/env/extra.sql.blake3', sourceHash(Buffer.from(sql)));
			})
		).toThrow('Unexpected bootstrap input');
		substitute((files) => files.set('dist/fn/index.mjs', 'changed'));
		expect(verify).toThrow('digest mismatch');
		writeFileSync(archive, bytes);
		writeFileSync(join(root, 'neon.ts'), 'edited');
		expect(verify).toThrow('checkout changed');
	} finally {
		rmSync(temp, { recursive: true, force: true });
	}
}, 60000);
