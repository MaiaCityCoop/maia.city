// What the Stories view shows, apart from how it is drawn. The board and a story's page
// read content.stories and content.story; the types and columns come from
// content.ts, so nothing here decides where a story sits.
import { COLUMNS, type PostContent, type PostState } from '../../api/shared';

export type Column = (typeof COLUMNS)[number];
export type Post = {
	id: string;
	platform: string;
	type: string;
	content: PostContent;
	state: PostState;
	scheduled_at: string | null;
	approved_by: string | null;
	approved_at: string | null;
	url: string | null;
	error: string | null;
	updated_at: string;
};
export type StoryCard = {
	id: string;
	title: string;
	body: string;
	column: Column;
	progress: { done: number; total: number };
	failed: number;
	updated_at: string;
	posts: Post[];
};

export const COLUMN_LABEL: Record<Column, string> = {
	story: 'Story',
	derive: 'Derive',
	approval: 'Approval',
	scheduled: 'Scheduled',
	publishing: 'Publishing',
	posted: 'Posted'
};
export const COLUMN_HINT: Record<Column, string> = {
	story: 'Told, but no posts derived yet.',
	derive: 'Posts being drafted by an agent.',
	approval: 'Posts waiting for a person to approve them.',
	scheduled: 'Approved posts waiting for their time.',
	publishing: 'Being published, or failed while publishing.',
	posted: 'Every post is out.'
};
export const STATE_LABEL: Record<PostState, string> = {
	draft: 'Draft',
	review: 'Waiting for approval',
	approved: 'Approved',
	scheduled: 'Scheduled',
	publishing: 'Publishing',
	posted: 'Posted',
	failed: 'Failed',
	dropped: 'Dropped'
};

/** The stories of each column, in the board's order, newest first as the op gives them. */
export function byColumn(stories: StoryCard[]): Record<Column, StoryCard[]> {
	const cols = Object.fromEntries(COLUMNS.map((c) => [c, [] as StoryCard[]]));
	for (const s of stories) cols[s.column]?.push(s);
	return cols as Record<Column, StoryCard[]>;
}

/** The card's line: how many of its posts are past its column, 0..1. */
export const line = (s: Pick<StoryCard, 'progress'>) =>
	s.progress.total ? s.progress.done / s.progress.total : 0;

/** How many posts the story counts (dropped ones do not). */
export const postCount = (s: Pick<StoryCard, 'progress'>) =>
	`${s.progress.total} post${s.progress.total === 1 ? '' : 's'}`;

/** The card's failure note, empty when nothing failed. */
export const failures = (s: Pick<StoryCard, 'failed'>) => (s.failed ? `${s.failed} failed` : '');

/** The posts a person can approve now. */
export const waiting = (posts: Post[]) => posts.filter((p) => p.state === 'review');

/** One line of what the post would say: its title, text, first part or media. */
export function preview(p: Pick<Post, 'content'>): string {
	const c = p.content;
	if (c.title) return c.title;
	if (c.text) return c.text;
	if (c.parts?.length) {
		const more = c.parts.length - 1;
		return more ? `${c.parts[0]} (+${more} more part${more > 1 ? 's' : ''})` : c.parts[0];
	}
	const m = c.media?.[0];
	if (m) return `${m.kind === 'video' ? 'Video' : 'Image'}${m.alt ? `: ${m.alt}` : ''}`;
	return '(empty)';
}
