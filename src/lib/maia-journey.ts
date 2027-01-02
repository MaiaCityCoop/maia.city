// What avenMAIA is doing, told in plain words while it happens: each call of hers as one line, and
// what she is writing right now. The words come from the ops that ran, never from her own text.
import { describeCall } from './maia-calls';

export type Did = { tool: string; input: string; ok?: boolean; again?: boolean };
/** A call she is still writing: its op, and how many lines of a program it has so far. */
export type Coming = { op: string; lines: number };
export type Line = { text: string; state: 'now' | 'done' | 'again' | 'failed'; op: string };

/** While it runs, and once it ran; … stands for what it is about. */
const WORDS: Record<string, readonly [string, string]> = {
	search: ['Looking up how to do this', 'Looked up how to do this'],
	'face.find': ['Looking for a component that fits', 'Looked for a component that fits'],
	'face.read': ['Reading how … is made', 'Read how … is made'],
	'face.make': ['Compiling and trying …', 'Built and tried …'],
	'face.show': ['Drawing …', 'Showed …'],
	'artifact.ingest': ['Reading the link', 'Read the link']
};
/** Any other op, by its verb: artifact.list reads artifacts. */
const VERBS: [RegExp, string, string][] = [
	[/^(list|get|find|search|read|recall|status|load)/, 'Reading', 'Read'],
	[/^(add|create|make|put|ingest)/, 'Adding', 'Added'],
	[/^(remove|delete|archive)/, 'Removing', 'Removed']
];
function wordsOf(op: string): readonly [string, string] {
	if (Object.hasOwn(WORDS, op)) return WORDS[op];
	const [thing, verb = ''] = op.split('.');
	const [, now, done] = VERBS.find(([is]) => is.test(verb)) ?? [null, 'Changing', 'Changed'];
	return [`${now} ${thing} data`, `${done} ${thing} data`];
}

/** What a call is about, in its own words: its title, else its id. */
function aboutOf(input: string) {
	const said = (key: string) =>
		new RegExp(`"${key}"\\s*:\\s*"((?:[^"\\\\]|\\\\.){1,60})`).exec(input)?.[1];
	const title = said('title') ?? said('id')?.replaceAll('-', ' ');
	return title ? `“${title.replace(/\\(.)/g, '$1')}”` : 'it';
}

const stateOf = ({ ok, again }: Did): Line['state'] =>
	ok === undefined ? 'now' : !ok ? 'failed' : again ? 'again' : 'done';

/** Her calls as lines, one for each op. */
export const journey = (steps: readonly Did[]): Line[] =>
	steps.flatMap((s) => {
		const state = stateOf(s);
		return describeCall(s.tool, s.input).map(({ op }) => {
			const [now, done] = wordsOf(op).map((w) => w.replace('…', aboutOf(s.input)));
			const text = {
				now,
				done,
				again: `${done}: not right yet, so she corrects it`,
				failed: `${now}: that did not work`
			}[state];
			return { op, state, text };
		});
	});

/** What happens now, when no call is running: what she writes, or that she thinks. */
export function nowDoing(steps: readonly Did[], coming: Coming | null): string {
	if (coming?.lines) return `Writing the component: ${coming.lines} lines so far`;
	if (coming)
		return coming.op === 'face.make' ? 'Writing the component' : 'Preparing the next step';
	if (!steps.length) return 'Reading your message';
	return steps.at(-1)?.again ? 'Working out what was wrong' : 'Thinking about what comes next';
}
