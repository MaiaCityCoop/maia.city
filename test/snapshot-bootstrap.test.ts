import { expect, test } from 'bun:test';
import { fixtureGit } from './helpers/git';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { sourceHash } from '../api/gates/snapshot';
import { REPOSITORY } from '../api/urls';
import { verifyBootstrap } from '../delivery/bootstrap';
import { releaseFixture } from './helpers/release-fixture';

const sha = (bytes: string | Buffer) => createHash('sha256').update(bytes).digest('hex');

const step = 'env/20261213002100_delivery_reapproval.sql';
const activation = 'build/login/activate/index.html';
const shell = (version: string) => `<script>
	const kit = { version: "${version}" };
	import("../../_app/immutable/entry/start.fixture.js");
	import("../../_app/immutable/entry/app.fixture.js");
</script>`;
const fixture = (
	sha: string,
	edit: (files: Map<string, string>) => void,
	page: string | null = shell(sha),
	version = sha
) =>
	releaseFixture(
		sha,
		(files) => {
			files.set('db/migrations/' + step, 'select 2');
			files.set('db/migrations/lock/' + step + '.blake3', sourceHash(Buffer.from('select 2')));
			edit(files);
		},
		{
			'build/_app/version.json': JSON.stringify({ version }),
			...(page === null ? {} : { [activation]: page })
		}
	);

