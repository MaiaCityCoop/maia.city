// Boots the PGlite environment (dev server, tests): database, socket, adapters, migrations.
// Must run before anything imports ./config, because config reads the environment on import.
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { live } from '@electric-sql/pglite/live';
import { vector } from '@electric-sql/pglite-pgvector';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const DB = new URL('../db/', import.meta.url);

/**
 * I-238: where the migrated, seeded state of an in-memory database is kept for this machine. The
 * name hashes everything that shapes that state (PGlite's version, the scopes, every migration and
 * the seed), so a changed migration never restores a stale copy.
 */
async function snapshotPath(accounts: boolean) {
	const hash = createHash('sha256').update(`accounts:${accounts}`);
	const pkg = new URL('../node_modules/@electric-sql/pglite/package.json', import.meta.url);
	hash.update(await readFile(pkg));
	for (const scope of accounts ? ['accounts', 'env'] : ['env']) {
		const dir = new URL(`migrations/${scope}/`, DB);
		for (const f of (await readdir(dir)).sort())
			hash.update(f).update(await readFile(new URL(f, dir)));
	}
	hash.update(await readFile(new URL('seed.sql', DB)));
	return join(tmpdir(), 'maia-pglite', `${hash.digest('hex').slice(0, 32)}.tar`);
}

export async function startLocal(opts: {
	dataDir: string;
	apiUrl: string;
	filesDir: string;
	log?: (m: string) => void;
}) {
	process.env.MAIA_DB = 'pglite';
	process.env.NEON_BRANCH ??= 'localhost';
	process.env.API_URL ??= opts.apiUrl;
	const { config } = await import('./config');
	const accounts = config.isAccountSystem;

	// I-238: an in-memory database starts from the migrated state the first start on this machine
	// kept, instead of replaying every migration; a data dir on disk keeps its own state.
	const memory = opts.dataDir === 'memory://';
	const snapshot = memory ? await snapshotPath(accounts) : undefined;
	const restored = snapshot
		? await readFile(snapshot)
				.then((b) => new Blob([b]))
				.catch(() => undefined) // no copy yet: this start migrates and keeps one
		: undefined;

	if (!opts.dataDir.startsWith('memory://')) await mkdir(opts.dataDir, { recursive: true });
	const pglite = await PGlite.create({
		dataDir: opts.dataDir,
		extensions: { live, vector },
		loadDataDir: restored
	});
	const socket = new PGLiteSocketServer({
		db: pglite,
		port: 0,
		host: '127.0.0.1',
		maxConnections: 8
	});
	await socket.start();
	const databaseUrl = `postgresql://postgres@${socket.getServerConn()}/postgres?sslmode=disable`;
	process.env.DATABASE_URL = databaseUrl;

	const { setAdapters, getAdapters, pgliteAdapters } = await import('./adapters');
	setAdapters(
		pgliteAdapters({
			pglite,
			databaseUrl,
			apiUrl: process.env.API_URL,
			filesDir: opts.filesDir
		})
	);
	const adapters = getAdapters();
	const { migrate } = await import('./migrations');
	// on a restored copy this only confirms every migration is there and the board is seeded
	await migrate(adapters.db.pool, { accounts, seed: true, log: opts.log ?? (() => {}) });
	if (snapshot && !restored) {
		const tar = Buffer.from(await (await pglite.dumpDataDir('none')).arrayBuffer());
		await mkdir(join(snapshot, '..'), { recursive: true });
		// written aside and renamed, so a parallel start never reads half a copy
		const part = `${snapshot}.${process.pid}.part`;
		await writeFile(part, tar);
		await rename(part, snapshot);
	}

	return {
		pglite,
		adapters,
		async stop() {
			await adapters.db.pool.end();
			await socket.stop();
			await pglite.close();
		}
	};
}
