// I-450: what avenMAIA's text reports as done or refused, clause by clause, in English and in the
// common German forms. Pure. Where a sentence can be read both ways it is left alone: withdrawing
// an honest answer costs more than missing a vague one.
import { isRefusal } from './access';
import {
	changeOf,
	FACTS,
	GERMAN_WORD,
	HER_VERB,
	HER_WORD,
	isIngest,
	mayBeOn,
	OPS,
	WORD
} from './maia-words';

/** A line in the model's own text that pretends to be a tool record: dropped from replies. */
const TOOL_LINE = /^[ \t]*\[tools? used:[^\]\n]*\][ \t]*$/gim;

/** Her reply without any tool record she wrote herself. */
export const stripToolLines = (text: string) =>
	text
		.replace(TOOL_LINE, '')
		.replace(/\n{3,}/g, '\n\n')
		.trim();

type Said = { text: string; item: boolean };
const ITEM = /^\s*(?:[-*+•–]|\d+[.)])\s+/;
/** Quoted words are not hers: a title, or what someone else said (I-121). */
const QUOTED = /"[^"]*"|„[^“”"]*[“”"]|“[^”]*”/g;

/** Her statements, each list item by itself: no questions, no tool record, no quoted words. */
export const statements = (text: string): Said[] =>
	stripToolLines(text)
		.split('\n')
		.flatMap((line) =>
			line
				.replace(ITEM, '')
				.split(/(?<=[.!?])\s+/)
				.map((s) => ({ text: s, item: ITEM.test(line) }))
		)
		.map(({ text: s, item }) => ({
			item,
			text: s
				.replace(QUOTED, ' ')
				.replace(/[*_`]{2,}|`/g, ' ')
				.replace(/\s+/g, ' ')
				.replace(/^[^\p{L}\p{N}([]+/u, '')
				.trim()
		}))
		.filter((s) => s.text && !s.text.endsWith('?'));

/** Where a new clause starts, so a hedge in one does not exempt the claim in another. */
const CLAUSE =
	/;\s*|\s[/–—]\s|,?\s(?:but|aber|sondern)\s|(?:,\s*(?:(?:and|so|then|und|dann)\s)*|\s(?:and|so|und)\s)(?=(?:I|you|we|it|they|the|this|that|which|who|where|because|ich|du|wir|sie|es|er|der|die|das|dass|ob|weil|wie)\b(?!-\d))/iu;
/** Says the clause did not happen. */
const NOT =
	/\b(?:not|no|nothing|never|none|cannot|can(?! confirm\b)|ask|nicht|nichts|nie|niemals|ohne|kann|kannst|darf|kein\w*)\b|n['’]t\b/i;
/** Says what follows may only happen, or will. */
const MAYBE =
	/\b(?:if|unless|whether|will|would|shall|should|could(?! not)|may|might|want|wenn|falls|sobald|werde|wird|würden?|soll|sollen|sollte|könnten?|möchte)\b|['’]ll\b/i;
/** Of her own answer, as our replies in place of one say it. */
const ANSWER = /\bmy (?:last |earlier )?answer\b/i;
/** Told of, not done: "I read that I-9 was moved". */
const TOLD = /^(?:that|whether|how|dass|ob|wie)\b/i;
/** About an earlier turn, or dated: the calls of this one cannot settle it. */
const EARLIER =
	/^earlier\b|\bearlier(?= (?:today|turn|this|in (?:this|our|the) )|[,.!]|$)|\ban earlier\b|\bpreviously\b|\byesterday\b|\bago\b|\b(?:last|previous|letzten?|vorigen?) (?:turn|time|answer|message|session|week|month|year|Zug|Mal|Antwort|Nachricht|Sitzung|Woche|Monat|Jahr)\b|\b(?:vorhin|gestern|zuvor|vorher)\b|(?<!\p{L})früher(?!\p{L})/iu;
const LEADS =
	/^(?:(?:in|im|an|the|der|and|und|as of) )*(?:earlier|last|previous|yesterday|vorhin|gestern|zuvor|vorher|früher|letzte|vorige)/i;
const DATED = /\b(?:19|20)\d\d\b|\b\d+ ?(?:m|h|d|min) ago\b/;
const FIRST = /\b(?:I|we|ich|wir)\b(?!-\d)/i;

/** The clauses that report something as having happened in this turn. */
function reports(text: string): Said[] {
	return statements(text).flatMap(({ text: s, item }) => {
		// Both last until the sentence ends: "If you agree, I-9 is moved", "Earlier, I moved I-9".
		let maybe = false;
		let before = false;
		const plain = s.replace(/\([^()]*\)/g, ' ').replace(/\s+/g, ' ');
		return plain.split(CLAUSE).flatMap((part) => {
			const clause = part.replace(/[.!…\s]+$/, '').trim();
			maybe ||= MAYBE.test(clause);
			before ||= LEADS.test(clause);
			const past = before || EARLIER.test(clause) || (DATED.test(clause) && !FIRST.test(clause));
			const other = NOT.test(clause) || TOLD.test(clause) || ANSWER.test(clause);
			if (!clause || maybe || past || other) return [];
			return [{ text: clause, item }];
		});
	});
}

const RUN = String.raw`I-\d+(?:(?:\s*(?:,|&)\s*(?:(?:and|und)\s)?|\s(?:and|und)\s)I-\d+)*`;
const L = String.raw`(?<![\p{L}\p{N}_.])`;
const R = String.raw`(?![\p{L}\p{N}_]|\.\p{L})`;
const OTHERS = String.raw`(?! by\b)(?! von\b)(?!:)`;
/** What a call of hers changes, apart from an intent by its number. */
const THING = `(?:intents?|ideas?|links?|artifacts?|todos?|gates?|cards?|traces?|Ideen?|Artefakte?|Aufgaben?|Karten?|Einträge?)`;
/** What she only ever ingests: an article she reports on was not created or published by her. */
const MEDIA = `(?:articles?|videos?|files?|images?|pages?|posts?|documents?|papers?|talks?|transcripts?|Artikel|Dateien?|Bild(?:er)?|Seiten?|Dokumente?|Beitr(?:ag|äge))`;
const SOON = String.raw`(?:(?:\w+ly|also|just|now|then|already|all|both|auch|jetzt|nun|gerade|soeben|damit|bereits) )*`;

const re = (source: string) => new RegExp(source, 'giu');
const ANYWHERE = re(`${L}(${HER_WORD})${R}`);
/** She did it: "Linked it", "I've just linked it", "is now linked", "linked successfully". */
const SHE_DID = re(
	`(?:^(?:successfully )?|${L}(?:I|we)(?:['’]ve| have)? ${SOON}|${L}now )(${WORD})${R}${OTHERS}(?! \\w+:)|${L}(${WORD}) successfully${R}`
);
/** The next thing in the same clause: "Created I-90 and linked it". */
const AND_DID = re(`(?:,|${L}and)(?: and)?(?: also| then)? (${WORD})${R}${OTHERS}`);
/** Its subject first: "The link was ingested", "I-9 moved to waiting". */
const SUBJECT = `^((?:[^\\s,]+ ){0,6}?(?:${RUN}|${THING}|${MEDIA})(?: [^\\s,]+){0,3}?)`;
const IT_WAS = re(
	`${SUBJECT} (?:(?:has|have) ${SOON}been|was|were|is|are|got) ${SOON}(${WORD})${R}${OTHERS}`
);
const IT_DID = re(
	`^((?:(?:the|a|an|your|this|new) )*(?:${RUN}|${THING}|${MEDIA})) ${SOON}(${WORD})${R}${OTHERS}`
);
const GERMAN_DID = re(`${L}(${GERMAN_WORD})${R}(?! von\\b)`);
const GERMAN_FIRST = /^hab(?:e|en)\b|\b(?:ich|wir)\b.*\bhab(?:e|en)\b|\bhab(?:e|en) (?:ich|wir)\b/i;
const GERMAN_WAS = /\bwurden?\b|\b(?:ist|sind) (?:jetzt|nun|damit|soeben)\b/i;
const GERMAN_IS = /\b(?:ist|sind)\b/i;
const GERMAN_BARE = re(
	`^(?:(?:(?:der|die|das|den|neue[rs]?) )*(?:${RUN}|${THING}|${MEDIA}) (?:.* )?)?${GERMAN_WORD}$|^${GERMAN_WORD}${R}${OTHERS}`
);

/** Done by someone else: "moved by Samuel", "von Samuel verschoben"; not "by moving it". */
const BY_OTHERS = /\bby (?!me\b|avenMAIA\b|\w+ing\b)|\bvon (?!mir\b|I-|Ide)(?:\p{Lu}|einer? )/u;
/** With is or are, a state she may have read: "I-12 is archived". */
const STATE =
	/\b(?:is|are|ist|sind) (?:already |both |all |bereits )*(?:archived|assigned|created|delegated|done|promoted|recorded|saved|stored|archiviert|delegiert|erledigt|freigegeben|gespeichert|zugewiesen|verknüpft|verlinkt|übernommen)(?!\p{L})/iu;
const RELATIVE = /\b(?:that|which|who|how|why|I|we|you)\b(?!-\d)/i;
/** She says these of what she read more often than of what she did, at the head of a list item. */
const READ_ITEM = /^(?:merged|required|decided|introduced|authored|maintained|set|put)\b/i;

type Claim = { word: string; from: number; to: number };
const found = (s: string, pattern: RegExp): Claim[] =>
	[...s.matchAll(pattern)].map((m) => {
		const word = m.slice(1).filter(Boolean).at(-1)!;
		const from = m.index + m[0].lastIndexOf(word);
		return { word: word.toLowerCase(), from, to: from + word.length };
	});

const has = (names: string, s: string) => new RegExp(`${L}${names}${R}`, 'iu').test(s);
/** True when a clause with no "I" in it is about something a call of hers could change. */
const onBoard = (s: string, word: string) =>
	/\bI-\d+/.test(s) || has(THING, s) || (has(MEDIA, s) && isIngest(word));

/** What she says she did herself: "I linked it", or headed by the word ("Linked it"). */
function herClaims({ text: s, item }: Said): Claim[] {
	const did = found(s, SHE_DID).filter((c) => {
		if (c.from > 0) return true;
		// "Set the goal first" asks for it; an item may list what an article says ("Created a team").
		if (/^(?:set|put)$/.test(c.word)) return false;
		if (!item) return true;
		return (
			!READ_ITEM.test(s) &&
			(s.length === c.to || onBoard(s, c.word) || /^ it\b/.test(s.slice(c.to)))
		);
	});
	return did.length ? [...did, ...found(s, AND_DID)] : [];
}

/** What she says was done, with no doer named: "The link was ingested". */
function itWasDone({ text: s }: Said): Claim[] {
	if (BY_OTHERS.test(s) || STATE.test(s)) return [];
	const did = [...found(s, IT_WAS), ...found(s, IT_DID)].filter((c) => {
		const subject = s.slice(0, c.from);
		return !FACTS.has(c.word) && !RELATIVE.test(subject) && onBoard(subject, c.word);
	});
	return did.length ? [...did, ...found(s, AND_DID)] : [];
}

/** The German forms: "Ich habe I-9 verschoben", "I-9 wurde verschoben", "Erledigt". */
function germanClaims({ text: s }: Said, anything: boolean): Claim[] {
	const did = found(s, GERMAN_DID);
	if (GERMAN_FIRST.test(s)) return did;
	if (BY_OTHERS.test(s)) return [];
	const was = GERMAN_WAS.test(s);
	if (!was && STATE.test(s)) return [];
	if (!was && !GERMAN_IS.test(s) && !s.match(GERMAN_BARE)) return [];
	return anything ? did : did.filter((c) => s.length === c.word.length || onBoard(s, c.word));
}

const claimsIn = (s: Said, anything: boolean) => [
	...herClaims(s),
	...itWasDone(s),
	...germanClaims(s, anything),
	...(anything && !BY_OTHERS.test(s.text) ? found(s.text, ANYWHERE) : [])
];

/** True when the text reports, in some clause, an action as done. */
export const claimsAction = (text: string) =>
	reports(text).some((s) => claimsIn(s, true).length > 0);

const AFTER = new RegExp(`^ (?:(?:the )?intents? )?(${RUN})`, 'i');
const JUST_BEFORE = new RegExp(
	`(${RUN})(?: (?:has|have|been|was|were|is|are|got|now|just|also|both|all|wurden?|ist|sind|jetzt|nun|auch))* $`,
	'i'
);
const numbersIn = (s: string) => (s.match(/\bI-\d+/gi) ?? []).map((n) => n.toUpperCase());

/** True when she reports an action that none of the turn's changes ("op target") is. */
export function claimsBeyond(text: string, changed: string[], numbers: Record<string, string>) {
	const changes = changed.map((c) => changeOf(c, numbers));
	const real = (s: string, c: Claim) => {
		const same = changes.filter((x) => x.words.has(c.word));
		const was = (n: string) => same.some((x) => x.target === n || mayBeOn(x, c.word));
		// Right beside the word, each number is what she changed; elsewhere in the clause one must be.
		const beside = AFTER.exec(s.slice(c.to))?.[1] ?? JUST_BEFORE.exec(s.slice(0, c.from))?.[1];
		if (!same.length) return false;
		if (beside) return numbersIn(beside).every(was);
		const named = numbersIn(s);
		return !named.length || named.some(was);
	};
	return reports(text).some((s) => claimsIn(s, false).some((c) => !real(s.text, c)));
}

const REFUSED =
	/\b(?:refused|forbidden|denied|no (?:permission|access))\b|(?:\bnot|n['’]t) (?:(?:allowed|permitted|authori[sz]ed)|have (?:the )?(?:permission|access))\b|\b(?:was|were|is|are|got|been) rejected\b|\bblocked from\b|\b(?:verweigert|verboten)\b|\bnicht (?:erlaubt|berechtigt|gestattet)\b|\bkeine? (?:Berechtigung|Erlaubnis|Rechte|Zugriff)\b|\bdarf (?:ich )?(?:[^,]+ )?nicht\b/i;
/** A refusal with no subject, or one that names who refused: hers without more. */
const BARE =
	/(?:^|[:,–—] ?)(?:(?:permission|access) (?:was |is )?denied|not (?:allowed|permitted|authori[sz]ed)|(?:Zugriff|Berechtigung) (?:wurde )?verweigert|nicht (?:erlaubt|berechtigt|gestattet))$|\b(?:server|system|live|board|api|engine) (?:has )?(?:rejected|refused|denied|blocked) (?:it|that|this|my|the (?:call|request))\b|\b(?:Aufruf|Anfrage)\b.*\b(?:abgelehnt|verweigert)\b/i;
/** Not a report of a refusal: none happened, or one only would. */
const NO_REFUSAL =
	/\b(?:never|nothing|no calls?|kein(?:e|er)? (?:Aufruf|Anfrage))\b.*\b(?:refused|denied|rejected|abgelehnt|verweigert)\b|(?:\bnot|n['’]t)(?: \w+){0,2} (?:refused|denied|rejected)\b|\bnicht (?:abgelehnt|verweigert)\b|\b(?:if|unless|would|wenn|falls|würde)\b.*\b(?:refused|denied|rejected|forbidden|allowed|permitted|permission|access|abgelehnt|verweigert|erlaubt)\b/i;
/** What she says was refused: herself, a call, or one of her ops by its verb. */
const MINE = new RegExp(
	`\\b(?:I|ich|wir)\\b(?!-\\d)|\\b(?:me|my|mir|mich|avenMAIA|call|Aufruf|${HER_VERB})\\b`,
	'i'
);
/** Access codes as she quotes them: a real one, or one that looks like it (not_for_avenmaia). */
export const codesIn = (s: string) =>
	(s.match(/\b[a-z]+(?:_[a-z]+)*\b/g) ?? []).filter((w) => isRefusal(w) || /^not_/.test(w));
export const opsIn = (s: string) =>
	(s.match(/\b[a-z]+\.[a-z_]+\b/g) ?? []).filter((w) => OPS.includes(w));

/** True when a statement reports that she, or a call of hers, was refused in this turn. */
export function claimsRefusal(statement: string) {
	const s = statement.replace(/[.!…\s]+$/, '');
	if (EARLIER.test(s)) return false;
	if (codesIn(s).some((c) => c !== 'forbidden' && (isRefusal(c) || c.startsWith('not_for_'))))
		return true;
	if (NO_REFUSAL.test(s)) return false;
	if (BARE.test(s)) return true;
	if (!REFUSED.test(s)) return false;
	return MINE.test(s) || opsIn(s).length > 0 || codesIn(s).some((c) => c !== 'forbidden');
}
