// The judge's voice on GitHub (I-53): it posts the required check 'maia judge' itself, through
// the GitHub App, so a PR cannot fake it by renaming a job in its own workflow. Behind one seam:
// on live the App's key signs a JWT for an installation token; tests install a recorder.
import { createPrivateKey } from 'node:crypto';
import { SignJWT } from 'jose';
import type { PrCheck, PrFacts } from './shared';
/** I-319: what pr_facts stores of a PR, for api code that must not reach into src (G-249). */
export type { PrFacts };
import { CHECK, checkState as classify, type CheckContext } from './checks';
import { config } from './config';
import { gh, ghWrite, mergePr } from './forge-http';
import { branchesAndRuns, pipelineMethods } from './forge-pipeline';
import { noOpenPr, openOrUpdatePr, type PrCall, type PrWrite } from './forge-pr';
import { revertPr, type RevertResult, type RevertWrite } from './forge-revert';
export { noOpenPr, type PrWrite };
import { snapshotWorkflow } from './urls';
import type { Statement } from './provenance';
import type { Action, Facts } from './reconcile';
import type { TreeEntry } from './gates';
import type { Ruleset } from './rulesets';
import { credential } from './services';

/** The required checks the judge posts; their names live in api/checks.ts (I-213). */
export const CHECK_NAME = CHECK.judge.name;
/** I-68: CI passed this tree on main; next and live require it instead of re-running CI. */
export const CI_CHECK_NAME = CHECK.carried.name;
/** I-213: a person signed the release this next commit is; live requires it to merge. */
export const RELEASE_CHECK_NAME = CHECK.release.name;

export type Check = {
	sha: string;
	name: string;
	conclusion: 'success' | 'failure';
	title: string;
	summary: string;
};
export type SnapshotTarget = { snapshot: string; candidate: string; manifest: string };
export type Forge = {
	check(c: Check): Promise<void>;
	/** I-61: what these PRs wait on, by number. */
	pulls(numbers: number[], withReview?: boolean): Promise<Record<number, PrFacts>>;
	/** I-66: a commit's tree and parents, so the judge can tell when a tree was already judged. */
	commit?(sha: string): Promise<{ tree: string; parents: string[] }>;
	/** I-239: a commit's whole git tree (paths, types, modes, object ids); throws when truncated. */
	tree?(sha: string): Promise<TreeEntry[]>;
	/** I-94: the commits a branch or commit holds, newest first, up to pages of 100. */
	history?(ref: string, pages: number): Promise<string[]>;
	dispatch?(inputs: SnapshotTarget): Promise<string>;
	/** I-161: a PR's title, which names its intent ("... (I-123)"). */
	title?(pr: number): Promise<string>;
	/** I-204: the branch a PR comes from, to tell the claim holder's PR from another session's. */
	branch?(pr: number): Promise<string>;
	/** I-228: the files a commit changes against a base (GitHub's three-dot compare). */
	compare?(base: string, head: string): Promise<{ path: string; status: string }[]>;
	/** I-228: one file's bytes at a commit. */
	raw?(path: string, sha: string): Promise<Uint8Array>;
	/**
	 * I-251: switches GitHub's squash auto-merge on for a PR; one GitHub refuses because it is
	 * already clean to merge is merged at the head live saw.
	 */
	autoMerge?(pr: AutoMerge): Promise<'enabled' | 'merged'>;
	/** I-299: opens (or updates, and marks ready) the PR of an intent's branch as the App. */
	openPr?(o: PrWrite): Promise<number>;
	/** I-321: reverts the commit a red run blamed on revert/pr-<n> and opens its PR as the App. */
	revert?(r: RevertWrite): Promise<RevertResult>;
	/** I-252: what the healing pass reads: branch heads, open PRs, recent workflow runs. */
	pipelineFacts?(): Promise<Pick<Facts, 'branches' | 'runs'> & { prs: OpenPr[] }>;
	/** I-319: every open PR with its snapshot, in one call: the fallback refresh of pr_facts. */
	openPulls?(): Promise<OpenPr[]>;
	/** I-252: carries out one healing action (an alarm is live's to raise, not GitHub's). */
	heal?(a: Exclude<Action, { do: 'alarm' }>): Promise<void>;
	/** I-274: when each workflow run created since then started and ended (read-only). */
	runTimes?(since: number): Promise<RunTime[]>;
	/** I-255: the repository's rulesets on GitHub, each read whole. */
	rulesets?(): Promise<Ruleset[]>;
	/** I-255: the attestation statements GitHub holds for a sha256 digest; none is []. */
	attestations?(digest: string): Promise<Statement[]>;
};

