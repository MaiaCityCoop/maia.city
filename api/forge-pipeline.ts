// I-252: the healing pass's GitHub side. branchesAndRuns reads what the pass decides from beside
// the open PRs (branch heads, the last 200 workflow runs; api/forge.ts reads the PRs); heal carries out
// one action as the App. I-255: it also reads the rulesets and attestations live checks itself. Live sends every heal through the outbox (api/ops/forge-outbox.ts).
import { HEALED_WORKFLOWS } from './checks';
import type { Forge, RunTime } from './forge';
import { API, gh, ghWrite, githubError, mergePr } from './forge-http';
import { promote } from './forge-promote';
import { StatementSchema, type Statement } from './provenance';
import { dropNote, type Action, type Run, WORKFLOW_FILE } from './reconcile';
import type { Ruleset } from './rulesets';
import { egress } from './services';

const BY_NAME: Record<string, Run['workflow']> = HEALED_WORKFLOWS;

type ApiRun = {
	id: number;
	name: string;
	head_sha: string;
	status: Run['status'];
	conclusion: string | null;
	created_at: string;
};

/**
 * The facts the healing pass reads beside the open PRs (api/forge.ts reads those, with the one PR
 * snapshot, I-319): branch heads and the last 200 workflow runs.
 */
export async function branchesAndRuns(repo: string, token: string) {
	const branches = await Promise.all(
		(['main', 'next', 'live'] as const).map(async (name) => {
			const c = await gh<{
				parents: { sha: string }[];
				sha: string;
				commit: { committer: { date: string } };
			}>(`/repos/${repo}/commits/${name}`, token);
			return {
				name,
				carried: c.parents?.[1]?.sha,
				sha: c.sha,
				at: Date.parse(c.commit.committer.date)
			};
		})
	);
	const pages = await Promise.all(
		[1, 2].map((page) =>
			gh<{ workflow_runs: ApiRun[] }>(
				`/repos/${repo}/actions/runs?per_page=100&page=${page}`,
				token
			)
		)
	);
	const runs = pages
		.flatMap((p) => p.workflow_runs)
		.filter((r) => BY_NAME[r.name])
		.map((r) => ({
			id: r.id,
			workflow: BY_NAME[r.name]!,
			sha: r.head_sha,
			status: r.status,
			conclusion: r.conclusion,
			created: Date.parse(r.created_at)
		}));
	return { branches, runs };
}

/** Carries out one healing action as the App. */
async function healOne(repo: string, token: string, a: Exclude<Action, { do: 'alarm' }>) {
	const r = `/repos/${repo}`;
	if (a.do === 'dispatch')
		return ghWrite(
			`${r}/actions/workflows/${WORKFLOW_FILE[a.workflow]}/dispatches`,
			token,
			'POST',
			{
				ref: a.ref
			}
		);
	if (a.do === 'rerun') return ghWrite(`${r}/actions/runs/${a.run}/rerun`, token, 'POST');
	if (a.do === 'cancel') return ghWrite(`${r}/actions/runs/${a.run}/cancel`, token, 'POST');
	if (a.do === 'reopen') {
		// Reopening is the only way to fire pull_request again.
		await ghWrite(`${r}/pulls/${a.pr}`, token, 'PATCH', { state: 'closed' });
		return ghWrite(`${r}/pulls/${a.pr}`, token, 'PATCH', { state: 'open' });
	}
	if (a.do === 'promote') return promote(repo, token, a, gh, mergePr);
	// Persisted actions from an older deployment must never fall through to a destructive write.
	if (a.do !== 'drop') throw new Error('unknown pipeline action');
	// I-203: a revert that can never land is closed with a note and its branch deleted.
	await ghWrite(`${r}/issues/${a.pr}/comments`, token, 'POST', { body: dropNote(a) });
	await ghWrite(`${r}/pulls/${a.pr}`, token, 'PATCH', { state: 'closed' });
	return ghWrite(`${r}/git/refs/heads/${a.branch}`, token, 'DELETE');
}

/** I-274: the most pages of 100 runs harness.metrics reads for one window. */
const RUN_PAGES = 10;

