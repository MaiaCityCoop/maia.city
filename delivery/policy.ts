// Operator-only policy proposal. Never signs a request or writes the stream.
import { spawnSync } from 'node:child_process';
import { hostname } from 'node:os';
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import type { PoolClient } from 'pg';
import { z } from 'zod';
import { restore, type Plan } from '../api/gates/snapshot';
import type { OpContext } from '../api/ops/registry';
import { register } from '../api/ops/snapshot';
import { checkout } from './checkout';

const sha = z.string().regex(/^[a-f0-9]{40}$/);
const input = z
	.strictObject({
		base: sha,
		runner: sha,
		policy: z.string().regex(/^[a-f0-9]{64}$/),
		intent: z.union([z.uuid(), z.string().regex(/^I-[1-9][0-9]*$/)]).optional(),
		rollback: z.uuid().optional()
	})
	.refine((r) => !!r.intent !== !!r.rollback);
type Request = z.infer<typeof input>;

function git(root: string, ...args: string[]) {
	const r = spawnSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], {
		cwd: root,
		encoding: 'utf8',
		env: {
			PATH: '/usr/local/bin:/usr/bin:/bin',
			GIT_CONFIG_NOSYSTEM: '1',
			GIT_TERMINAL_PROMPT: '0'
		},
		timeout: 60000
	});
	if (r.status !== 0) throw Error('Policy checkout unavailable');
	return r.stdout.trimEnd();
}

async function installed(ctx: OpContext, policy: string): Promise<Plan> {
	const [p] = await ctx.db.query<Omit<Parameters<typeof restore>[0], 'extra'>>(
		`SELECT p.digest AS policy,p.required::text[] AS required,
 jsonb_agg(jsonb_build_object('key',o.key,'mount',o.mount,'path',o.location,'check',o.spec)) AS definitions
 FROM delivery.policy p JOIN delivery.obligation o ON o.key=ANY(p.required)
 WHERE p.digest=$1 GROUP BY p.digest,p.required`,
		[policy]
	);
	if (!p) throw Error('Missing policy');
	return restore({ ...p, extra: [] });
}

function transactional(ctx: OpContext, client: PoolClient): OpContext {
	return {
		...ctx,
		db: { ...ctx.db, query: async (sql, params) => (await client.query(sql, params)).rows }
	};
}

export async function stagePolicy(ctx: OpContext, root: string, request: Request) {
	const { intent, rollback, policy, runner, base } = input.parse(request);
	const { policyPlan } = await import('../api/ops/policy-plan');
	const { intentId } = await import('../api/ops/intents');
	const id = intent ? await intentId(ctx, intent) : null;

	const reviewed = id ? await policyPlan(ctx, id) : await installed(ctx, policy);
	if (reviewed.policy !== policy) throw Error('Review does not match Live policy');
	checkout(root, base, undefined, reviewed.protected);

	// The short write transaction never waits for Git.
	const db = await ctx.db.pool.connect();
	try {
		await db.query('BEGIN');
		const t = transactional(ctx, db);
		if (id) {
			await db.query(
				'LOCK TABLE gate,gate_change,gate_def,baseline,ref,intent IN SHARE MODE NOWAIT'
			);
			const current = await policyPlan(t, id);
			if (current.policy !== policy) throw Error('Policy changed during review');
			await register(db, current);
		} else {
			const { rowCount } = await db.query(
				`SELECT 1 FROM delivery.policy_request r JOIN delivery.stream s ON s.verified=$1
 WHERE r.id=$2 AND r.base=$1 AND r.policy=$3 AND r.runner=$4 AND r.receipt IS NOT NULL AND r.signed_at IS NOT NULL
 AND r.id=(SELECT predecessor FROM delivery.policy_request WHERE signed_at IS NOT NULL ORDER BY signed_at DESC LIMIT 1)`,
				[base, rollback, policy, runner]
			);
			if (rowCount !== 1)
				throw Error('Rollback requires the signed predecessor on the current verified base');
		}
		await installed(t, policy);
		const {
			rows: [row]
		} = await db.query<{ id: string }>('SELECT delivery.request_policy($1,$2,$3,$4,$5) AS id', [
			id,
			base,
			runner,
			policy,
			rollback ?? null
		]);
		if (!row?.id) throw Error('Missing policy request');
		await db.query('COMMIT');
		return { id: row.id, base, runner, policy, required: reviewed.required.length };
	} catch (error) {
		await db.query('ROLLBACK');
		throw error;
	} finally {
		db.release();
	}
}

async function main() {
	const [command, key, base, runner, policy, ...extra] = process.argv.slice(2);
	if ((command !== 'stage' && command !== 'rollback') || extra.length)
		throw Error('Invalid command');
	const request = input.parse({
		base,
		runner,
		policy,
		[command === 'stage' ? 'intent' : 'rollback']: key
	});
	const { config, readEnv, LIVE_API_URL } = await import('../api/config');
	const root = readEnv('MAIA_POLICY_CHECKOUT');
	const host = resolve(import.meta.dir, '..');
	if (
		!config.github.acceptSnapshots ||
		config.apiUrl !== LIVE_API_URL ||
		readEnv('MAIA_POLICY_HOST') !== hostname() ||
		readEnv('MAIA_POLICY_RUNNER') !== runner ||
		readEnv('CI') ||
		readEnv('GITHUB_ACTIONS') ||
		readEnv('ACTIONS_ID_TOKEN_REQUEST_TOKEN') ||
		!root ||
		realpathSync(root) !== root ||
		realpathSync(host) !== host ||
		git(host, 'rev-parse', 'HEAD') !== runner ||
		git(host, 'rev-parse', 'refs/remotes/origin/main') !== runner ||
		[host, root].some(
			(dir) =>
				git(dir, 'remote', 'get-url', '--all', 'origin') !==
					`https://github.com/${config.github.repository}.git` ||
				git(dir, 'status', '--porcelain', '--untracked-files=all')
		)
	)
		throw Error('Untrusted policy host');
	const { contextFor, SYSTEMS } = await import('../api/ops');
	const ctx = contextFor(SYSTEMS.release);
	try {
		const url = new URL(ctx.db.pool.options.connectionString ?? '');
		if (
			!['postgresql:', 'postgres:'].includes(url.protocol) ||
			!/^ep-[a-z0-9-]+\.c-\d+\.eu-central-1\.aws\.neon\.tech$/.test(url.hostname) ||
			url.hostname.includes('-pooler.') ||
			[...url.searchParams.keys()].some((k) => k !== 'sslmode' && k !== 'channel_binding') ||
			url.searchParams.getAll('sslmode').length !== 1 ||
			url.hostname !== readEnv('MAIA_LIVE_PGHOST') ||
			url.searchParams.get('sslmode') !== 'verify-full'
		)
			throw Error('Unexpected Live database');
		console.log(JSON.stringify(await stagePolicy(ctx, root, request)));
	} finally {
		await ctx.db.pool.end();
	}
}

if (import.meta.main)
	try {
		await main();
	} catch {
		console.error(
			'Policy proposal failed. Verify the trusted host, reviewed hashes, committed sources and Live state.'
		);
		process.exitCode = 1;
	}
