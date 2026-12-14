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
export function oldSays({ old, before }: CheckChange) {
	if (!old) return null;
	if (old.value === null)
		return { failed: true, text: 'The old version did not run on the new code' };
	if (old.pass)
		return {
			failed: false,
			text: 'The old version still passes on the new code (a hint, not proof)'
		};
	const measured =
		before?.runner === 'metric' ? `: it measures ${old.value}, allowed ${old.limit}` : '';
	return { failed: true, text: `The old version fails on the new code${measured}` };
}

/** Why this check got weaker, or may have; null when nothing says so. */
export function weaker(c: CheckChange) {
	if (!c.after) return 'is no longer checked';
	if (c.loosens) return 'allows more than before';
	if (oldSays(c)?.failed) return 'would have failed as it was';
	return null;
}

/** Security first, then what got weaker, then the other changes, then what is new. */
export function inOrder(checks: CheckChange[]) {
	const rank = (c: CheckChange) => (guarded(c) ? 0 : weaker(c) ? 1 : c.before ? 2 : 3);
	return [...checks].sort((a, b) => rank(a) - rank(b));
}

/** The first thing read: which checks got weaker, by name, then how many change at all. */
export function headlines(checks: CheckChange[]) {
	const weak = inOrder(checks).filter(weaker);
	const all = `${checks.length} ${checks.length === 1 ? 'check changes' : 'checks change'}`;
	return {
		weak: weak.map((c) => `${guarded(c) ? 'Security ' : ''}${c.name} ${weaker(c)}`),
		all: weak.length ? `${all}, ${weak.length} weaker` : `${all}, none weaker by its rule`
	};
}

export type Line = { kind: 'same' | 'gone' | 'new' | 'skip'; text: string };
/** The source difference, with three lines around each change. */
export function difference(before: string, after: string): Line[] {
	const [a, b] = [before, after].map((s) =>
		s ? s.replace(/\n$/, '').replaceAll('\t', '  ').split('\n') : []
	);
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
