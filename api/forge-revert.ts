// I-22, I-321: a red main heals itself, through live. Once the gate runner's bisect blames a PR's
// commit (state.red on main, state.red_train on next), live reverts that commit on its own branch
// from main's head and opens the PR as the App, through the outbox; GitHub's auto-merge is switched
// on by the PR's opened event like any PR into main (I-251). No workflow mints a token for it.
// GitHub has no revert endpoint, so the revert is made with its git data API: an undo commit (the
// guilty commit's parent's tree, on top of the guilty commit) merged into a branch at main's head.
// Their merge base is the guilty commit, so the merge is exactly `git revert`; a conflict is 409.
import { openOrUpdatePr, type PrCall } from './forge-pr';

/** What a red run hands live: the guilty commit, its PR, the intent and the gates that failed. */
export type RevertWrite = { sha: string; pr: number; intent: string | null; gates: string[] };

export type RevertResult =
	| { pr: number }
	| { skipped: 'revert_of_revert' | 'branch_exists' | 'already_reverted' | 'conflict' };

/**
 * I-202: one revert branch per red commit, named by its PR. The main run and the next run blame
 * the same commit; both find the same branch, so only one revert opens.
 */
export const revertBranch = (pr: number) => `revert/pr-${pr}`;

/** The line every revert commit carries, which tells a commit already reverted. */
const reverts = (sha: string) => `This reverts commit ${sha}.`;

/** The status GitHub answered a call with, read from forge-http's error (`github <path>: 409`). */
const status = (e: unknown) => Number(/: (\d{3})(?: |$)/.exec((e as Error).message)?.[1] ?? 0);

type Commit = { sha: string; message: string; tree: { sha: string }; parents: { sha: string }[] };

/** Reverts the guilty commit on its branch from main's head and opens its PR into main. */
export async function revertPr(call: PrCall, repo: string, r: RevertWrite): Promise<RevertResult> {
	const at = `/repos/${repo}`;
	const guilty = (await call('GET', `${at}/git/commits/${r.sha}`)) as Commit;
	const subject = guilty.message.split('\n')[0]!;
	// Two reverts in a row mean a person must look.
	if (/^Revert "/.test(subject)) return { skipped: 'revert_of_revert' };
	const branch = revertBranch(r.pr);
	const ref = `heads/${branch}`;
	const there = (await call('GET', `${at}/git/matching-refs/${ref}`)) as { ref: string }[];
	if (there.some((t) => t.ref === `refs/${ref}`)) return { skipped: 'branch_exists' };

	const main = ((await call('GET', `${at}/git/ref/heads/main`)) as { object: { sha: string } })
		.object.sha;
	const recent = (await call('GET', `${at}/commits?sha=${main}&per_page=100`)) as {
		commit: { message: string };
	}[];
	if (recent.some((c) => c.commit.message.includes(reverts(r.sha))))
		return { skipped: 'already_reverted' };

	const parent = (await call('GET', `${at}/git/commits/${guilty.parents[0]!.sha}`)) as Commit;
	const undo = (await call('POST', `${at}/git/commits`, {
		message: `Undo ${r.sha}`,
		tree: parent.tree.sha,
		parents: [r.sha]
	})) as { sha: string };
	try {
		await call('POST', `${at}/git/refs`, { ref: `refs/${ref}`, sha: main });
	} catch (e) {
		// Another run made the branch between our check and now: that one is the revert.
		if (status(e) === 422) return { skipped: 'branch_exists' };
		throw e;
	}
	let merged: { commit: { tree: { sha: string } } };
	try {
		merged = (await call('POST', `${at}/merges`, {
			base: branch,
			head: undo.sha
		})) as typeof merged;
	} catch (e) {
		// The branch goes either way: a later red run makes it afresh.
		await call('DELETE', `${at}/git/refs/${ref}`);
		if (status(e) === 409) return { skipped: 'conflict' };
		throw e;
	}
	const title = `Revert "${subject}"`;
	const commit = (await call('POST', `${at}/git/commits`, {
		message: `${title}\n\n${reverts(r.sha)}`,
		tree: merged.commit.tree.sha,
		parents: [main]
	})) as { sha: string };
	await call('PATCH', `${at}/git/refs/${ref}`, { sha: commit.sha, force: true });
	const pr = await openOrUpdatePr(call, repo, {
		branch,
		title,
		body: [
			`Main turned red after ${r.sha}${r.intent ? ` (${r.intent})` : ''}: ${r.gates.join(', ')} failed.`,
			`The gate runner bisected and blamed this commit, so live reverts it here. This PR merges itself once its checks pass (I-22).`,
			reverts(r.sha),
			r.intent ? `${r.intent} is back in working; fix it there and ship it again.` : ''
		]
			.filter(Boolean)
			.join('\n\n'),
		draft: false
	});
	return { pr };
}
