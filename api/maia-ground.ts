// What avenMAIA changed is read from the ops that ran, never from her words (I-55). Seen
// 2026-12-07: she answered "all delegated" with no call made, copying the "[tools used: ...]"
// line her past answers carried in context. Pure, so it is tested without a model.
import {
	claimsAction,
	claimsBeyond,
	claimsRefusal,
	codesIn,
	opsIn,
	statements,
	stripToolLines
} from './maia-claims';

export { claimsAction, stripToolLines };

type Result = { op: string; ok: boolean; result?: unknown };

/**
 * The targets a call wrote to. A list op answers each one under results (I-459): a refused one, or
 * one with no transaction, changed nothing.
 */
function written(input: Record<string, unknown> | undefined, result: unknown): unknown[] {
	const r = result as { txid?: unknown; results?: unknown } | null | undefined;
	if (Array.isArray(r?.results))
		return (r.results as { intent?: unknown; error?: unknown; txid?: unknown }[])
			.filter((x) => x.error === undefined && x.txid !== null)
			.map((x) => x.intent);
	return r?.txid === null ? [] : [input?.intent ?? input?.id];
}

/** Successful mutations among an execute call's results, each as "op" or "op target". */
export function changesOf(
	calls: { op: string; input?: Record<string, unknown> }[],
	results: Result[],
	isMutation: (op: string) => boolean
) {
	return results.flatMap((r, i) => {
		if (!r.ok || !isMutation(r.op)) return [];
		return written(calls[i]?.input, r.result).map((target) =>
			target === undefined ? r.op : `${r.op} ${String(target)}`
		);
	});
}

/** The record of a turn as the ops wrote it: what the chat shows and the model is told. */
export const changeNote = (changes: string[]) =>
	changes.length ? `Changed: ${changes.join(', ')}.` : 'Nothing was changed.';

// I-85: a reply that claims an action is never shown when no call changed anything. Seen
// 2026-12-08: "promote intine 83 to waiting" got "Done. I-83 (...) is moved from idea to
// waiting" with no call made, and a title I-83 never had.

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
 * report of an action is invented. When something did, each report must be one of the changes, on
 * the intent it names; a sentence about the world she read of is left alone. `numbers` gives the
 * I-number of an intent a call named by its id.
 */
export function inventedIn(
	text: string,
	steps: Ran[],
	numbers: Record<string, string> = {}
): 'action' | 'refusal' | null {
	const changes = steps.flatMap((s) => s.changed ?? []);
	if (changes.length ? claimsBeyond(text, changes, numbers) : claimsAction(text)) return 'action';
	return statements(text).some((s) => claimsRefusal(s.text) && !refusalRan(s.text, steps))
		? 'refusal'
		: null;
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
