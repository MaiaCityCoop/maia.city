// I-27: golden files. The hash of every migration and who holds which capability are frozen in the
// repository; the gates compare the code against them, so a change to either shows up in the PR's
// diff. After an intended change:
//   bun scripts/golden.ts --write
//
// I-65: one file per migration lock, and new migrations named by their UTC time, so two PRs that
// each add a migration touch no file in common and merge cleanly.
//   db/migrations/lock/<scope>/<migration>.blake3   bun scripts/golden.ts --new <scope> <slug>
// I-173: test/golden/access/<capability>.json, the groups that hold it, includes followed (I-355:
// one file per capability, so adding one touches no shared file).
// I-332: the API surface (every op's name, kind, capability and input schema, and every route) is
// not mirrored in the repository: surface() reads it from the code, and every test calls it.
import { blake3 } from '@noble/hashes/blake3.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as z from 'zod';

export const LOCK_DIR = 'db/migrations/lock';
export const ACCESS_DIR = 'test/golden/access';
/** The locks of the numbered migrations (0001..), frozen: no new entry is ever added here. */
export const LEGACY_LOCK = 'db/migrations/lock.json';
export const SCOPES = ['accounts', 'env'] as const;

type Op = { name: string; kind: string; capability: string; input: unknown };
export type Surface = { ops: Op[]; routes: string[] };

/** The API surface as plain JSON, ops and routes sorted. */
export async function surface(): Promise<Surface> {
	const { startLocal } = await import('../api/local');
	const local = await startLocal({
		dataDir: 'memory://',
		apiUrl: 'http://localhost:0',
		filesDir: `/tmp/maia-golden-${process.pid}`
	});
	try {
		const { ops } = await import('../api/ops');
		const app = (await import('../api/index')).app;
		return {
			ops: ops
				.map((o) => ({
					name: o.name,
					kind: o.kind,
					capability: o.capability,
					input: z.toJSONSchema(o.input, { io: 'input' })
				}))
				.sort((a, b) => a.name.localeCompare(b.name)),
			routes: [...new Set(app.routes.map((r) => `${r.method} ${r.path}`))].sort()
		};
	} finally {
		await local.stop();
	}
}

const json = (v: unknown) => `${JSON.stringify(v, null, '\t')}\n`;
const files = (dir: string) =>
	existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')) : [];

/** Every migration file and the BLAKE3 hash of its bytes. */
export function migrationHashes(root = '.') {
	const out: Record<string, string> = {};
	for (const scope of SCOPES)
		for (const f of readdirSync(join(root, 'db/migrations', scope))
			.filter((f) => f.endsWith('.sql'))
			.sort())
			out[`${scope}/${f}`] = bytesToHex(
				blake3(readFileSync(join(root, 'db/migrations', scope, f)))
			);
	return out;
}

/** The locked hash of every migration: the frozen legacy lock, then one file per new migration. */
export function readLocks(root = '.') {
	const legacy = join(root, LEGACY_LOCK);
	const out: Record<string, string> = existsSync(legacy)
		? (JSON.parse(readFileSync(legacy, 'utf8')) as Record<string, string>)
		: {};
	for (const scope of SCOPES) {
		const dir = join(root, LOCK_DIR, scope);
		if (!existsSync(dir)) continue;
		for (const f of readdirSync(dir).filter((f) => f.endsWith('.blake3')))
			out[`${scope}/${f.slice(0, -'.blake3'.length)}`] = readFileSync(join(dir, f), 'utf8').trim();
	}
	return out;
}

/** Locks every migration not locked yet. A lock is never rewritten: an edited migration fails. */
export function writeLocks(root = '.') {
	const locked = readLocks(root);
	for (const [f, h] of Object.entries(migrationHashes(root))) {
		if (locked[f]) continue;
		const [scope, name] = f.split('/');
		mkdirSync(join(root, LOCK_DIR, scope!), { recursive: true });
		writeFileSync(join(root, LOCK_DIR, scope!, `${name}.blake3`), `${h}\n`);
	}
}

/** Legacy migrations are numbered 0001.. without gaps; new ones carry their UTC time. */
const NAME = /^\w+\/(?:(\d{4})|(\d{14}))_[a-z0-9_]+\.sql$/;

/** What breaks the append-only rule: changed, missing or unlocked migrations, bad names, gaps. */
export function checkMigrations(root = '.'): string[] {
	const locks = readLocks(root);
	const now = migrationHashes(root);
	const problems: string[] = [];
	for (const [f, h] of Object.entries(locks))
		if (now[f] !== h) problems.push(`${f}: ${now[f] ? 'changed' : 'missing'}`);
	for (const f of Object.keys(now)) {
		if (!locks[f]) problems.push(`${f}: not locked`);
		if (!NAME.test(f)) problems.push(`${f}: name is neither 0001_x.sql nor <yyyymmddhhmmss>_x.sql`);
	}
	for (const scope of SCOPES) {
		const legacy = Object.keys(now)
			.map((f) => (f.startsWith(`${scope}/`) ? NAME.exec(f)?.[1] : undefined))
			.filter((n): n is string => !!n)
			.map(Number);
		if (legacy.some((n, i) => n !== i + 1)) problems.push(`${scope}: legacy numbering has a gap`);
	}
	return problems;
}

/** A new migration's file name: its UTC time to the second, then the slug. */
export function migrationName(slug: string, at = new Date()) {
	if (!/^[a-z0-9_]+$/.test(slug)) throw new Error('slug: lowercase letters, digits and _ only');
	return `${at.toISOString().replace(/\D/g, '').slice(0, 14)}_${slug}.sql`;
}

if (import.meta.main && process.argv[2] === '--new') {
	const [scope, slug] = process.argv.slice(3);
	if (!SCOPES.includes(scope as (typeof SCOPES)[number]) || !slug)
		throw new Error('usage: bun scripts/golden.ts --new <accounts|env> <slug>');
	const path = join('db/migrations', scope!, migrationName(slug));
	writeFileSync(path, `-- ${slug}\n`);
	console.log(`created ${path}; run bun run golden once it is written`);
}

/** Each declared capability and the groups that hold it, sorted: the access golden's content. */
export async function holders(): Promise<Record<string, string[]>> {
	const { declared, matrix } = await import('../api/access');
	const m = matrix();
	return Object.fromEntries(
		Object.keys(declared())
			.sort()
			.map((c) => [c, Object.keys(m).filter((g) => m[g]!.includes(c))])
	);
}

/** The access golden as its files hold it. */
export function readAccess(root = '.'): Record<string, string[]> {
	const dir = join(root, ACCESS_DIR);
	return Object.fromEntries(
		files(dir)
			.sort()
			.map((f) => [f.slice(0, -5), JSON.parse(readFileSync(join(dir, f), 'utf8')) as string[]])
	);
}

/** Writes one file per capability and removes the files of capabilities that are gone. */
export function writeAccess(h: Record<string, string[]>, root = '.') {
	const dir = join(root, ACCESS_DIR);
	mkdirSync(dir, { recursive: true });
	for (const f of files(dir)) if (!(f.slice(0, -5) in h)) rmSync(join(dir, f));
	for (const [c, groups] of Object.entries(h)) writeFileSync(join(dir, `${c}.json`), json(groups));
}

if (import.meta.main && process.argv.includes('--write')) {
	writeLocks();
	writeAccess(await holders());
	console.log(`wrote ${LOCK_DIR} and ${ACCESS_DIR}`);
}
