// I-450: the words that report an action come from the ops' own names, so a new op is covered the
// day it is declared. Seen 2026-12-10: "Ingested successfully" and "artifact.ingest: not allowed
// (not_for_avenmaia)", both with no call made; "ingested" was missing from a hand-written list.
// Pure: what the words mean in a sentence is ./maia-claims.ts.
import { declared, effective, fieldCapabilities, groupsOf } from './access';
import type { User } from './identity';

const list = (words: string) => words.trim().split(/\s+/);
export const verbOf = (op: string) => op.split(/[._]/).at(-1)!;
/** Verbs of ops that only read, where their past form is a word she needs to say. */
export const READS = new Set(['cue', 'get', 'graph', 'list', 'live', 'page', 'queue', 'recall']);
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
const ALSO: Record<string, string> = {
	add: 'attached created linked',
	ask: 'sent',
	claim: 'moved',
	create: 'captured set',
	delegate: 'assigned handed moved promoted removed withdrawn withdrew',
	drop: 'deleted removed',
	forget: 'deleted removed',
	handoff: 'handed',
	ingest: 'attached extracted imported linked uploaded',
	mail: 'sent',
	message: 'sent',
	move: 'archived promoted put set',
	needs: 'linked set',
	remove: 'deleted',
	require: 'linked',
	update: 'corrected linked put removed renamed set'
};
/** The same in German, where no op's name gives the word: the common forms, not all of them. */
const GERMAN: Record<string, string> = {
	add: 'angehängt angelegt ergänzt erstellt hinzugefügt verknüpft verlinkt',
	append: 'angehängt notiert',
	archive: 'archiviert',
	ask: 'geschickt gesendet',
	capture: 'festgehalten gemerkt notiert',
	claim: 'beansprucht übernommen verschoben',
	correct: 'korrigiert',
	create: 'angelegt erstellt erzeugt',
	delegate: 'delegiert übergeben verschoben zugewiesen',
	drop: 'entfernt gelöscht verworfen',
	forget: 'entfernt gelöscht',
	ingest: 'angehängt aufgenommen eingelesen extrahiert hochgeladen importiert verknüpft',
	link: 'verknüpft verlinkt',
	mail: 'geschickt gesendet verschickt',
	merge: 'gemergt zusammengeführt',
	message: 'geschickt gesendet verschickt',
	move: 'archiviert bewegt gesetzt verschoben',
	publish: 'veröffentlicht',
	release: 'freigegeben',
	remove: 'entfernt gelöscht',
	require: 'verknüpft',
	sign: 'signiert unterschrieben',
	submit: 'eingereicht',
	update: 'angepasst bearbeitet entfernt ergänzt gesetzt korrigiert umbenannt verknüpft',
	withdraw: 'zurückgezogen'
};
/** Words any change makes true, in both languages. */
const ANY = list('added changed done recorded saved stored updated');
const ANY_GERMAN = list('aktualisiert eingetragen erledigt geändert gespeichert hinzugefügt');
/** Reports of things no op of hers does: a claim although no op's name gives the word. */
const NEVER_HERS = list('handed sent');
/** Of those, the ones that say an existing thing was edited: creating another is not that. */
const EDITED = new Set(list('updated changed aktualisiert geändert'));
/**
 * Words that also describe what she read ("I-12 is merged", "two artifacts attached"): a claim
 * only where she is the one who did it.
 */
export const FACTS = new Set(
	list(`asked attached authored believed claimed decided introduced linked maintained merged put
	reflected released required set shown submitted`)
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
	return READS.has(verb) ? [] : [...pastOf(verb), ...list(ALSO[verb] ?? '')];
};
const REPORTS_INGEST = new Set([...wordsOf('artifact.ingest'), ...list(GERMAN.ingest)]);
/** True for a word that reports an ingest: the only one she does to an article or a video. */
export const isIngest = (word: string) => REPORTS_INGEST.has(word);

export const OPS = Object.keys(declared()).filter((name) => !fieldCapabilities().includes(name));
const HERS = groupsOf({
	id: '',
	name: '',
	role: 'admin',
	agent: true,
	client: 'avenMAIA'
} as User).flatMap((g) => [...effective(g)]);

/** An alternation of words, the longest first, none twice. */
const oneOf = (words: Iterable<string>) =>
	`(?:${[...new Set(words)]
		.filter(Boolean)
		.sort((a, b) => b.length - a.length)
		.join('|')})`;
/** Every op's words: hers, and those of ops she does not have ("I published it"). */
export const WORD = oneOf([...ANY, ...OPS.flatMap(wordsOf)]);
/** Her own ops' words, a claim wherever they stand when nothing changed. */
export const HER_WORD = oneOf(
	[...ANY, ...NEVER_HERS, ...HERS.flatMap(wordsOf)].filter((w) => !FACTS.has(w))
);
export const GERMAN_WORD = oneOf([...ANY_GERMAN, ...Object.values(GERMAN).flatMap(list)]);
/** Her ops by their verbs, as in "create was refused"; not those that are also plain facts,
 * nor "pr", which is a noun in her sentences. */
export const HER_VERB = oneOf(
	HERS.map(verbOf).filter(
		(v) => v !== 'pr' && !READS.has(v) && !pastOf(v).some((w) => FACTS.has(w))
	)
);

/** One change of the turn: its words, and the thing it was on when the call says which. */
export type Change = { op: string; words: Set<string>; target: string | null };

/** A change as the steps record it ("op" or "op target"), with its target as an I-number. */
export function changeOf(recorded: string, numbers: Record<string, string>): Change {
	const [op, id = ''] = recorded.split(' ');
	const seq = /^(?:I-)?(\d+)$/.exec(numbers[id] ?? id)?.[1];
	const own = [...wordsOf(op), ...list(GERMAN[verbOf(op)] ?? '')];
	return {
		op,
		words: new Set([...ANY, ...ANY_GERMAN, ...own]),
		target: seq ? `I-${seq}` : null
	};
}

/**
 * True when a change whose target is unknown could be on a thing she names: a created one's
 * number is not in its call, so only its own words fit it, not "updated I-12".
 */
export const mayBeOn = (c: Change, word: string) =>
	!c.target && (!EDITED.has(word) || /^artifact/.test(c.op));
