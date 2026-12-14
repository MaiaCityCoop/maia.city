// I-102: what the Brain view reads, and the little it works out itself. The view only reads
// (brain.summary, brain.list, brain.get); every write reaches the brain through MCP (G-5).
// Shapes: Brain 1's contract (brain-contract.md); field names are the tables' own.
import type { Kind, Screen } from './brain-route';
import { clock, day, monthDay, plural, stamp } from './format';

export * from './brain-route';

export const BRAIN_OPS = ['brain.summary', 'brain.list', 'brain.get'] as const;

/** I-145: the notebook's rooms, in Mnemos's order; Shared holds our handoffs. */
export const ROOMS = [
	'log',
	'memories',
	'handoffs',
	'beliefs',
	'questions',
	'journal',
	'notes',
	'hours',
	'settings'
] as const;
export type Room = (typeof ROOMS)[number];
export const ROOM_LABEL: Record<Room, string> = {
	log: 'Log',
	memories: 'Memories',
	handoffs: 'Shared',
	beliefs: 'Beliefs',
	questions: 'Questions',
	journal: 'Journal',
	notes: 'Notes',
	hours: 'Hours',
	settings: 'Settings'
};
export const FILTERS = ['all', 'lessons', 'standing', 'asked', 'dormant'] as const;
export type Filter = (typeof FILTERS)[number];
export const FILTER_LABEL: Record<Filter, string> = {
	all: 'All',
	lessons: 'Lessons',
	standing: 'Standing',
	asked: 'Asked about',
	dormant: 'Gone quiet'
};
export const SORTS = ['newest', 'oldest', 'recalled', 'connected', 'easiest', 'strongest'] as const;
export type Sort = (typeof SORTS)[number];
export const SORT_LABEL: Record<Sort, string> = {
	newest: 'Newest',
	oldest: 'Oldest',
	recalled: 'Most recalled',
	connected: 'Most connected',
	easiest: 'Easiest to reach',
	strongest: 'Strongest'
};

export type Summary = {
	memories: {
		active: number;
		dormant: number;
		archived: number;
		standing: number;
		lessons: number;
		/** I-145: memories a question of the brain names. */
		asked?: number;
	};
	links: number;
	beliefs: number;
	journal: number;
	notes: { total: number; waiting: number };
	handoffs: number;
	questions?: number;
	hours?: number;
	newest_at: string | null;
	last_cycle_at: string | null;
};

/** Every row records the agent (OAuth client, '' when a person wrote it) and the person. */
type Authored = { id: string; agent: string; person: string; created_at: string };
export type Memory = Authored & {
	content: string;
	impact: string;
	kind: string;
	domain: string;
	state: 'active' | 'dormant' | 'archived';
	standing: boolean;
	lesson: boolean;
	project: string | null;
	access_count: number;
	strength: number;
	stability: number;
	accessibility: number;
	links: number;
	/** I-145: its memory asks about it (a brain_question names it). */
	asked: boolean;
};
export type Belief = Authored & {
	content: string;
	confidence: number;
	rests_on: { id: string; content: string } | null;
	revisions: number;
	last_revised: string | null;
};
export type Journal = Authored & { text: string; mood: string };
export type Note = Authored & {
	text: string;
	kind: string;
	author: 'agent' | 'person';
	in_reply_to: string | null;
	waiting: boolean;
};
export type Handoff = Authored & { text: string; project: string; session: string; status: string };
export type Item = Memory | Belief | Journal | Note | Handoff;
export type Page = { kind: Kind; items: Item[]; next: string | null };

/** Brain 1's brain.get: the memory whole, its ties, the beliefs resting on it, its versions. */
export type MemoryDetail = Omit<Memory, 'links'> & {
	content_at_encoding: string;
	link_list: {
		id: string;
		words: string;
		relation: string;
		weight: number;
		direction: 'out' | 'in';
		formed_at: string;
		/** I-145: the other memory's own measures, to draw it on the stalk. */
		lesson: boolean;
		state: string;
		strength: number;
		stability: number;
		accessibility: number;
		access_count: number;
	}[];
	/** I-145: the sessions in which an agent recalled it, newest first. */
	hours: { session: string; at: string }[];
	beliefs: { id: string; statement: string; confidence: number }[];
	versions: { at: string; words: string; impact: string; author_agent: string }[];
};

