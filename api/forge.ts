import { createPrivateKey } from 'node:crypto';
import { SignJWT } from 'jose';
import type { PrCheck, PrFacts } from './shared';
/** I-319: what pr_facts stores of a PR, for api code that must not reach into src (G-249). */
export type { PrFacts };
import { CHECK, checkState as classify, type CheckContext } from './checks';
import { config } from './config';
import { gh } from './forge-http';
import { reporting } from './forge-pipeline';
import { noOpenPr, openOrUpdatePr, type PrCall, type PrWrite } from './forge-pr';
export { noOpenPr, type PrWrite };
import { snapshotWorkflow } from './urls';
import type { Statement } from './provenance';
import type { TreeEntry } from './gates';
import type { Ruleset } from './rulesets';
import { credential } from './services';

/** The required checks the judge posts; their names live in api/checks.ts (I-213). */
export const CHECK_NAME = CHECK.judge.name;
export const CI_CHECK_NAME = CHECK.carried.name;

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
	/** I-228: the files a commit changes against a base (GitHub's three-dot compare). */
	compare?(base: string, head: string): Promise<{ path: string; status: string }[]>;
	/** I-228: one file's bytes at a commit. */
	raw?(path: string, sha: string): Promise<Uint8Array>;
	/** I-299: opens (or updates, and marks ready) the PR of an intent's branch as the App. */
	openPr?(o: PrWrite): Promise<number>;
	/** I-319: all open PR snapshots for refreshing pr_facts. */
	openPulls?(): Promise<OpenPr[]>;
	/** I-274: when each workflow run created since then started and ended (read-only). */
	runTimes?(since: number): Promise<RunTime[]>;
	/** I-255: the repository's rulesets on GitHub, each read whole. */
	rulesets?(): Promise<Ruleset[]>;
	/** I-255: the attestation statements GitHub holds for a sha256 digest; none is []. */
	attestations?(digest: string): Promise<Statement[]>;
};

type OpenPr = { number: number; sha: string; facts: PrFacts };

/** I-274: one workflow run's timing, in ms since the epoch; ended is null while it runs. I-273: queued
 * holds each of its jobs' runner wait in ms, read only for the newest completed runs (JOB_SAMPLE). */
export type RunTime = { id: number; started: number; ended: number | null; queued?: number[] };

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

type OpenPull = Pull & { number: number; headRefOid: string };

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

const OPEN_PULLS = `query($owner: String!, $name: String!, $after: String) {
 repository(owner: $owner, name: $name) {
  pullRequests(states: OPEN, first: 100, after: $after) {
   pageInfo { hasNextPage endCursor }
   nodes { number headRefOid ${PULL} }
  }
 }
}`;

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

export function openPr(p: OpenPull): OpenPr {
	return { number: p.number, sha: p.headRefOid, facts: toFacts(p) };
}

// Refresh deletes absent PRs. Never hand it a truncated or partial GraphQL result.
export async function readOpenPulls(repo: string, token: string) {
	const [owner, name] = repo.split('/');
	type Page = { nodes: OpenPull[]; pageInfo: { hasNextPage: boolean; endCursor: string | null } };
	const prs = new Map<number, OpenPr>();
	const seen = new Set<string>();
	let after: string | null = null;
	for (;;) {
		const res: { data?: { repository: { pullRequests: Page } }; errors?: unknown[] } = await gh(
			'/graphql',
			token,
			{
				method: 'POST',
				body: JSON.stringify({ query: OPEN_PULLS, variables: { owner, name, after } })
			}
		);
		const page: Page | undefined = res.data?.repository?.pullRequests;
		if (!page || res.errors?.length) throw Error('Incomplete GitHub PR response');
		for (const node of page.nodes) prs.set(node.number, openPr(node));
		const { hasNextPage, endCursor } = page.pageInfo;
		if (hasNextPage === false) return [...prs.values()];
		if (hasNextPage !== true || !endCursor || seen.has(endCursor))
			throw Error('Invalid GitHub PR cursor');
		seen.add(endCursor);
		after = endCursor;
	}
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
	const call: PrCall = async (method, path, body) =>
		gh(path, await installationToken(), { method, body: JSON.stringify(body) });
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
		...reporting(repo, installationToken),
		openPulls: async () => readOpenPulls(repo, await installationToken()),
		openPr: (write) => openOrUpdatePr(call, repo, write),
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