/** I-319: an open PR as the pass plans from it; facts is its snapshot, absent on a planted PR. */
export type OpenPr = Facts['prs'][number] & { facts?: PrFacts };

/** I-274: one workflow run's timing, in ms since the epoch; ended is null while it runs. I-273: queued
 * holds each of its jobs' runner wait in ms, read only for the newest completed runs (JOB_SAMPLE). */
export type RunTime = { id: number; started: number; ended: number | null; queued?: number[] };

/** I-251: a PR live switches auto-merge on for: its number, GraphQL node id and head. */
export type AutoMerge = { number: number; node: string; head: string };

const AUTO_MERGE = `mutation($id: ID!) { enablePullRequestAutoMerge(input: { pullRequestId: $id,
	mergeMethod: SQUASH }) { clientMutationId } }`;

let installed: Forge | null = null;

/** Tests (and only tests) swap the forge. */
export function setForge(f: Forge | null) {
	installed = f;
}

/** The forge, or null where no App key is set (everywhere but live). */
export function getForge(): Forge | null {
	if (installed) return installed;
	const appId = credential('githubAppId');
	const key = credential('githubKey');
	if (!appId || !key) return null;
	installed = appForge(appId, key, config.github.repository);
	return installed;
}

type Pull = {
	state?: string;
	isCrossRepository?: boolean;
	headRefName?: string;
	headRefOid?: string;
	reviews?: { nodes: { id: string; commit: { oid: string } | null }[] };
	mergeable: string;
	reviewDecision: string | null;
	isInMergeQueue: boolean;
	isDraft?: boolean;
	baseRefName?: string;
	labels?: { nodes: { name: string }[] };
	commits: {
		nodes: {
			commit: {
				committedDate?: string;
				statusCheckRollup: { contexts: { nodes: CheckContext[] } } | null;
			};
		}[];
	};
};

/** I-252: an open PR as the healing pass reads it, beside its snapshot. */
type OpenPull = Pull & {
	number: number;
	headRefOid: string;
	updatedAt: string;
	createdAt: string;
	baseRefName: string;
	headRefName: string;
	mergeStateStatus: string;
};

/**
 * I-319: the one PR snapshot. Every reader of a PR's checks (the webhook's refresh, the healing
 * pass, wait-pr through live) reads this fragment, classified by api/checks.ts checkState.
 * I-259: isDraft, labels, committedDate and a check's title are what live's stall sweep reads.
 */
const PULL = `mergeable reviewDecision isInMergeQueue isDraft baseRefName labels(first: 20) { nodes { name } }
	commits(last: 1) { nodes { commit { committedDate statusCheckRollup { contexts(first: 100) { nodes {
	... on CheckRun { name status conclusion title } ... on StatusContext { context state } } } } } } }`;

/** I-366: GitHub's statuses of a check run that waits for a runner. */
const WAITING = ['QUEUED', 'WAITING', 'PENDING', 'REQUESTED'];

/** I-319's one classifier (api/checks.ts), and I-366: a running check run that waits for a runner says so. */
export function checkState(c: CheckContext): PrCheck {
	const check = classify(c);
	return check.state === 'running' && 'status' in c && WAITING.includes(c.status)
		? { ...check, waiting: true }
		: check;
}

/** I-252, I-319: every open PR, with its snapshot, in one GraphQL call. */
const OPEN_PULLS = `query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) {
	pullRequests(states: OPEN, first: 100) { nodes { number headRefOid updatedAt createdAt headRefName
	mergeStateStatus ${PULL} } } } }`;

/** I-319: what a PR waits on, from the one snapshot and the one classifier. */
export function toFacts(p: Pull): PrFacts {
	const head = p.commits.nodes[0]?.commit;
	const contexts = head?.statusCheckRollup?.contexts.nodes ?? [];
	const review = p.reviews?.nodes[0];
	const approved =
		p.state === 'OPEN' &&
		p.isCrossRepository === false &&
		p.isDraft === false &&
		p.baseRefName === 'main' &&
		p.reviewDecision === 'APPROVED' &&
		p.headRefName &&
		p.headRefOid &&
		review?.commit?.oid === p.headRefOid
			? { branch: p.headRefName, head: p.headRefOid, review: review.id }
			: null;
	return {
		...(approved ? { approved } : {}),
		conflict: p.mergeable === 'CONFLICTING',
		review: p.reviewDecision === 'REVIEW_REQUIRED' || p.reviewDecision === 'CHANGES_REQUESTED',
		queued: p.isInMergeQueue,
		checks: contexts.map((c): PrCheck => {
			const check = checkState(c);
			const done = check.state !== 'running' && 'title' in c && c.title;
			return done ? { ...check, title: c.title! } : check;
		}),
		draft: !!p.isDraft,
		labels: (p.labels?.nodes ?? []).map((l) => l.name),
		...(head?.committedDate ? { pushed_at: head.committedDate } : {}),
		...(p.baseRefName ? { base: p.baseRefName } : {}),
		changes_requested: p.reviewDecision === 'CHANGES_REQUESTED'
	};
}