test('offline bootstrap pins the local main ref and archive and rejects a self-consistent substitute', () => {
	const temp = realpathSync(mkdtempSync(join(tmpdir(), 'maia-bootstrap-')));
	const root = join(temp, 'repo');
	const archive = join(temp, 'release.tar');
	const git = fixtureGit(root);
	try {
		mkdirSync(root);
		git('init', '-q');
		git('remote', 'add', 'origin', `https://github.com/${REPOSITORY}.git`);
		fixture('', (files) => {
			for (const [name, content] of files) {
				if (/^(candidate$|build\/|dist\/)/.test(name)) continue;
				const path = join(root, name);
				mkdirSync(dirname(path), { recursive: true });
				writeFileSync(path, content);
			}
		});
		git('add', '.');
		const commit = () => git('commit', '--allow-empty', '-qm', 'reviewed');
		commit();
		const previous = git('rev-parse', 'HEAD');
		commit();
		const main = git('rev-parse', 'HEAD');
		const pin = (value: string) => git('update-ref', 'refs/remotes/origin/main', value);
		pin(previous);
		let site = '';
		const bytes = fixture(main, (files) => {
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
		const substitute = (
			edit: (files: Map<string, string>) => void,
			page?: string | null,
			version?: string
		) => {
			const replacement = fixture(main, edit, page, version);
			writeFileSync(archive, replacement);
			return () => verifyBootstrap(root, main, archive, sha(replacement));
		};
		// Regenerate the manifest for each substitute. Only the reviewed archive pin
		// can distinguish different, internally consistent generated page bytes.
		const replacePage = (page: string | null) => substitute(() => {}, page);
		expect(replacePage(null)).toThrow('Missing activation page');
		expect(replacePage('')).toThrow('Empty output ' + activation);
		const page = shell(main);
		expect(replacePage(shell(previous))).toThrow('Activation version mismatch');
		expect(substitute(() => {}, page, previous)).toThrow('Activation version mismatch');
		expect(replacePage(page.replace('app.fixture', 'app.absent'))).toThrow(
			'Invalid activation asset'
		);
		expect(replacePage(page.replace('import(', 'href='))).toThrow('Missing activation entry');
		for (const url of [
			'../../_app/immutable/chunks/lost.js',
			'../../_app/immutable/assets/lost.css',
			'https://other.invalid/app.js'
		])
			expect(replacePage(`${page}<link href="${url}">`)).toThrow('Invalid activation asset');
		replacePage(`${page}<!-- changed -->`);
		expect(verify).toThrow('digest mismatch');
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
		expect(substitute((files) => files.set('api/migrate.mjs', 'changed'))).toThrow('Unsafe');
		substitute((files) => {
			files.set('build/index.html', 'changed');
			files.set(
				'build/build-manifest.txt',
				files
					.get('build/build-manifest.txt')!
					.replace(sha('app') + '  ./index.html', sha('changed') + '  ./index.html')
			);
		});
		expect(verify).toThrow('digest mismatch');
		git('remote', 'set-url', '--push', 'origin', 'https://example.invalid/elsewhere');
		expect(verify).toThrow('Unexpected origin');
		git('config', '--unset', 'remote.origin.pushurl');
		expect(
			substitute((files) => {
				files.set('build/CNAME', 'other.invalid');
				files.set(
					'build/build-manifest.txt',
					files
						.get('build/build-manifest.txt')!
						.replace('  ./404.html\n', '  ./404.html\n' + sha('other.invalid') + '  ./CNAME\n')
				);
			})
		).toThrow('deployment domain');
		// Dropping both a reviewed timestamped migration and its lock leaves an
		// internally consistent archive. The Git inventory must still reject it.
		expect(
			substitute((files) => {
				files.delete('db/migrations/' + step);
				files.delete('db/migrations/lock/' + step + '.blake3');
			})
		).toThrow('Bootstrap input');
		writeFileSync(archive, bytes);
		writeFileSync(join(root, 'neon.ts'), 'edited');
		expect(verify).toThrow('checkout changed');
	} finally {
		rmSync(temp, { recursive: true, force: true });
	}
}, 60000);

test('only a pinned main build can hand inert bytes to the initial attestation job', async () => {
	const flow = Bun.YAML.parse(await Bun.file('.github/workflows/initial-build.yml').text()) as any;
	const { quality, build, attest } = flow.jobs;
	expect(Object.keys(flow.on)).toEqual(['workflow_dispatch']);
	expect(flow.on.workflow_dispatch.inputs.runner.required).toBe(true);
	expect(JSON.stringify(flow)).not.toMatch(/\bsecrets\b|github\.token/i);
	for (const job of [quality, build, attest]) {
		const conditions = job.if.split(/\s*&&\s*/);
		expect(conditions).toContain("github.ref == 'refs/heads/main'");
		expect(conditions).toContain('github.sha == inputs.runner');
		expect(conditions).toContain('github.run_attempt == 1');
	}
	for (const job of [quality, build])
		expect(job.permissions ?? flow.permissions).toEqual({ contents: 'read' });
	for (const s of build.steps.filter((s: any) => s.uses?.startsWith('actions/checkout@')))
		expect(s.with['persist-credentials']).toBe(false);
	expect(attest.permissions).toEqual({
		contents: 'read',
		attestations: 'write',
		'id-token': 'write'
	});
	expect(attest.needs).toEqual(expect.arrayContaining(['build', 'quality']));
	expect(build.outputs.id).toBe(`\${{ steps.upload.outputs.artifact-id }}`);
	expect(build.outputs.digest).toBe(`\${{ steps.check.outputs.digest }}`);
	const actions = attest.steps.filter((s: any) => s.uses);
	expect(actions.map((s: any) => s.uses.split('@')[0])).toEqual([
		'actions/download-artifact',
		'actions/attest-build-provenance'
	]);
	const [download, provenance] = actions;
	expect(download.with['artifact-ids']).toBe(`\${{ needs.build.outputs.id }}`);
	const subject = `${download.with.path}/release.tar`;
	expect(provenance.with['subject-path']).toBe(subject);
	for (const s of attest.steps) {
		if (!s.run) continue;
		expect(s.run).not.toMatch(/\$\(|[`<>;]/);
		for (const command of s.run.trim().split(/\s*[&|\n]+\s*/))
			expect(command).toMatch(/^(\[\[ |set |test |printf |sha256sum --check |"\$\w+" =~ )/);
	}
	const verify = attest.steps
		.slice(attest.steps.indexOf(download) + 1, attest.steps.indexOf(provenance))
		.find((s: any) => s.run?.includes('sha256sum --check'));
	expect(verify.env.DIGEST).toBe(`\${{ needs.build.outputs.digest }}`);
	const checksum = verify.run
		.split('\n')
		.find((line: string) => line.includes('sha256sum --check'));
	expect(checksum).toContain(subject);
	expect(checksum).toContain('"$DIGEST"');
});
