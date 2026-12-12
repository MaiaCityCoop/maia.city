import type { gh, mergePr } from './forge-http';

export type Promotion = { do: 'promote'; to: 'next' | 'live'; sha: string };
type Commit = { sha: string; commit: { tree: { sha: string } } };
type Pull = {
	number: number;
	head: { sha: string; ref: string; repo: { full_name: string } };
	base: { ref: string; sha: string };
	draft: boolean;
};
type Compare = { status: string; merge_base_commit: Commit };
type Run = {
	head_sha: string;
	head_branch: string;
	event: string;
	status: string;
	conclusion: string;
};

// Reconcile GitHub before every write. A timeout after creation or merge is an
// unknown outcome. The next outbox attempt resumes from the observed ref or PR.
export async function promote(
	repo: string,
	token: string,
	{ to, sha }: Promotion,
	read: typeof gh,
	merge: typeof mergePr
) {
	if (!/^[0-9a-f]{40}$/.test(sha) || !['next', 'live'].includes(to))
		throw Error('invalid promotion');
	const root = '/repos/' + repo;
	const get = <T>(path: string) => read<T>(root + path, token);
	const target = await get<Commit>('/commits/' + to);
	const diff = await get<Compare>('/compare/' + target.sha + '...' + sha);
	if (diff.status === 'behind' || diff.status === 'identical') return;
	if (
		!['ahead', 'diverged'].includes(diff.status) ||
		diff.merge_base_commit.commit.tree.sha !== target.commit.tree.sha
	)
		throw Error('destination has independent changes');
	if (to === 'next') {
		if ((await get<Commit>('/commits/main')).sha !== sha) return;
		for (const workflow of ['gates', 'ci']) {
			const [run] = (
				await get<{ workflow_runs: Run[] }>(
					'/actions/workflows/' +
						workflow +
						'.yml/runs?event=push&branch=main&head_sha=' +
						sha +
						'&per_page=1'
				)
			).workflow_runs;
			if (
				!run ||
				run.head_sha !== sha ||
				run.head_branch !== 'main' ||
				run.event !== 'push' ||
				run.status !== 'completed' ||
				run.conclusion !== 'success'
			)
				throw Error('missing green main ' + workflow);
		}
	} else {
		const next = await get<Compare>('/compare/' + sha + '...next');
		if (!['ahead', 'identical'].includes(next.status)) throw Error('signed commit outside next');
	}
	const branch = 'promote/' + to + '-' + sha;
	const ref = 'heads/' + branch;
	const refs = await get<{ ref: string; object: { sha: string } }[]>('/git/matching-refs/' + ref);
	const found = refs.find((r) => r.ref === 'refs/' + ref);
	if (found && found.object.sha !== sha) throw Error('promotion ref moved');
	const create = <T>(path: string, body: unknown) =>
		read<T>(root + path, token, { method: 'POST', body: JSON.stringify(body) });
	if (!found) await create('/git/refs', { ref: 'refs/' + ref, sha });
	const [open] = await get<Pull[]>(
		'/pulls?state=open&base=' +
			to +
			'&head=' +
			repo.split('/')[0] +
			':' +
			encodeURIComponent(branch)
	);
	const pr =
		open ??
		(await create<Pull>('/pulls', {
			base: to,
			head: branch,
			title: 'Promote ' + sha.slice(0, 12) + ' to ' + to,
			body: 'Verified commit ' + sha
		}));
	if (
		pr.draft ||
		pr.head.repo.full_name !== repo ||
		pr.head.sha !== sha ||
		pr.head.ref !== branch ||
		pr.base.ref !== to ||
		pr.base.sha !== target.sha
	)
		throw Error('promotion PR changed');
	// Required checks remain enforced by the destination ruleset. A blocked
	// merge retries through the outbox, never via unpinned auto-merge.
	if ((await get<Commit>('/commits/' + to)).sha !== target.sha) throw Error('destination moved');
	if (to === 'next' && (await get<Commit>('/commits/main')).sha !== sha) return;
	await merge(repo, token, pr.number, { method: 'merge', sha });
}
