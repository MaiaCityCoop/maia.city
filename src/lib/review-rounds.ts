// I-486: an intent's review rounds, read from its trace. Only live writes a record's data, so a
// READY (fact 'ready') and a verdict (fact 'review', of that READY) cannot be forged by a sentence.
// What happened after a verdict and before the next READY is the builder's repair.

/** The parts of a trace record a round reads. */
export type RoundRecord = {
	id: string;
	title: string;
	summary: string;
	outcome: string;
	at: string;
	data?: unknown;
};

export type Round = {
	n: number;
	head: string;
	ready: RoundRecord;
	verdict: { result: 'ready' | 'findings'; text: string; at: string; by: string } | null;
	/** What was done after the verdict and before the next READY, newest first. */
	steps: RoundRecord[];
};

type Data = {
	fact?: string;
	of?: string;
	head?: string;
	round?: number;
	verdict?: string;
	by?: string;
};
const dataOf = (r: RoundRecord): Data =>
	r.data && typeof r.data === 'object' ? (r.data as Data) : {};

/** Every round, newest first. The trace arrives newest first, as intent.get answers it. */
export function roundsOf(trace: RoundRecord[]): Round[] {
	const oldestFirst = [...trace].reverse();
	const rounds: Round[] = [];
	for (const r of oldestFirst) {
		const d = dataOf(r);
		if (d.fact === 'ready') {
			rounds.push({
				n: Number(d.round) || rounds.length + 1,
				head: String(d.head ?? ''),
				ready: r,
				verdict: null,
				steps: []
			});
			continue;
		}
		const round = rounds.at(-1);
		if (!round) continue;
		if (d.fact === 'review' && d.of === round.ready.id) {
			round.verdict = {
				result: d.verdict === 'ready' ? 'ready' : 'findings',
				text: r.summary,
				at: r.at,
				by: d.by === 'person' ? 'a person' : 'the reviewer'
			};
		} else if (round.verdict?.result === 'findings') round.steps.unshift(r);
	}
	return rounds.reverse();
}

/**
 * Who acts now, in words. reviewView's `on` is 'agent' for the reviewer during the review step
 * and for the builder afterwards, so the step decides which agent it is.
 */
const ON_WORD: Record<string, string> = {
	live: 'Live',
	person: 'A person',
	others: 'Other intents'
};
export const whoActs = (step: string | undefined, on: string): string =>
	on === 'agent' ? (step === 'review' ? 'The reviewer' : 'The builder') : (ON_WORD[on] ?? on);

/** A finding longer than this is folded, its first line showing. */
export const LONG = 400;
export const isLong = (text: string) => text.length > LONG || text.split('\n').length > 6;
export const firstLine = (text: string) => {
	const line = text.trim().split('\n')[0] ?? '';
	return line.length > 120 ? `${line.slice(0, 117)}...` : line;
};
