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
