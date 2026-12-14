// What a change to the checks says to the person who signs it: plain words from the reviewed change.
// Plain TypeScript, so a test reads it.
import { plural } from './format';

type Change = { id: string; name: string; before: string | null; after: string | null };
type Words = { id: string; title: string; before: string | null; after: string | null };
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
	/** The names behind the hashes, read by Live beside the signed review. */
	about: {
		intent: { name: string; title: string; description: string } | null;
		/** How many checks apply today; null before the first policy. */
		checks: number | null;
		/** Each changed gate's title, and its rule before and after. */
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
			const moved = c.before && c.after && w && w.before !== w.after;
			return {
				name: c.name,
				title: w?.title ?? 'No title on Live',
				rule: moved ? `Limit ${w.before} becomes ${w.after}` : ''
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

/** The start of the digest, short enough to compare by eye with the trusted job's log. */
export const checkCode = (digest: string) => `code ${digest.slice(0, 4)} ${digest.slice(4, 8)}`;
