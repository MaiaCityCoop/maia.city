// I-458: the contract and the observer start beside the deployment and wait here until it is there,
// instead of starting after it. Waiting proves nothing: a wait that ends too early, hears of a
// failure or runs out of time throws, and its job is red.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { deliveryWorkflow, NEXT_API_URL, REPOSITORY } from '../api/urls';

const clock = { now: () => performance.now(), sleep: (ms: number) => Bun.sleep(ms) };
/** Asks until there is an answer. What the probe throws ends the wait at once. */
export async function until<T>(
	probe: () => Promise<T | undefined>,
	limitMs: number,
	everyMs: number,
	{ now, sleep } = clock
) {
	const end = now() + limitMs;
	while (now() < end) {
		const answer = await probe();
		if (answer !== undefined) return answer;
		await sleep(everyMs);
	}
	throw Error('Waited too long');
}

type Job = { name: string; status: string; conclusion: string | null; head_sha: string };

/**
 * The jobs of this run an observation rests on. The delivery run deploys, so its deploy job must
 * have succeeded. An observation repeated by hand is a run of its own that deployed nothing.
 */
export function neededJobs(workflow: string | undefined, live: boolean) {
	const run = (file: string) => `${REPOSITORY}/.github/workflows/${file}@refs/heads/main`;
	if (workflow === run(deliveryWorkflow))
		return live ? ['live'] : ['next', 'observe / contract / contract'];
	if (workflow === run('stage-snapshot.yml')) return live ? [] : ['contract / contract'];
	throw Error('Unknown delivery run');
}

/** True once every needed job succeeded. One that ended in any other way never will. */
export function succeeded(jobs: Job[], needed: string[], sha: string) {
	return needed.every((name) => {
		const found = jobs.filter((job) => job.name === name);
		if (found.length > 1 || found.some((job) => job.head_sha !== sha))
			throw Error('Unexpected job ' + name);
		const [job] = found;
		if (job?.status !== 'completed') return false;
		if (job.conclusion !== 'success') throw Error(`Job ${name} ended as ${job.conclusion}`);
		return true;
	});
}

/** The jobs of this run's only attempt. GitHub not answering is no answer, never a success. */
async function jobsOfRun(run: string): Promise<Job[]> {
	if (!/^[1-9][0-9]*$/.test(run)) throw Error('Missing run');
	const path = `repos/${REPOSITORY}/actions/runs/${run}/attempts/1/jobs?per_page=100`;
	try {
		const { stdout } = await promisify(execFile)('gh', ['api', path], { timeout: 15_000 });
		return (JSON.parse(stdout) as { jobs: Job[] }).jobs;
	} catch {
		console.warn('GitHub did not answer, asking again');
		return [];
	}
}

/** Next serves this commit. The contract tests its database, so the migrations must have run. */
export async function servesNext(candidate: string, read: typeof fetch = fetch) {
	if (!/^[a-f0-9]{40}$/.test(candidate)) throw Error('Missing candidate');
	try {
		const response = await read(NEXT_API_URL + '/health?ready=1', {
			redirect: 'error',
			cache: 'no-store',
			signal: AbortSignal.timeout(5_000)
		});
		const health = response.status === 200 ? await response.json() : null;
		return health?.ready === true && health.env === 'next' && health.commit === candidate
			? true
			: undefined;
	} catch {
		return undefined; // the old version is going, the new one not there yet
	}
}

if (import.meta.main) {
	const { SIGNATURE, CANDIDATE = '', GITHUB_RUN_ID = '', GITHUB_SHA = '' } = process.env;
	const minute = 60_000;
	if (process.argv[2] === 'next') await until(() => servesNext(CANDIDATE), 8 * minute, 2_000);
	else if (process.argv[2] === 'run') {
		const needed = neededJobs(process.env.GITHUB_WORKFLOW_REF, Boolean(SIGNATURE));
		await until(
			async () => succeeded(await jobsOfRun(GITHUB_RUN_ID), needed, GITHUB_SHA) || undefined,
			12 * minute,
			3_000
		);
	} else throw Error('Wait for next or for run');
}
