// What a change to the checks says to the person who signs it: plain words from the reviewed change.
// Plain TypeScript, so a test reads it.
import { plural } from './format';

type Change = { id: string; name: string; before: string | null; after: string | null };
type Words = {
	id: string;
	title: string;
	renamed: string | null;
	path: string | null;
	before: string | null;
	after: string | null;
};
export type Policy = {
	id: string;
	intent: string | null;
	predecessor: string | null;
	rollback: string | null;
	digest: string;
	base: string;
	runner: string;
	policy: string;
	previous: string | null;
	mode: 'install' | 'rotate' | 'rollback';
	checks: number;
	changes: Change[];
	/** The words for the hashes; the digest covers them too. */
	about: {
		intent: { name: string; title: string; description: string } | null;
		/** How many checks apply today; null before the first policy. */
		checks: number | null;
		/** The delivery tool of today. */
		tool: string | null;
		/** Each changed gate's title and file, and its rule before and after. */
		gates: Words[];
	};
};

export function headline({ mode, checks, about }: Policy) {
	if (mode === 'rollback') return `Goes back to the previous ${plural(checks, 'check')}.`;
	if (about.checks === null) return `${plural(checks, 'check')} will apply to every release.`;
	if (about.checks === checks) return `${plural(checks, 'check')} apply, as many as today.`;
	return `${plural(about.checks, 'check')} today, ${checks} after you sign.`;
}

/** The changes by what they mean, what stops being checked first; an empty group is left out. */
export function changeGroups({ changes, about }: Policy) {
	const words = new Map(about.gates.map((g) => [g.id, g]));
	const group = (heading: string, stops: boolean, of: (c: Change) => boolean) => {
		const items = changes.filter(of).map((c) => {
			const w = words.get(c.id);
			const notes: string[] = [];
			if (w?.renamed) notes.push(`Its title becomes: ${w.renamed}`);
			if (c.before && c.after)
				notes.push(
					w && w.before !== w.after
						? `Limit ${w.before} becomes ${w.after}`
						: 'Same limit, the check itself is rewritten'
				);
			return {
				name: c.name,
				title: w?.title ?? 'No title on Live',
				path: w?.path ?? '',
				notes
			};
		});
		return { heading: `${heading} (${items.length})`, stops, items };
	};
	return [
		group('No longer required', true, (c) => c.after === null),
		group('Changed', false, (c) => c.before !== null && c.after !== null),
		group('New', false, (c) => c.before === null && c.after !== null)
	].filter((g) => g.items.length);
}

/** What signing does besides the list. It never releases anything. */
export const effect = ({ about, runner }: Policy) =>
	about.tool && about.tool !== runner
		? 'This changes what is checked and installs a new version of the delivery tool. It releases nothing.'
		: 'This changes what is checked. It releases nothing.';

/** Live's refusal in words; null when no answer came, so nobody knows yet whether it was signed. */
export function refusal(code: string, status: number) {
	if (!code || status >= 500 || status === 408) return null;
	switch (code.split(':')[0]) {
		case 'delivery_busy':
			return 'A release is on its way. Sign this once it is live.';
		case 'no_passkeys':
		case 'not_your_passkey':
			return 'Sign in with the account that registered your passkey.';
		case 'bad_signature':
			return 'Live did not accept this passkey. Nothing was signed.';
		case 'stale_review':
		case 'stale_policy':
		case 'stale_policy_base':
		case 'policy_changed':
		case 'gate_changed':
		case 'no_challenge':
			return 'This change is no longer the one you read. Nothing was signed. Close it and review it again.';
		default:
			return 'Live refused this change. Nothing was signed.';
	}
}

/** The start of the digest, short enough to compare by eye with the trusted job's log. */
export const checkCode = (digest: string) => `code ${digest.slice(0, 4)} ${digest.slice(4, 8)}`;