/** The count each kind's chip shows: memories that are not archived, notes in all. */
export function kindCount(s: Summary | null, kind: Kind): number {
	if (!s) return 0;
	if (kind === 'memories') return s.memories.active + s.memories.dormant;
	if (kind === 'notes') return s.notes.total;
	return s[kind];
}

/** I-145: a room's count in the rail; the log and settings have none. */
export function roomCount(s: Summary | null, r: Room): number | null {
	if (r === 'log' || r === 'settings') return null;
	if (r === 'questions' || r === 'hours') return s?.[r] ?? 0;
	return kindCount(s, r);
}

/** A 0..1 reading as a whole percent. */
export const pct = (x: number) => `${Math.round(Math.max(0, Math.min(1, x)) * 100)}%`;
/** A 0..1 reading as the instrument reads it: two decimals. */
export const n2 = (x: number) => Math.max(0, Math.min(1, x || 0)).toFixed(2);

/** The five measurements the detail shows in mono, in a fixed order, as Mnemos reads them. */
export function readings(m: Omit<Memory, 'links' | 'asked'>, links: number): [string, string][] {
	return [
		['strength', n2(m.strength)],
		['stability', n2(m.stability)],
		['reach', n2(m.accessibility)],
		['links', String(links)],
		['recalled', `${m.access_count}×`]
	];
}

/** 'Oct 30' and 'Friday, October 30, 9:20 AM UTC': a memory's days, from the one formatter. */
export { monthDay as shortDay, longStamp as longDay } from './format';

/** I-145: a row's meta line: its date, what it is, and how often it came back. */
export function rowMeta(
	m: Pick<Memory, 'created_at' | 'lesson' | 'standing' | 'asked' | 'state' | 'access_count'>
) {
	return [
		monthDay(m.created_at),
		m.lesson ? 'a lesson' : null,
		m.standing ? 'standing' : null,
		m.asked ? 'asked about' : null,
		m.state === 'dormant' ? 'gone quiet' : null,
		m.access_count ? `recalled ${m.access_count}×` : null
	].filter((x): x is string => x !== null);
}

/** I-145: how many memories a filter shows, from the summary's counts. */
export function filterCount(s: Summary | null, f: Filter): number {
	if (!s) return 0;
	if (f === 'all') return s.memories.active + s.memories.dormant;
	if (f === 'dormant') return s.memories.dormant;
	return s.memories[f] ?? 0;
}

/** The list's count: every memory, or how many of them the filter shows. */
export const countLine = (shown: number, all: number) =>
	shown === all ? plural(all, 'memory', 'memories') : `${shown} of ${all}`;

/** I-145: the life line above the readings: what it is, and where it came from or went. */
export function lifeLine(d: MemoryDetail) {
	const from = d.link_list.filter((l) => l.relation === 'distilled_into' && l.direction === 'in');
	const into = d.link_list.filter((l) => l.relation === 'distilled_into' && l.direction === 'out');
	if (d.lesson)
		return from.length ? `A lesson, kept from ${plural(from.length, 'experience')}` : 'A lesson';
	const what = d.state === 'dormant' ? 'An experience, gone quiet' : 'An experience';
	return into.length
		? `${what}, kept as ${into.length === 1 ? 'a lesson' : `${into.length} lessons`}`
		: what;
}

/** Who wrote a row: the agent, or the person when they wrote it themselves. */
export const by = (r: Authored) => r.agent || r.person;

/** Notes: what waits on a person first (an agent's note nobody answered), then newest first. */
export function waitingFirst(notes: Note[]): Note[] {
	return [...notes].sort(
		(a, b) => Number(b.waiting) - Number(a.waiting) || b.created_at.localeCompare(a.created_at)
	);
}

/** The input brain.list takes for a kind; filter and sort only for memories. */
export function listInput(kind: Kind, filter: Filter, sort: Sort, cursor: string | null) {
	return {
		kind,
		...(kind === 'memories' ? { filter, sort } : {}),
		...(cursor ? { cursor } : {})
	};
}

/** I-114: one event in the log: a memory or lesson kept, a journal entry, a note, a handoff, a
 *  belief formed or revised, or an upkeep cycle (its text is the cycle's stats). */