/** I-252, I-319: an open PR as the healing pass plans from it, its snapshot beside it. */
export function openPr(p: OpenPull): OpenPr {
	const facts = toFacts(p);
	return {
		number: p.number,
		sha: p.headRefOid,
		at: Date.parse(p.updatedAt),
		base: p.baseRefName,
		head: p.headRefName,
		state: p.mergeStateStatus,
		opened: Date.parse(p.createdAt),
		passed: facts.checks.filter((c) => c.state === 'passed').map((c) => c.name),
		facts
	};
}

async function readOpenPulls(repo: string, token: string) {
	const [owner, name] = repo.split('/');
	const res = await gh<{ data?: { repository: { pullRequests: { nodes: OpenPull[] } } } }>(
		'/graphql',
		token,
		{ method: 'POST', body: JSON.stringify({ query: OPEN_PULLS, variables: { owner, name } }) }
	);
	return (res.data?.repository.pullRequests.nodes ?? []).map(openPr);
}

/** A token is asked for again this long before GitHub's expiry, so none expires mid-call. */
const TOKEN_MARGIN_MS = 5 * 60_000;

/**
 * The App's installation token on the repository, kept until shortly before it expires (an hour):
 * asking GitHub for a new one on every call doubled every write live made (I-249).
 */
export function appToken(appId: string, pem: string, repo: string) {
	// App keys come as PKCS#1; node:crypto reads both PKCS#1 and PKCS#8.
	const key = createPrivateKey(pem.replace(/\\n/g, '\n'));
	const appJwt = () => {
		const now = Math.floor(Date.now() / 1000);
		return new SignJWT({})
			.setProtectedHeader({ alg: 'RS256' })
			.setIssuer(appId)
			.setIssuedAt(now - 60)
			.setExpirationTime(now + 540)
			.sign(key);
	};
	let kept: { token: string; expires: number } | null = null;
	return async () => {
		if (kept && kept.expires - TOKEN_MARGIN_MS > Date.now()) return kept.token;
		const jwt = await appJwt();
		const inst = await gh<{ id: number }>(`/repos/${repo}/installation`, jwt);
		const t = await gh<{ token: string; expires_at?: string }>(
			`/app/installations/${inst.id}/access_tokens`,
			jwt,
			{ method: 'POST' }
		);
		const expires = t.expires_at ? Date.parse(t.expires_at) : Date.now() + 60 * 60_000;
		kept = { token: t.token, expires };
		return t.token;
	};
}

