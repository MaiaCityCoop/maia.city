import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Pool } from 'pg';
import { z } from 'zod';
import { LIVE_API_URL } from '../api/urls';
import { requireActions, trustedCheckout, verifyOrigin } from './actions';
import { pullTarget } from './neon';
import { stopwatch, wakeLive } from './pace';

type Operation = Parameters<typeof requireActions>[1];
type Stream = { verified: string; runner: string; policy: string };

export function dispatch(settings: NodeJS.ProcessEnv) {
	const operation = settings.MAIA_OPERATION as Operation;
	const runner = requireActions(settings, operation);
	if (settings.MAIA_RUNNER !== runner) throw Error('Runner pin mismatch');
	return { operation, runner };
}

export function proposal(settings: NodeJS.ProcessEnv, runner: string, stream?: Stream) {
	const base = settings.MAIA_BASE;
	const policy = settings.MAIA_POLICY;
	const review = settings.MAIA_REVIEW ?? '';
	if (!base || base !== (stream?.verified ?? runner) || !policy || !/^[0-9a-f]{64}$/.test(policy))
		throw Error('Invalid policy pins');
	if (/^I-[1-9][0-9]*$/.test(review)) return { base, runner, policy, intent: review };
	if (!stream || !z.uuid().safeParse(review).success) throw Error('Invalid review');
	return { base, runner, policy, rollback: review };
}

// Public Actions logs need the commitment, never the detailed Live change list.
export function reviewPins(review: Awaited<ReturnType<typeof import('./policy').stagePolicy>>) {
	const { id, base, runner, policy, previous, mode, checks, changes, digest } = review;
	return {
		id,
		base,
		runner,
		policy,
		previous,
		mode,
		checks,
		changes: changes.length,
		digest
	};
}

async function run() {
	const { operation, runner } = dispatch(process.env);
	const root = resolve(import.meta.dir, '..');
	const git = trustedCheckout(root, runner);
	verifyOrigin(git, runner);
	const settings = { ...process.env };
	for (const key of Object.keys(process.env))
		if (!['PATH', 'HOME', 'TMPDIR', 'LANG', 'LC_ALL', 'USER'].includes(key))
			delete process.env[key];
	process.env.API_URL = LIVE_API_URL;
	process.env.NEON_BRANCH = 'live';
	const host = settings.MAIA_LIVE_PGHOST;
	const key = settings.NEON_API_KEY;
	if (!host || !key) throw Error('Missing Live configuration');
	const took = stopwatch();
	// Live's database answers every operation. A delivery also needs its target: on live that is the
	// same branch, read once, on next a second one, read at the same time.
	const [live, branch] = await Promise.all([
		pullTarget(key, 'live', host, operation === 'live'),
		operation === 'next' ? pullTarget(key, 'next', settings.MAIA_TARGET_PGHOST ?? '', true) : null
	]);
	took('Neon connections');
	const db = new Pool({
		connectionString: live.database,
		max: 2,
		connectionTimeoutMillis: 10000
	});
	try {
		const { inspect, requirePolicyWindow } = await import('./inspect');
		const status = await inspect(db);
		if (operation === 'inspect') return status;
		const { installed, stream } = status;
		if (!installed) throw Error('Missing delivery schema');
		if (operation === 'policy') {
			requirePolicyWindow(status);
			const request = proposal(settings, runner, stream ?? undefined);
			const dir = mkdtempSync(join(tmpdir(), 'maia-policy-'));
			try {
				git('clone', '--shared', '--no-checkout', '--', root, dir);
				git('-C', dir, 'checkout', '--detach', request.base);
				const { pgDatabase } = await import('../api/adapters/pg');
				const { stagePolicy } = await import('./policy');
				return reviewPins(await stagePolicy({ db: pgDatabase(db) }, dir, request));
			} finally {
				rmSync(dir, { recursive: true, force: true });
			}
		}
		if (stream?.runner !== runner) throw Error('Unsigned runner');
		if (operation === 'publish') {
			const { gitPublisher, publishNext } = await import('./publish');
			const hint = settings.MAIA_SUSPECT
				? z
						.object({
							snapshot: z.string().regex(/^[1-9][0-9]{0,17}$/),
							suspect: z.string().regex(/^[1-9][0-9]{0,17}$/)
						})
						.parse({ snapshot: settings.MAIA_SNAPSHOT, suspect: settings.MAIA_SUSPECT })
				: undefined;
			const published = await publishNext(gitPublisher(db, root, undefined, runner, hint).next);
			await wakeLive();
			return published;
		}
		if (!settings.RUNNER_TEMP || !settings.MAIA_SNAPSHOT) throw Error('Missing snapshot');
		const { applyDeployment } = await import('./deploy-host');
		await applyDeployment(
			db,
			operation,
			settings.MAIA_SNAPSHOT,
			join(settings.RUNNER_TEMP, 'evidence', 'release.tar'),
			settings,
			branch ?? live
		);
		return { operation, snapshot: settings.MAIA_SNAPSHOT };
	} finally {
		await db.end();
	}
}

if (import.meta.main)
	try {
		console.log(JSON.stringify(await run()));
	} catch {
		console.error(
			'Delivery failed. Check runner, database identity, Live authorization and artifact pins.'
		);
		process.exitCode = 1;
	}