/** I-274: every workflow run created since then, with when it started and ended; read-only. */
async function readRunTimes(repo: string, token: string, since: number): Promise<RunTime[]> {
	const day = new Date(since).toISOString().slice(0, 10);
	const out: RunTime[] = [];
	for (let page = 1; page <= RUN_PAGES; page++) {
		const { workflow_runs } = await gh<{
			workflow_runs: { id: number; status: string; run_started_at: string; updated_at: string }[];
		}>(`/repos/${repo}/actions/runs?created=%3E%3D${day}&per_page=100&page=${page}`, token);
		for (const r of workflow_runs)
			out.push({
				id: r.id,
				started: Date.parse(r.run_started_at),
				ended: r.status === 'completed' ? Date.parse(r.updated_at) : null
			});
		if (workflow_runs.length < 100) break;
	}
	const runs = out.filter((r) => r.started >= since);
	// I-273: the runner queue, from the jobs of the newest completed runs only (one request each).
	const sample = new Set(sampleRuns(runs));
	await Promise.all(
		runs
			.filter((r) => sample.has(r.id))
			.map(async (r) => {
				const { jobs } = await gh<{ jobs: Job[] }>(
					`/repos/${repo}/actions/runs/${r.id}/jobs?per_page=100`,
					token
				);
				r.queued = jobQueues(jobs);
			})
	);
	return runs;
}

/** I-273: how many of the newest completed runs have their jobs read for the runner queue. */
export const JOB_SAMPLE = 20;

/** I-273: the ids of the newest completed runs, newest first, at most JOB_SAMPLE. */
export function sampleRuns(runs: RunTime[]): number[] {
	return runs
		.filter((r) => r.ended !== null)
		.sort((a, b) => b.ended! - a.ended!)
		.slice(0, JOB_SAMPLE)
		.map((r) => r.id);
}

type Job = { created_at: string; started_at: string | null; conclusion: string | null };

/** I-273: each job's wait for a runner in ms, created to started; a skipped or unstarted job has none. */
export function jobQueues(jobs: Job[]): number[] {
	return jobs
		.filter((j) => j.started_at && j.conclusion !== 'skipped')
		.map((j) => Math.max(0, Date.parse(j.started_at!) - Date.parse(j.created_at)));
}

/** I-255: GitHub's rulesets on the repository, each read whole (the list leaves out the rules). */
async function readRulesets(repo: string, token: string): Promise<Ruleset[]> {
	const ids = await gh<{ id: number }[]>(`/repos/${repo}/rulesets`, token);
	return Promise.all(ids.map((r) => gh<Ruleset>(`/repos/${repo}/rulesets/${r.id}`, token)));
}

/** I-255: the statements GitHub holds for a digest, decoded from their DSSE envelopes. */
async function readAttestations(repo: string, token: string, digest: string) {
	const res = await egress('github', `${API}/repos/${repo}/attestations/sha256:${digest}`, {
		headers: {
			accept: 'application/vnd.github+json',
			authorization: `Bearer ${token}`,
			'x-github-api-version': '2022-11-28'
		}
	});
	// GitHub answers 404 when it holds none: no attestation, which verify names.
	if (res.status === 404) return [];
	if (!res.ok) throw await githubError('attestations', res);
	const body = (await res.json()) as {
		attestations: { bundle: { dsseEnvelope: { payload: string } } }[];
	};
	// A payload that is not a statement this reads attests nothing; verify names what is missing.
	return body.attestations.flatMap((a) => {
		const decoded = Buffer.from(a.bundle.dsseEnvelope.payload, 'base64').toString();
		const parsed = StatementSchema.safeParse(JSON.parse(decoded));
		return parsed.success ? [parsed.data] : [];
	});
}

/** The forge's healing methods, for the repository, with the App's installation token. */
export function pipelineMethods(
	repo: string,
	installationToken: () => Promise<string>
): Pick<Required<Forge>, 'heal' | 'rulesets' | 'attestations' | 'runTimes'> {
	return {
		heal: async (a) => healOne(repo, await installationToken(), a),
		rulesets: async () => readRulesets(repo, await installationToken()),
		attestations: async (digest) => readAttestations(repo, await installationToken(), digest),
		runTimes: async (since) => readRunTimes(repo, await installationToken(), since)
	};
}
