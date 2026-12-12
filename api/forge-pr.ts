// I-299: live opens an intent's PR itself, as the App, so no workflow runner is taken to mint a
// token and call one endpoint (the open-pr workflow did, 40 runs in four hours). An open PR of the
// branch is updated instead of opened twice, and a draft is marked ready unless a draft is asked for
// (a cloud worker's draft is done when its worker says so, I-215). Only the outbox calls it.
// I-223: a write with files has the App commit them first, on main's head, to the branch (made or
// moved there): the rule evals propose their recording so, with no checkout and no workflow.

/** One call to GitHub's API as the App: a REST path, or '/graphql' with a query body. */
export type PrCall = (
	method: 'GET' | 'POST' | 'PATCH',
	path: string,
	body?: unknown
) => Promise<unknown>;

/** What the outbox asks for: the branch's PR into main, with this title and body. */
export type PrWrite = {
	branch: string;
	title: string;
	body: string;
	draft: boolean;
	/** I-223: files to commit on main's head to the branch first (the branch is set to that commit). */
	files?: { path: string; content: string }[];
};

export const RULE_SCORES_BRANCH = 'avenMAIA/rule-scores';

/** Commits the files on main's head and points the branch at that commit, made or moved there. */
async function commitFiles(call: PrCall, repo: string, o: PrWrite) {
	if (o.branch !== RULE_SCORES_BRANCH) throw Error('invalid recording branch');
	const main = (await call('GET', `/repos/${repo}/git/ref/heads/main`)) as {
		object: { sha: string };
	};
	const parent = main.object.sha;
	const base = (await call('GET', `/repos/${repo}/git/commits/${parent}`)) as {
		tree: { sha: string };
	};
	const tree = (await call('POST', `/repos/${repo}/git/trees`, {
		base_tree: base.tree.sha,
		tree: (o.files ?? []).map((f) => ({
			path: f.path,
			mode: '100644',
			type: 'blob',
			content: f.content
		}))
	})) as { sha: string };
	const commit = (await call('POST', `/repos/${repo}/git/commits`, {
		message: o.title,
		tree: tree.sha,
		parents: [parent]
	})) as { sha: string };
	const ref = `heads/${o.branch}`;
	const there = (await call('GET', `/repos/${repo}/git/matching-refs/${ref}`)) as { ref: string }[];
	if (there.some((r) => r.ref === `refs/${ref}`))
		await call('PATCH', `/repos/${repo}/git/refs/${ref}`, { sha: commit.sha, force: true });
	else await call('POST', `/repos/${repo}/git/refs`, { ref: `refs/${ref}`, sha: commit.sha });
}

const READY = `mutation($id: ID!) { markPullRequestReadyForReview(input: { pullRequestId: $id }) {
	clientMutationId } }`;

/** Opens or updates the PR of the branch into main; returns its number. */
export async function openOrUpdatePr(call: PrCall, repo: string, o: PrWrite): Promise<number> {
	if (o.files?.length) await commitFiles(call, repo, o);
	const owner = repo.split('/')[0];
	const open = (await call(
		'GET',
		`/repos/${repo}/pulls?head=${owner}:${encodeURIComponent(o.branch)}&state=open`
	)) as { number: number; draft: boolean; node_id: string }[];
	const pr = open[0];
	if (!pr) {
		const made = (await call('POST', `/repos/${repo}/pulls`, {
			head: o.branch,
			base: 'main',
			title: o.title,
			body: o.body,
			draft: o.draft
		})) as { number: number };
		return made.number;
	}
	await call('PATCH', `/repos/${repo}/pulls/${pr.number}`, { title: o.title, body: o.body });
	if (pr.draft && !o.draft) {
		const res = (await call('POST', '/graphql', {
			query: READY,
			variables: { id: pr.node_id }
		})) as { errors?: { message: string }[] };
		if (res.errors?.length)
			throw new Error(`github ready #${pr.number}: ${res.errors.map((e) => e.message).join('; ')}`);
	}
	return pr.number;
}

/** What the outbox does with a PR write where the forge cannot open PRs. */
export function noOpenPr(): never {
	throw new Error('no_open_pr');
}
