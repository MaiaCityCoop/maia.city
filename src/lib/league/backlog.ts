// The league's backlog, from a submission to a posted film.
import type { Category } from './league';

/** Its stages, in order, as one reads them. */
export const STAGES = {
	submitted: 'Submitted',
	reviewed: 'Reviewed',
	draft: 'Draft',
	posted: 'Posted'
} as const;
export type Stage = keyof typeof STAGES;
export const ORDER = Object.keys(STAGES) as Stage[];

/** Who somebody on it is for us: a founder, or one who leads to founders. */
export const KINDS = {
	founder: 'Founders',
	investor: 'Investors',
	network: 'Networks',
	voice: 'Voices'
} as const;
export type Kind = keyof typeof KINDS;
/** One of them. */
export const kindOf = (e: Pick<Listed, 'kind'>) => KINDS[e.kind].slice(0, -1);

/** Somebody on the list, as league.nominations gives them. */
export type Listed = {
	id: string;
	startup: string | null;
	country: string | null;
	line: string | null;
	categories: Category[];
	founders: string | null;
	site: string | null;
	stage: Stage;
	kind: Kind;
	topics: string[];
	/** Whether there is a summary: a long list comes without them. */
	told: boolean;
	note: string | null;
	/** Long, in Markdown, with links to its sources. */
	summary: string | null;
	created_at: string;
	by: string | null;
	email: string | null;
};

/** The stage one before (-1) or after (1); undefined at either end. */
export const beside = (stage: Stage, step: 1 | -1): Stage | undefined =>
	ORDER[ORDER.indexOf(stage) + step];

/** What somebody is called on the list: their startup, or their own name while it has none. */
export const nameOf = (e: Pick<Listed, 'startup' | 'founders'>) => e.startup ?? e.founders ?? '';

/** A site as short as it reads: without the scheme and what follows the host. */
export const host = (site: string) => new URL(site).hostname.replace(/^www\./, '');

export type Sieve = { q?: string; kind?: Kind; good?: Category; topic?: string };
/** As it is looked for: small letters, without accents. */
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Those who are of that kind, category and topic and have every word somewhere. */
export function sift(list: Listed[], by: Sieve): Listed[] {
	const words = plain(by.q ?? '')
		.split(/\s+/)
		.filter(Boolean);
	return list.filter((e) => {
		if (by.kind && e.kind !== by.kind) return false;
		if (by.good && !e.categories.includes(by.good)) return false;
		if (by.topic && !e.topics.includes(by.topic)) return false;
		const all = plain([e.startup, e.founders, e.country, e.line, ...e.topics].join(' '));
		return words.every((w) => all.includes(w));
	});
}

/** What the list is about, the most frequent first, each with how many. */
export function topicsOf(list: Listed[]): [string, number][] {
	const many = new Map<string, number>();
	for (const t of list.flatMap((e) => e.topics)) many.set(t, (many.get(t) ?? 0) + 1);
	return [...many].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
