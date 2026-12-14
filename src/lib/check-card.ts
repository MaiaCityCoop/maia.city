// I-467: what a release does to the checks, in words, from the signed review itself. Plain
// TypeScript, so a test reads it; SignChecks.svelte only draws it.
type Side = {
	title: string;
	path: string;
	runner: string;
	filter?: string;
	rule: string;
	tolerance: number;
	baseline: number | null;
	source: string;
};
export type CheckChange = {
	id: string;
	name: string;
	skill: string | null;
	before: Side | null;
	after: Side | null;
	loosens: boolean;
	intents: string[];
	old?: { value: number | null; limit: number | null; pass: boolean };
};

/** A Security check is read in full before signing, and never folded away. */
export const guarded = (c: CheckChange) => c.skill === 'Security';

export const heading = (c: CheckChange) =>
	`${c.name} ${!c.after ? 'is no longer checked' : c.before ? 'changes' : 'is new'}`;
export const titleOf = (c: CheckChange) => (c.before ?? c.after)?.title ?? '';

const moved = (what: string, a: unknown, b: unknown) =>
	a === b ? [] : [`${what}: ${a ?? 'none'} becomes ${b ?? 'none'}`];

/** Everything that differs, one line each. */
export function facts({ before, after, intents }: CheckChange) {
	const lines: string[] = [];
	if (before && after) {
		lines.push(
			...moved('Title', before.title, after.title),
			...moved('File', before.path, after.path),
			...moved('Runs as', before.runner, after.runner),
			...moved('Only the test named', before.filter, after.filter),
			...moved('Limit', before.rule, after.rule),
			...moved('Slack', before.tolerance, after.tolerance),
			...moved('Held at', before.baseline, after.baseline)
		);
		if (before.source !== after.source) lines.push('The check itself is rewritten');
	} else {
		const { path, rule, tolerance, baseline } = (before ?? after)!;
		lines.push(`File: ${path}`, `Limit: ${rule}`);
		if (tolerance) lines.push(`Slack: ${tolerance}`);
		if (baseline !== null) lines.push(`Held at: ${baseline}`);
	}
	if (intents.length) lines.push(`By ${intents.join(', ')}`);
	return lines;
}

/** What the version in force says about the new code. A hint, but never left out. */
export function oldSays({ old }: CheckChange) {
	if (!old) return null;
	if (old.value === null)
		return { failed: true, text: 'The old version did not run on the new code' };
	return old.pass
		? { failed: false, text: 'The old version still passes on the new code (a hint, not proof)' }
		: {
				failed: true,
				text: `The old version FAILS on the new code: ${old.value}, allowed ${old.limit}`
			};
}

/** One line above the button: how many change, and what needs the closest look. */
export function summary(checks: CheckChange[]) {
	const count = (n: number, words: string) => (n ? [`${n} ${words}`] : []);
	return [
		`${checks.length} ${checks.length === 1 ? 'check changes' : 'checks change'}`,
		...count(checks.filter(guarded).length, 'in Security'),
		...count(checks.filter((c) => !c.after).length, 'removed'),
		...count(checks.filter((c) => c.loosens).length, 'allow more than before'),
		...count(checks.filter((c) => oldSays(c)?.failed).length, 'failed in the old version')
	].join(', ');
}

export type Line = { kind: 'same' | 'gone' | 'new' | 'skip'; text: string };
/** The source difference, with three lines around each change. */
export function difference(before: string, after: string): Line[] {
	const [a, b] = [before, after].map((s) => (s ? s.replace(/\n$/, '').split('\n') : []));
	const common = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
	for (let i = a.length - 1; i >= 0; i--)
		for (let j = b.length - 1; j >= 0; j--)
			common[i][j] =
				a[i] === b[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1]);
	const all: Line[] = [];
	let [i, j] = [0, 0];
	while (i < a.length || j < b.length) {
		if (i < a.length && j < b.length && a[i] === b[j]) {
			all.push({ kind: 'same', text: a[i] });
			i++;
			j++;
		} else if (j >= b.length || (i < a.length && common[i + 1][j] >= common[i][j + 1]))
			all.push({ kind: 'gone', text: a[i++] });
		else all.push({ kind: 'new', text: b[j++] });
	}
	const near = (n: number) => all.slice(Math.max(0, n - 3), n + 4).some((l) => l.kind !== 'same');
	const shown: Line[] = [];
	for (const [n, line] of all.entries())
		if (near(n)) shown.push(line);
		else if (shown.at(-1)?.kind !== 'skip') shown.push({ kind: 'skip', text: '...' });
	return shown;
}
