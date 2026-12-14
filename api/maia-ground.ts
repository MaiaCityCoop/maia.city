// What avenMAIA changed is read from the ops that ran, never from her words (I-55). Seen
// 2026-12-07: she answered "all delegated" with no call made, copying the "[tools used: ...]"
// line her past answers carried in context. Pure, so it is tested without a model.
import { declared, fieldCapabilities, groupsOf, effective, isRefusal } from './access';
import type { User } from './identity';

type Result = { op: string; ok: boolean };

/** A line in the model's own text that pretends to be a tool record: dropped from replies. */
const TOOL_LINE = /^[ \t]*\[tools? used:[^\]\n]*\][ \t]*$/gim;

/** Her reply without any tool record she wrote herself. */
export const stripToolLines = (text: string) =>
	text
		.replace(TOOL_LINE, '')
		.replace(/\n{3,}/g, '\n\n')
		.trim();

/** Successful mutations among an execute call's results, each as "op" or "op target". */
export function changesOf(
	calls: { op: string; input?: Record<string, unknown> }[],
	results: Result[],
	isMutation: (op: string) => boolean
) {
	return results.flatMap((r, i) => {
		if (!r.ok || !isMutation(r.op)) return [];
		const target = calls[i]?.input?.intent ?? calls[i]?.input?.id;
		return [target === undefined ? r.op : `${r.op} ${String(target)}`];
	});
}

/** The record of a turn as the ops wrote it: what the chat shows and the model is told. */
export const changeNote = (changes: string[]) =>
	changes.length ? `Changed: ${changes.join(', ')}.` : 'Nothing was changed.';

// I-85: a reply that claims an action is never shown when no call changed anything. Seen
// 2026-12-08: "promote intine 83 to waiting" got "Done. I-83 (...) is moved from idea to
// waiting" with no call made, and a title I-83 never had.

// I-450: the words that report an action come from the ops' own names, so a new op is covered the
// day it is declared. Seen 2026-12-10: "Ingested successfully" and "artifact.ingest: not allowed
// (not_for_avenmaia)", both with no call made; "ingested" was missing from a hand-written list.

const verbOf = (op: string) => op.split(/[._]/).at(-1)!;
/** Verbs of ops that only read, where their past form is a word she needs to say. */
const READS = new Set(['cue', 'get', 'graph', 'list', 'live', 'page', 'queue', 'recall']);
/** Past forms that adding -ed does not make. */
const IRREGULAR: Record<string, string[]> = {
	done: ['done'],
	forget: ['forgot', 'forgotten'],
	put: ['put'],
	send: ['sent'],
	set: ['set'],
	shown: ['shown'],
	withdraw: ['withdrew', 'withdrawn']
};
/** Other words that report the same op. */
const ALSO: Record<string, string[]> = {
	add: ['attached', 'created', 'linked'],
	ask: ['sent'],
	create: ['captured'],
	delegate: ['assigned', 'handed', 'promoted'],
	handoff: ['handed'],
	ingest: ['attached', 'extracted', 'imported', 'linked', 'uploaded'],
	mail: ['sent'],
	message: ['sent'],
	move: ['archived', 'promoted'],
	require: ['linked'],
	update: ['corrected', 'linked', 'removed', 'renamed']
};
/** Words any change makes true. */
const ANY = ['added', 'changed', 'done', 'recorded', 'saved', 'stored', 'updated'];
/**
 * Words that also describe what she read ("I-12 is merged", "two artifacts attached"): a claim
 * only where she is the one who did it.
 */
const FACTS = new Set(
	`asked attached authored believed claimed decided introduced linked maintained merged reflected
	released required set shown submitted`.split(/\s+/)
);

/** submit: submited and submitted; the one that is no word matches nothing. */
const pastOf = (verb: string) => {
	if (IRREGULAR[verb]) return IRREGULAR[verb];
	if (verb.endsWith('e')) return [`${verb}d`];
	if (/[^aeiou]y$/.test(verb)) return [`${verb.slice(0, -1)}ied`];
	return [`${verb}ed`, `${verb}${verb.at(-1)}ed`];
};
/** The words that report an op as done; none for one that only reads. */
const wordsOf = (op: string) => {
	const verb = verbOf(op);
	return READS.has(verb) ? [] : [...pastOf(verb), ...(ALSO[verb] ?? [])];
};

