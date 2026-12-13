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
	target?: { repo: string; branch: string; base: 'main'; prior?: z.infer<typeof targetPr> }
) => Promise<unknown>;

export function githubPrCall(send: PrCall): PrCall {
	return async (method, path, body, target) => {
		if (!target) return send(method, path, body);
		const ref = (name: string) =>
			z.object({ ref: z.literal(name), repo: z.object({ full_name: z.literal(target.repo) }) });
		const pull = z.object({
			...targetPr.shape,
			state: z.literal('open'),
			head: ref(target.branch),
			base: ref(target.base)
		});
		if (method === 'GET') {
			const raw = await send(method, path + '&base=' + target.base);
			return z
				.array(pull)
				.max(1)
				.parse(raw)
				.map(({ number, draft, node_id }) => ({ number, draft, node_id }));
		}
		// A write with an incomplete response may have reached GitHub. Keep it
		// unconfirmed. Never report a pre-send refusal or consume an assignment.
		const raw = await send(method, path, body);
		const prior = target.prior;
		if (path === '/graphql' && prior) {
			const ready = z.object({
				id: z.literal(prior.node_id),
				number: z.literal(prior.number),
				isDraft: z.literal(false),
				state: z.literal('OPEN'),
				isCrossRepository: z.literal(false),
				headRefName: z.literal(target.branch),
				baseRefName: z.literal(target.base)
			});
			return z
				.object({
					errors: z.array(z.unknown()).max(0).optional(),
					data: z.object({ markPullRequestReadyForReview: z.object({ pullRequest: ready }) })
				})
				.parse(raw);
		}
		const result = pull.parse(raw);
		if (
			prior
				? result.number !== prior.number ||
					result.node_id !== prior.node_id ||
					result.draft !== prior.draft
				: result.draft !== z.object({ draft: z.boolean() }).parse(body).draft
		)
			throw Error('Unexpected GitHub PR response');
		return result;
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
	pullRequest { id number isDraft state isCrossRepository headRefName baseRefName } } }`;

/** Opens or updates the PR of the branch into main; returns its number. */
export async function openOrUpdatePr(call: PrCall, repo: string, o: PrWrite): Promise<number> {
	if (o.files?.length) await commitFiles(call, repo, o);
	else if (o.branch === RULE_SCORES_BRANCH) throw new PrTargetMismatch('Reserved PR branch');
	const owner = repo.split('/')[0];
	const target = { repo, branch: o.branch, base: 'main' as const };
	const [pr] = z
		.array(targetPr)
		.max(1)
		.parse(
			await call(
				'GET',
				`/repos/${repo}/pulls?head=${owner}:${encodeURIComponent(o.branch)}&state=open`,
				undefined,
				target
			)
		);
	// A branch name does not authorize editing an existing PR. Check the Live
	// receipt before any metadata write, draft promotion or replacement creation.
	if (!o.files?.length && (pr?.number ?? null) !== o.expectPr)
		throw new PrTargetMismatch('PR does not match Live receipt');
	if (!pr) {
		const body = { head: o.branch, base: 'main', title: o.title, body: o.body, draft: o.draft };
		const made = await call('POST', `/repos/${repo}/pulls`, body, target);
		return z.object({ number: targetPr.shape.number }).parse(made).number;
	}
	const receipt = { ...target, prior: pr };
	const patch = { title: o.title, body: o.body };
	await call('PATCH', `/repos/${repo}/pulls/${pr.number}`, patch, receipt);
	if (pr.draft && !o.draft) {
		const body = { query: READY, variables: { id: pr.node_id } };
		try {
			await call('POST', '/graphql', body, receipt);
		} catch (cause) {
			// A refused second write must not send the successful PATCH again.
			throw new Error('PR metadata saved, readiness unconfirmed', { cause });
		}
	}
	return pr.number;
}
