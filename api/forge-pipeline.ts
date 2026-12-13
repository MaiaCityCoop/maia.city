import type { Forge, RunTime } from './forge';
import { gh, request } from './forge-http';
import { StatementSchema } from './provenance';
import type { Ruleset } from './rulesets';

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
				const { jobs, total_count } = await gh<{ jobs: Job[]; total_count: number }>(
					`/repos/${repo}/actions/runs/${r.id}/jobs?per_page=100`,
					token
				);
				r.queued = jobQueues(jobs);
				r.jobMs = jobTime(jobs, total_count);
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

type Job = {
	id?: number;
	run_attempt?: number;
	completed_at?: string | null;
	created_at: string;
	started_at: string | null;
	conclusion: string | null;
};

// GitHub returns only the newest attempt. A later rerun, a partial page or
// incomplete timing cannot account for the original verifier's cost.
export function jobTime(jobs: Job[], count: number) {
	if (!count || count !== jobs.length || new Set(jobs.map((j) => j.id)).size !== count) return;
	let ms = 0,
		measured = false;
	for (const j of jobs) {
		if (!Number.isSafeInteger(j.id) || j.run_attempt !== 1) return;
		if (j.conclusion === 'skipped') continue;
		if (!j.started_at || !j.completed_at || !j.conclusion) return;
		const elapsed = Date.parse(j.completed_at) - Date.parse(j.started_at);
		if (!Number.isFinite(elapsed) || elapsed < 0) return;
		ms += elapsed;
		measured = true;
	}
	return measured ? ms : undefined;
}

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
	const res = await request(
		`/repos/${repo}/attestations/sha256:${digest}`,
		token,
		{},
		{ allowMissing: true }
	);
	// GitHub answers 404 when it holds none: no attestation, which verify names.
	if (res.status === 404) return [];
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

export function reporting(
	repo: string,
	installationToken: () => Promise<string>
): Pick<Forge, 'rulesets' | 'attestations' | 'runTimes'> {
	return {
		rulesets: async () => readRulesets(repo, await installationToken()),
		attestations: async (digest) => readAttestations(repo, await installationToken(), digest),
		runTimes: async (since) => readRunTimes(repo, await installationToken(), since)
	};
}
