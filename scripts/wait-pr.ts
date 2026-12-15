// Wait for Live verification of one exact PR head. A GitHub check cannot settle it.
// bun scripts/wait-pr.ts <pr> [minutes]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { API } from '../api/provenance';
import { retry } from '../api/retry';
import { prStatus, type PrFacts, type PrSnapshot } from '../api/shared';

export const EVERY_MS = 30_000;

/**
 * Live's word on the revision over GitHub's facts. Only this script needs it: the board reads live's
 * state through statusOf, so it stays out of the first load (I-484).
 */
export function verdictOf(facts: PrFacts | undefined, revision: PrSnapshot['revision']) {
	const failed = (reason: string) => ({ state: 'failed' as const, reason });
	const pending = (reason: string) => ({ state: 'pending' as const, reason });
	if (facts && (revision === 'failed' || revision === 'paused' || revision === 'refused'))
		return failed(`Live verification ${revision}`);
	const status = prStatus(facts, revision);
	if (status.reason !== 'waits for its builder to say READY') return status;
	if (revision === 'blocked') return pending('waits for dependencies or a decision');
	if (revision === 'verified') return { state: 'verified' as const, reason: 'verified by Live' };
	if (revision === 'ready' || revision === 'checking')
		return pending(`Live verification: ${revision}`);
	return status;
}

type Snapshot = PrSnapshot | null;

async function readPr(pr: number): Promise<Snapshot> {
	const res = await fetch(`${API.live}/pr/${pr}`, {
		signal: AbortSignal.timeout(10_000)
	});
	if (res.status === 404) return null;
	if (!res.ok) throw new Error(`live /pr/${pr}: ${res.status}`);
	return (await res.json()) as Snapshot;
}

type Deps = {
	read?: (pr: number) => Snapshot | Promise<Snapshot>;
	dir?: string;
	sleep?: (ms: number) => Promise<void>;
	now?: () => number;
	deadlineMs?: number;
	head?: string;
};

export async function waitPr(pr: number, d: Deps = {}) {
	const file = join(d.dir ?? tmpdir(), `maia-pr-${pr}.json`);
	const now = d.now ?? Date.now;
	let head = d.head;
	const look = async (): Promise<Snapshot> => {
		const seen = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
		if (
			seen &&
			'snapshot' in seen &&
			(!head || !seen.snapshot || seen.snapshot.head_sha === head) &&
			now() - seen.at < EVERY_MS
		)
			return seen.snapshot;
		const snapshot = await (d.read ?? readPr)(pr);
		writeFileSync(file, JSON.stringify({ at: now(), snapshot }));
		return snapshot;
	};
	return retry(
		async () => {
			const snapshot = await look();
			if (!snapshot?.head_sha || !/^[a-f0-9]{40}$/.test(snapshot.head_sha))
				throw Error(`Live holds no open head for #${pr}`);
			head ??= snapshot.head_sha;
			if (snapshot.head_sha !== head)
				throw Error(`waiting for ${head.slice(0, 7)}, Live shows ${snapshot.head_sha.slice(0, 7)}`);
			const status = verdictOf(snapshot.facts, snapshot.revision);
			if (status.state === 'pending') throw Error(status.reason);
			return { head, ...status };
		},
		{
			attempts: Number.POSITIVE_INFINITY,
			baseMs: EVERY_MS,
			maxMs: 2 * EVERY_MS,
			minMs: () => EVERY_MS,
			deadlineMs: d.deadlineMs ?? 30 * 60_000,
			sleep: d.sleep
		}
	);
}

const git = (...args: string[]) =>
	Bun.spawnSync(['git', ...args])
		.stdout.toString()
		.trim();

/** The local HEAD when this checkout is on the PR's branch: what was just pushed. */
function localHead(pr: number): string | undefined {
	const p = Bun.spawnSync([
		'gh',
		'pr',
		'view',
		String(pr),
		'--json',
		'headRefName',
		'-q',
		'.headRefName'
	]);
	const branch = p.exitCode === 0 ? p.stdout.toString().trim() : '';
	if (!branch || git('rev-parse', '--abbrev-ref', 'HEAD') !== branch) return undefined;
	return git('rev-parse', 'HEAD') || undefined;
}

if (import.meta.main) {
	const [pr, minutes] = process.argv.slice(2).map(Number);
	if (!pr) throw new Error('usage: bun scripts/wait-pr.ts <pr> [minutes]');
	const checks = await waitPr(pr, {
		...(minutes ? { deadlineMs: minutes * 60_000 } : {}),
		head: localHead(pr)
	});
	console.log(JSON.stringify(checks));
	if (checks.state !== 'verified') process.exit(1);
}