export type LogEvent = {
	at: string;
	kind: string;
	id: string;
	text: string;
	agent: string;
	person: string;
};
export type Question = Journal & { answer: string | null; answered_at: string | null };
export type Cycle = { id: string; at: string; stats: Record<string, unknown> };
export type Job = { job: string; enabled: boolean; spend_limit_cents: number; spent_cents: number };
export type Checks = {
	last_cycle_at: string | null;
	overdue: boolean;
	broken_pairs: number;
	links_to_forgotten: number;
	beliefs_on_forgotten: number;
	orphan_lessons: number;
	jobs_on: string[];
};

/** What an upkeep cycle did, in words: its non-zero numbers, nested ones flattened. */
export function cycleLine(stats: Record<string, unknown>): string {
	const parts = Object.entries(stats).flatMap(([k, v]) =>
		typeof v === 'number'
			? v
				? [`${k.replace(/_/g, ' ')} ${v}`]
				: []
			: v && typeof v === 'object'
				? [cycleLine(v as Record<string, unknown>)].filter(Boolean)
				: []
	);
	return parts.join(', ');
}

/** Upkeep runs every 4 hours; it is overdue after 8 without a cycle. */
export function nextUpkeep(last: string | null, now = Date.now()) {
	if (!last) return { due: null, overdue: true };
	const at = Date.parse(last);
	return { due: new Date(at + 4 * 3_600_000).toISOString(), overdue: now - at > 8 * 3_600_000 };
}

/** Whole cents as euros, e.g. 1250 -> 12.50. */
export const euros = (cents: number) => (cents / 100).toFixed(2);

/** One line on a Brain screen: a day heading, or meta and text; open names a memory to show. */
export type Row = {
	id: string;
	meta: string;
	text: string;
	head?: boolean;
	waiting?: boolean;
	open?: string;
};

/** I-114: what each screen shows, as rows, so one list draws them all. */
export function rowsOf(
	screen: Screen,
	items: unknown[],
	checks: Checks | null,
	jobs: Job[]
): Row[] {
	if (screen === 'log') {
		let today = '';
		return (items as LogEvent[]).flatMap((e) => {
			const row: Row = {
				id: e.kind + e.id,
				meta: `${clock(e.at)} · ${e.kind} · ${e.agent || e.person || 'upkeep'}`,
				text: e.kind === 'upkeep' ? cycleLine(JSON.parse(e.text)) || 'nothing to do' : e.text,
				open: e.kind === 'memory' || e.kind === 'lesson' ? e.id : undefined
			};
			const head = day(e.at) !== today;
			today = day(e.at);
			return head ? [{ id: today, meta: '', text: today, head }, row] : [row];
		});
	}
	if (screen === 'questions')
		return (items as Question[]).map((q) => ({
			id: q.id,
			meta: `${q.agent || q.person} · ${day(q.created_at)}`,
			text: q.answer ? `${q.text}\nAnswered: ${q.answer}` : q.text,
			waiting: !q.answer
		}));
	const next = nextUpkeep(checks?.last_cycle_at ?? null);
	if (screen === 'hours')
		return [
			{
				id: 'state',
				meta: next.overdue ? 'overdue' : 'on time',
				text: checks?.last_cycle_at
					? `Last upkeep ${stamp(checks.last_cycle_at)}; next due ${stamp(next.due!)} UTC`
					: 'Upkeep has not run yet',
				waiting: next.overdue
			},
			...(items as Cycle[]).map((c) => ({
				id: c.id,
				meta: stamp(c.at),
				text: cycleLine(c.stats) || 'nothing to do'
			}))
		];
	return [
		...jobs.map((j) => ({
			id: j.job,
			meta: j.job.replace('_', ' '),
			text: `${j.enabled ? 'on' : 'off'} · limit ${euros(j.spend_limit_cents)} · spent ${euros(j.spent_cents)}`
		})),
		...(checks
			? [
					{
						id: 'checks',
						meta: 'checks',
						text: `${checks.broken_pairs} broken pairs · ${checks.links_to_forgotten} links to forgotten · ${checks.beliefs_on_forgotten} beliefs on forgotten · ${checks.orphan_lessons} orphan lessons`
					}
				]
			: [])
	];
}
