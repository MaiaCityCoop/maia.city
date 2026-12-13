// Deliberately tiny synthetic build. The exercise never deploys these bytes.
import { createHash } from 'node:crypto';
import { sourceHash } from '../../api/gates/snapshot';
import { artifactHeader } from '../../delivery/artifact';

export function releaseFixture(
	candidate: string,
	edit?: (files: Map<string, string>) => void,
	site: Record<`build/${string}`, string> = {}
) {
	const files = new Map(
		Object.entries({
			candidate: candidate + '\n',
			'dist/fn/index.mjs': 'export default 1',
			'api/jobs.ts': 'export {}',
			'api/migrate.mjs': 'export {}',
			'neon.ts': 'export {}',
			'package.json': '{}',
			'bun.lock': '{}',
			'db/seed.sql': 'select 1',
			'build/.nojekyll': '',
			'build/404.html': 'app',
			'build/index.html': 'app',
			'build/_app/immutable/entry/app.fixture.js': 'export {}',
			'build/_app/immutable/entry/start.fixture.js': 'export {}',
			...site
		})
	);
	const locks: Record<string, string> = {};
	for (const scope of ['accounts', 'env']) {
		const name = scope + '/0001_init.sql';
		files.set('db/migrations/' + name, 'select 1');
		locks[name] = sourceHash(Buffer.from('select 1'));
	}
	files.set('db/migrations/lock.json', JSON.stringify(locks));
	files.set(
		'build/build-manifest.txt',
		[...files.keys()]
			.filter((k) => k.startsWith('build/'))
			.sort()
			.map(
				(k) => createHash('sha256').update(files.get(k)!).digest('hex') + '  ./' + k.slice(6) + '\n'
			)
			.join('')
	);
	edit?.(files);
	const blocks: Buffer[] = [];
	for (const path of [...files.keys()].sort()) {
		const bytes = Buffer.from(files.get(path)!);
		blocks.push(
			artifactHeader(path, bytes.length),
			bytes,
			Buffer.alloc((512 - (bytes.length % 512)) % 512)
		);
	}
	return Buffer.concat([...blocks, Buffer.alloc(1024)]);
}
