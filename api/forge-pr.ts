import * as z from 'zod';

// The App transport constrains lookup to a single same-repository head and base.
// Refuse partial GitHub responses before any PR metadata or readiness mutation.
const targetPr = z.strictObject({
	number: z.int().positive(),
	draft: z.boolean(),
	node_id: z.string().min(1)
});
/** One call to GitHub's API as the App: a REST path, or '/graphql' with a query body. */
export type PrCall = (
	method: 'GET' | 'POST' | 'PATCH',
	path: string,
	body?: unknown,
	target?: { repo: string; branch: string; base: 'main' }
) => Promise<unknown>;

export function githubPrCall(send: PrCall): PrCall {
	return async (method, path, body, target) => {
		if (!target) return send(method, path, body);
		const ref = (name: string) =>
			z.object({ ref: z.literal(name), repo: z.object({ full_name: z.literal(target.repo) }) });
		const raw = await send(method, path + '&base=' + target.base);
		return z
			.array(
				z.object({
					...targetPr.shape,
					state: z.literal('open'),
					head: ref(target.branch),
					base: ref(target.base)
				})
			)
			.max(1)
			.parse(raw)
			.map(({ number, draft, node_id }) => ({ number, draft, node_id }));
	};
}

/** What the outbox asks for: the branch's PR into main, with this title and body. */
export type PrWrite = {
	/** Live's current PR link, or null for create-only. Only the recording job omits it. */
	expectPr?: number | null;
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

export class PrTargetMismatch extends Error {}

const READY = `mutation($id: ID!) { markPullRequestReadyForReview(input: { pullRequestId: $id }) {
	clientMutationId } }`;

/** Opens or updates the PR of the branch into main; returns its number. */
export async function openOrUpdatePr(call: PrCall, repo: string, o: PrWrite): Promise<number> {
	if (o.files?.length) await commitFiles(call, repo, o);
	else if (o.branch === RULE_SCORES_BRANCH) throw new PrTargetMismatch('Reserved PR branch');
	const owner = repo.split('/')[0];
	const [pr] = z
		.array(targetPr)
		.max(1)
		.parse(
			await call(
				'GET',
				`/repos/${repo}/pulls?head=${owner}:${encodeURIComponent(o.branch)}&state=open`,
				undefined,
				{ repo, branch: o.branch, base: 'main' }
			)
		);
	// A branch name does not authorize editing an existing PR. Check the Live
	// receipt before any metadata write, draft promotion or replacement creation.
	if (!o.files?.length && (pr?.number ?? null) !== o.expectPr)
		throw new PrTargetMismatch('PR does not match Live receipt');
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
