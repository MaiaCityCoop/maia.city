// What avenMAIA changed is read from the ops that ran, never from her words (I-55). Seen
// 2026-12-07: she answered "all delegated" with no call made, copying the "[tools used: ...]"
// line her past answers carried in context. Pure, so it is tested without a model.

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

/** Words that report an action as done. */
const ACTION =
	/\b(done|moved|delegated|archived|created|captured|renamed|updated|promoted|sent|added|changed|assigned|handed|saved|stored|recorded)\b/i;
/** A sentence with one of these is not a report that something happened. */
const HEDGE =
	/\b(not|no|nothing|never|cannot|can't|couldn't|didn't|won't|wasn't|isn't|will|would|shall|should|could|can|may|might|if|want|ask)\b|n't\b/i;

/** True when the text reports, in some sentence, an action as done. */
export const claimsAction = (text: string) =>
	stripToolLines(text)
		.split(/(?<=[.!?\n])\s+/)
		.some((s) => {
			// A title in quotes or brackets is not her words about what happened (I-121).
			const said = s.replace(/\([^()]*\)|"[^"]*"/g, ' ');
			return !s.trim().endsWith('?') && ACTION.test(said) && !HEDGE.test(said);
		});

/** Sent once when she claims an action no call made; her next answer must call a tool. */
export const NO_CALL_NUDGE =
	'Your last answer said something was done, but no tool call ran in this turn, so nothing changed. Make the call now with execute; if you cannot or should not, call search or intent.get and then say plainly that you did not do it.';

/** What the admin is told when she claims an action twice and still no call changed anything. */
export const NO_CHANGE_REPLY =
	'I did not change anything: no call ran in this turn, so my answer claiming it was withdrawn. Tell me again which intent and what to do, and I will make the call.';

/** A past answer that claimed a change its steps never made, as the model sees it later. */
export const WITHDRAWN_PAST =
	'[Withdrawn: this earlier answer claimed a change, but no call ran and nothing was changed.]';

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