const OPS = Object.keys(declared()).filter((name) => !fieldCapabilities().includes(name));
const HERS = groupsOf({
	id: '',
	name: '',
	role: 'admin',
	agent: true,
	client: 'avenMAIA'
} as User).flatMap((g) => [...effective(g)]);
const oneOf = (words: Iterable<string>) => `(?:${[...new Set(words)].join('|')})`;
/** Every op's words: hers, and those of ops she does not have ("I published it"). */
const WORD = oneOf([...ANY, ...OPS.flatMap(wordsOf)]);
/** Her own ops' words, a claim wherever they stand when nothing changed. */
const ANYWHERE = new RegExp(
	`\\b${oneOf([...ANY, ...HERS.flatMap(wordsOf)].filter((w) => !FACTS.has(w)))}\\b`,
	'gi'
);
/** She did it: "Linked it", "I've just linked it", "is now linked", "linked successfully". */
const SHE_DID = new RegExp(
	`(?:^(?:successfully )?|\\b(?:I|we)(?:['’]ve| have)? (?:(?:\\w+ly|also|just|now|then) )*|\\bnow )(${WORD})\\b(?! by\\b|:| \\w+:)|\\b(${WORD}) successfully\\b`,
	'gi'
);
/** The next thing in the same sentence: "Created I-90 and linked it". */
const AND_DID = new RegExp(`(?:,|\\band)(?: and)?(?: also| then)? (${WORD})\\b(?! by\\b)`, 'gi');
/** A sentence with one of these is not a report that something happened. */
const HEDGE =
	/\b(not|no|nothing|never|cannot|can't|couldn't|didn't|won't|wasn't|isn't|will|would|shall|should|could|can|may|might|if|want|ask)\b|n['’]t\b/i;

/** Her statements: no questions, no tool record, no quoted words (a title is not hers, I-121). */
const statements = (text: string) =>
	stripToolLines(text)
		.split(/(?<=[.!?])\s+|\n+/)
		.map((s) => s.replace(/[*_`]{2,}|`|"[^"]*"/g, ' ').trim())
		.filter((s) => s && !s.endsWith('?'));

const found = (s: string, re: RegExp) =>
	[...s.matchAll(re)].map((m) => (m[1] ?? m[2] ?? m[0]).toLowerCase());

/** The words her text reports actions with, where she is the one who did them. */
const herClaims = (said: string) => {
	const did = found(said, SHE_DID);
	return did.length ? [...did, ...found(said, AND_DID)] : [];
};
/** Her sentences that report something, without what stands in brackets. */
const reports = (text: string) =>
	statements(text)
		.map((s) =>
			s
				.replace(/\([^()]*\)/g, ' ')
				.replace(/\s+/g, ' ')
				.trim()
		)
		.filter((s) => !HEDGE.test(s));

/** True when the text reports, in some sentence, an action as done. */
export const claimsAction = (text: string) =>
	reports(text).some((s) => found(s, ANYWHERE).length > 0 || herClaims(s).length > 0);

/** True when she reports an action that none of the turn's changes ("op target") is. */
const claimsMore = (text: string, changes: string[]) => {
	const real = new Set([...ANY, ...changes.flatMap((c) => wordsOf(c.split(' ')[0]))]);
	return reports(text)
		.flatMap(herClaims)
		.some((w) => !real.has(w));
};

const REFUSED =
	/\b(?:refused|forbidden|denied|no (?:permission|access))\b|(?:\bnot|n['’]t) (?:(?:allowed|permitted|authori[sz]ed)|have (?:the )?(?:permission|access))\b/i;
/** Not a report of a refusal: none happened, or one only would. */
const NO_REFUSAL =
	/(?:\b(?:never|nothing|no calls?|not)|n['’]t)\b.*\b(?:refused|denied)\b|\b(?:if|unless|would)\b.*\b(?:refused|denied|forbidden|allowed|permitted|permission|access)\b/i;
/** What she says was refused: herself, a call, or one of her ops by its verb. */
const MINE = new RegExp(
	`\\bI\\b(?!-\\d)|\\b(?:me|my|avenMAIA|call|${[...new Set(HERS.map(verbOf))]
		.filter((v) => !READS.has(v) && !pastOf(v).some((w) => FACTS.has(w)))
		.join('|')})\\b`,
	'i'
);
/** Access codes as she quotes them: a real one, or one that looks like it (not_for_avenmaia). */
const codesIn = (s: string) =>
	(s.match(/\b[a-z]+(?:_[a-z]+)*\b/g) ?? []).filter((w) => isRefusal(w) || /^not_/.test(w));
const opsIn = (s: string) => (s.match(/\b[a-z]+\.[a-z_]+\b/g) ?? []).filter((w) => OPS.includes(w));

const claimsRefusal = (s: string) => {
	if (codesIn(s).some((c) => c !== 'forbidden' && (isRefusal(c) || c.startsWith('not_for_'))))
		return true;
	if (!REFUSED.test(s) || NO_REFUSAL.test(s)) return false;
	return MINE.test(s) || opsIn(s).length > 0 || codesIn(s).some((c) => c !== 'forbidden');
};

/** What a turn's steps record: what each changed, and the call that failed with its code. */
type Ran = { ok: boolean; changed?: string[]; error?: string };

/** True when a call of the turn failed as the sentence says: that op, with that code. */
const refusalRan = (s: string, steps: Ran[]) => {
	const failed = steps.filter((x) => !x.ok || x.error);
	const errors = failed.flatMap((x) => x.error ?? []);
	// Steps from before I-221 carry no error: that one failed is all they can say.
	if (errors.length < failed.length) return true;
	const named = opsIn(s);
	return errors.some(
		(e) =>
			(!named.length || named.some((op) => e.includes(op))) &&
			codesIn(s).every((c) => e.includes(c))
	);
};

/**
 * I-450: what her text reports that no call of the turn did, or null. When nothing changed, any
 * report of an action is invented. When something did, only what she says she did is held against
 * it: the rest of such a reply is often a summary of what she ingested or read.
 */
export function inventedIn(text: string, steps: Ran[]): 'action' | 'refusal' | null {
	const changes = steps.flatMap((s) => s.changed ?? []);
	if (changes.length ? claimsMore(text, changes) : claimsAction(text)) return 'action';
	return statements(text).some((s) => claimsRefusal(s) && !refusalRan(s, steps)) ? 'refusal' : null;
}

/** Sent once when she claims an action no call made; her next answer must call a tool. */
export const NO_CALL_NUDGE =
	'Your last answer said something was done, but no tool call ran in this turn, so nothing changed. Make the call now with execute; if you cannot or should not, call search or intent.get and then say plainly that you did not do it.';

/** What the admin is told when she claims an action twice and still no call changed anything. */
const NO_CHANGE_REPLY =
	'I did not change anything: no call ran in this turn, so my answer claiming it was withdrawn. Tell me again which intent and what to do, and I will make the call.';

/** I-450: what she is told, after her context, before she is asked again about such a refusal. */
export const NO_REFUSAL_RAN = '\n\nIn this turn so far no call of yours was refused.';

/** What the admin is told when she reports a refusal twice and no call was refused. */
const NO_REFUSAL_REPLY =
	'No call was refused in this turn, so I withdrew my answer, which said so. Tell me again what to do, and I will make the call.';

/** What the admin is told in place of an invented answer: what the ops did, or that none did. */
export const toldInstead = (invented: 'action' | 'refusal', changes: string[]) => {
	if (changes.length)
		return `${changeNote(changes)} I withdrew my answer: it reported something no call in this turn did.`;
	return invented === 'refusal' ? NO_REFUSAL_REPLY : NO_CHANGE_REPLY;
};

/** A past answer that claimed a change its steps never made, as the model sees it later. */
export const WITHDRAWN_PAST =
	'[Withdrawn: this earlier answer claimed a change, but no call ran and nothing was changed.]';
/** The same for a refusal no call got, so she stops repeating it (I-450). */
export const WITHDRAWN_REFUSAL =
	'[Withdrawn: this earlier answer reported a refusal, but no call was refused.]';

/** An intent named with a title: I-83 ("..."), I-83 "..." or I-83: "...". */
const NAMED = /\bI-(\d+)(\s*(?:\(\s*|:\s*)?)["“]([^"”\n]{1,200})["”]/g;

/**
 * The text with every title it gives an intent replaced by the intent's real title (I-85: she
 * named I-83 from memory, wrongly). titleOf returns undefined for an intent it cannot read.
 */
export async function trueTitles(
	text: string,
	titleOf: (seq: string) => Promise<string | undefined>
) {
	const found = [...text.matchAll(NAMED)];
	const real = new Map<string, string | undefined>();
	for (const m of found) if (!real.has(m[1])) real.set(m[1], await titleOf(m[1]));
	return text.replace(NAMED, (all, seq: string, gap: string, said: string) => {
		const title = real.get(seq);
		return title === undefined || title === said ? all : `I-${seq}${gap}"${title}"`;
	});
}
