// I-458: the contract and the observer start beside the deployment and wait here until it is there,
// instead of starting after it. Waiting proves nothing: a wait that ends too early, hears of a
// failure or runs out of time throws, and its job is red.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { deliveryWorkflow, NEXT_API_URL, REPOSITORY } from '../api/urls';

/** A deploy job may take 20 minutes. Waiting longer than that observes a slow one too. */
export const WAIT_MINUTES = 22;
const real = { now: () => performance.now(), sleep: (ms: number) => Bun.sleep(ms) };
/** Asks until there is an answer. What the probe throws ends the wait at once. */
export async function until<T>(
	probe: () => Promise<T | undefined>,
	limitMs: number,
	everyMs: number,
	{ now, sleep } = real
) {
	const end = now() + limitMs;
	while (now() < end) {
		const answer = await probe();
		if (answer !== undefined) return answer;
		await sleep(everyMs);
	}
	throw Error('Waited too long');
}

// Poll at a fixed cadence while the previous version is draining. Only a
// successful probe may finish the wait. Abort leftover requests on exit.
export async function untilReady<T>(
	probe: (signal: AbortSignal) => Promise<T>,
	host: { wait: (signal: AbortSignal) => Promise<void> },
	signal: AbortSignal
) {
	const stop = new AbortController();
	const active = AbortSignal.any([signal, stop.signal]);
	const { promise, resolve } = Promise.withResolvers<T>();
	try {
		for (let i = 0; i < 90; i++) {
			active.throwIfAborted();
			void probe(active).then(resolve, () => {});
			const result = await Promise.race([promise.then((value) => ({ value })), host.wait(active)]);
			if (result) {
				active.throwIfAborted();
				return result.value;
			}
		}
		throw Error('Deployment did not become ready');
	} finally {
		stop.abort();
	}
}

/**
 * While Neon switches, the old version still answers now and then, so one right answer may be luck.
 * This takes five in a row, a second apart, then the check, then one more: about five seconds. Any
 * wrong or missing answer starts the row again. A failed check ends it red.
 */
export function steadily<T>(
	look: () => Promise<T | undefined>,
	check: () => Promise<void>,
	clock = real
) {
	let row = 0;
	return until(
		async () => {
			row = (await look()) === undefined ? 0 : row + 1;
			if (row < 5) return undefined;
			await check();
			const last = await look();
			if (last === undefined) row = 0;
			return last;
		},
		120_000,
		1_000,
		clock
	);
}

type Job = {
	name: string;
	status: string;
	conclusion: string | null;
	head_sha: string;
	run_attempt: number;
};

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
		if (found.length > 1 || found.some((job) => job.head_sha !== sha || job.run_attempt !== 1))
			throw Error('Unexpected job ' + name);
		const [job] = found;
		if (job?.status !== 'completed') return false;
		if (job.conclusion !== 'success') throw Error(`Job ${name} ended as ${job.conclusion}`);
		return true;
	});
}

/** The jobs of this run's only attempt. GitHub not answering is no answer, never a success. */
async function jobsOfRun(run: string, env: NodeJS.ProcessEnv, timeout: number): Promise<Job[]> {
	if (!/^[1-9][0-9]*$/.test(run)) throw Error('Missing run');
	const path = `repos/${REPOSITORY}/actions/runs/${run}/attempts/1/jobs?per_page=100`;
	try {
		const { stdout } = await promisify(execFile)('gh', ['api', path], { env, timeout });
		const { jobs } = JSON.parse(stdout) as { jobs?: Job[] };
		if (!Array.isArray(jobs)) throw Error('No jobs');
		return jobs;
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

/** The whole of one waiting step. It returns only when what it waits for is there. */
export async function waitFor(
	what: string | undefined,
	env: NodeJS.ProcessEnv,
	{ read = fetch, clock = real, askMs = 15_000 } = {}
) {
	const { SIGNATURE, CANDIDATE = '', GITHUB_RUN_ID = '', GITHUB_SHA = '' } = env;
	const limit = WAIT_MINUTES * 60_000;
	if (what === 'next') return until(() => servesNext(CANDIDATE, read), limit, 2_000, clock);
	if (what !== 'run') throw Error('Wait for next or for run');
	const needed = neededJobs(env.GITHUB_WORKFLOW_REF, Boolean(SIGNATURE));
	const ended = async () =>
		succeeded(await jobsOfRun(GITHUB_RUN_ID, env, askMs), needed, GITHUB_SHA) || undefined;
	return until(ended, limit, 3_000, clock);
}

if (import.meta.main) await waitFor(process.argv[2], process.env);