function appForge(appId: string, pem: string, repo: string): Forge {
	const installationToken = appToken(appId, pem, repo);
	const pull = async (pr: number) =>
		gh<{ title: string; head: { ref: string } }>(
			`/repos/${repo}/pulls/${pr}`,
			await installationToken()
		);
	const call: PrCall = async (method, path, body) =>
		method === 'DELETE'
			? ghWrite(path, await installationToken(), method)
			: gh(path, await installationToken(), { method, body: JSON.stringify(body) });
	return {
		async pulls(numbers, withReview = false) {
			const [owner, name] = repo.split('/');
			const revision = withReview
				? 'state isCrossRepository headRefName headRefOid reviews(last:1,states:[APPROVED]) {nodes {id commit {oid}}}'
				: '';
			const fields = numbers
				.map((n) => `p${n}: pullRequest(number: ${n}) { ${PULL} ${revision} }`)
				.join(' ');
			const query = `query { repository(owner: "${owner}", name: "${name}") { ${fields} } }`;
			const res = await gh<{ data?: { repository: Record<string, Pull | null> } }>(
				'/graphql',
				await installationToken(),
				{ method: 'POST', body: JSON.stringify({ query }) }
			);
			const found: Record<number, PrFacts> = {};
			for (const n of numbers) {
				const p = res.data?.repository[`p${n}`];
				if (p) found[n] = toFacts(p);
			}
			return found;
		},
		async dispatch(inputs) {
			const result = await gh<{ workflow_run_id: number }>(
				`/repos/${repo}/actions/workflows/${snapshotWorkflow}/dispatches`,
				await installationToken(),
				{
					method: 'POST',
					body: JSON.stringify({ ref: 'main', inputs })
				},
				'2026-03-10'
			);
			if (!Number.isSafeInteger(result.workflow_run_id) || result.workflow_run_id <= 0)
				throw Error('Missing workflow receipt');
			return String(result.workflow_run_id);
		},
		async history(ref, pages) {
			const token = await installationToken();
			const shas: string[] = [];
			for (let page = 1; page <= pages; page++) {
				const found = await gh<{ sha: string }[]>(
					`/repos/${repo}/commits?sha=${ref}&per_page=100&page=${page}`,
					token
				);
				shas.push(...found.map((c) => c.sha));
				if (found.length < 100) break;
			}
			return shas;
		},
		title: async (pr) => (await pull(pr)).title,
		branch: async (pr) => (await pull(pr)).head.ref,
		async compare(base, head) {
			const c = await gh<{ files?: { filename: string; status: string }[] }>(
				`/repos/${repo}/compare/${encodeURIComponent(base)}...${encodeURIComponent(head)}?per_page=100`,
				await installationToken()
			);
			return (c.files ?? []).map((f) => ({ path: f.filename, status: f.status }));
		},
		async raw(path, sha) {
			const token = await installationToken();
			let file = await gh<{ content?: string; encoding?: string; sha?: string; type?: string }>(
				`/repos/${repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${sha}`,
				token
			);
			// I-281: over 1 MB the contents API answers encoding 'none'; the git blob holds the bytes.
			if (file.type === 'file' && file.encoding === 'none' && file.sha)
				file = await gh(`/repos/${repo}/git/blobs/${file.sha}`, token);
			if (file.encoding !== 'base64' || file.content === undefined)
				throw new Error(`github contents ${path}: not a file`);
			return new Uint8Array(Buffer.from(file.content, 'base64'));
		},
		async tree(sha) {
			const t = await gh<{ truncated: boolean; tree: TreeEntry[] }>(
				`/repos/${repo}/git/trees/${sha}?recursive=1`,
				await installationToken()
			);
			if (t.truncated) throw new Error(`github tree ${sha}: truncated`);
			return t.tree.map(({ path, type, mode, sha }) => ({ path, type, mode, sha }));
		},
		async commit(sha) {
			const c = await gh<{ tree: { sha: string }; parents: { sha: string }[] }>(
				`/repos/${repo}/git/commits/${sha}`,
				await installationToken()
			);
			return { tree: c.tree.sha, parents: c.parents.map((p) => p.sha) };
		},
		...pipelineMethods(repo, installationToken),
		openPulls: async () => readOpenPulls(repo, await installationToken()),
		async pipelineFacts() {
			const token = await installationToken();
			const [read, prs] = await Promise.all([
				branchesAndRuns(repo, token),
				readOpenPulls(repo, token)
			]);
			return { ...read, prs };
		},
		openPr: (write) => openOrUpdatePr(call, repo, write),
		revert: (write) => revertPr(call, repo, write),
		async autoMerge(pr) {
			const token = await installationToken();
			const res = await gh<{ errors?: { message: string }[] }>('/graphql', token, {
				method: 'POST',
				body: JSON.stringify({ query: AUTO_MERGE, variables: { id: pr.node } })
			});
			if (!res.errors?.length) return 'enabled';
			const why = res.errors.map((e) => e.message).join('; ');
			// Auto-merge cannot wait for checks that already passed (clean, or unstable with a check
			// still reporting, I-96): merge now, at the head seen.
			if (!/(clean|unstable) status/i.test(why))
				throw new Error(`github auto-merge #${pr.number}: ${why}`);
			await mergePr(repo, token, pr.number, { method: 'squash', sha: pr.head });
			return 'merged';
		},
		async check(c) {
			await gh(`/repos/${repo}/check-runs`, await installationToken(), {
				method: 'POST',
				body: JSON.stringify({
					name: c.name,
					head_sha: c.sha,
					status: 'completed',
					conclusion: c.conclusion,
					output: { title: c.title, summary: c.summary.slice(0, 60_000) }
				})
			});
		}
	};
}
