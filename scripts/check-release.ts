import { LIVE_API_URL } from '../api/urls';
// I-11: live deploys only a commit a signed release covers. A push to live is a merge of next;
// the release was signed for next's commit, which is the merge's second parent (or the commit
// itself after a fast-forward). Run in the deploy job before anything is published.
// I-400: it fails closed. No commit to check, an API that does not answer, or no signed release
// is exit 1 with the missing piece named; there is no bootstrap pass.

const LIVE_API = process.env.LIVE_API_URL ?? LIVE_API_URL;

const rev = (ref: string) => {
	const p = Bun.spawnSync(['git', 'rev-parse', '--verify', '--quiet', `${ref}^{commit}`], {
		stderr: 'ignore'
	});
	return p.exitCode === 0 ? p.stdout.toString().trim() : null;
};

const candidates = [rev('HEAD^2'), rev('HEAD')].filter((s): s is string => !!s);
if (!candidates.length) {
	console.error('::error::No commit to check: HEAD does not resolve here (I-11, I-400).');
	process.exit(1);
}

const unanswered: string[] = [];
for (const sha of candidates) {
	let r: { signed?: boolean; signed_by?: string; name?: string };
	try {
		const res = await fetch(`${LIVE_API}/release/${sha}`, { signal: AbortSignal.timeout(15_000) });
		r = (await res.json()) as typeof r;
	} catch (e) {
		unanswered.push(`${sha.slice(0, 7)} (${e instanceof Error ? e.message : String(e)})`);
		continue;
	}
	if (r?.signed === true) {
		console.log(`${sha.slice(0, 7)} is release ${r.name}, signed by ${r.signed_by}`);
		process.exit(0);
	}
}
if (unanswered.length)
	console.error(
		`::error::Live's API at ${LIVE_API} did not answer /release for ${unanswered.join(', ')}.`
	);
console.error(
	`::error::No signed release covers ${candidates.map((s) => s.slice(0, 7)).join(' or ')}: live deploys only a release signed in the Proposal column (I-11).`
);
process.exit(1);
