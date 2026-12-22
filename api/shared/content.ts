// The Content app's one model, shared by the ops and the view. A story derives posts; a
// post is one platform, one type, its own content. What a destination accepts is declared here
// and checked when a post is drafted.

export const TYPES = [
	'text',
	'thread',
	'image',
	'carousel',
	'video',
	'short',
	'story',
	'article',
	'poll'
] as const;
export type PostType = (typeof TYPES)[number];

export type Media = { kind: 'image' | 'video'; url?: string; blob?: string; alt?: string };
export type PostContent = {
	text?: string;
	title?: string;
	parts?: string[];
	media?: Media[];
	poll?: { options: string[]; minutes: number };
};

type Range = [number, number];
export type Limits = {
	/** Characters of the text, or of each part; a URL counts 23. */
	chars: number;
	title?: number;
	parts?: Range;
	images?: Range;
	videos?: Range;
	options?: Range;
};

export const DESTINATIONS: Record<
	string,
	{ label: string; accepts: Partial<Record<PostType, Limits>> }
> = {
	x: {
		label: 'X',
		accepts: {
			text: { chars: 280 },
			thread: { chars: 280, parts: [2, 25] },
			image: { chars: 280, images: [1, 4] },
			video: { chars: 280, videos: [1, 1] },
			poll: { chars: 280, options: [2, 4] }
		}
	},
	youtube: {
		label: 'YouTube',
		accepts: {
			video: { chars: 5000, title: 100, videos: [1, 1] },
			short: { chars: 5000, title: 100, videos: [1, 1] }
		}
	}
};

const length = (text: string) => [...text.replace(/https?:\/\/\S+/g, 'x'.repeat(23))].length;

function countProblem(what: string, n: number, range: Range | undefined): string[] {
	const [min, max] = range ?? [0, 0];
	if (n >= min && n <= max) return [];
	if (!max) return [`no ${what} for this type`];
	return [`${what}: ${min} to ${max}, not ${n}`];
}

/** Why this content cannot be posted there as this type; empty when it can. */
export function problems(platform: string, type: PostType, c: PostContent): string[] {
	const limits = DESTINATIONS[platform]?.accepts[type];
	if (!limits) return [`${platform} does not take ${type} posts`];
	const texts = type === 'thread' ? (c.parts ?? []) : [c.text ?? ''];
	const media = c.media ?? [];
	const found = [
		...countProblem('parts', c.parts?.length ?? 0, limits.parts),
		...countProblem('images', media.filter((m) => m.kind === 'image').length, limits.images),
		...countProblem('videos', media.filter((m) => m.kind === 'video').length, limits.videos),
		...countProblem('poll options', c.poll?.options.length ?? 0, limits.options)
	];
	const long = texts.find((t) => length(t) > limits.chars);
	if (long) found.push(`text: at most ${limits.chars} characters, not ${length(long)}`);
	// A text post needs words; a post with media may go without.
	if (!media.length && texts.some((t) => !t.trim())) found.push('text is empty');
	if (limits.title && !c.title?.trim()) found.push('title is missing');
	if (limits.title && length(c.title ?? '') > limits.title)
		found.push(`title: at most ${limits.title} characters`);
	if (media.some((m) => !m.url === !m.blob)) found.push('media: give a url or a blob, one of them');
	return found;
}

export const STATES = [
	'draft',
	'review',
	'approved',
	'scheduled',
	'publishing',
	'posted',
	'failed',
	'dropped'
] as const;
export type PostState = (typeof STATES)[number];

export const COLUMNS = [
	'story',
	'derive',
	'approval',
	'scheduled',
	'publishing',
	'posted'
] as const;
export type Column = (typeof COLUMNS)[number];

const AT: Record<Exclude<PostState, 'dropped'>, Column> = {
	draft: 'derive',
	review: 'approval',
	approved: 'scheduled',
	scheduled: 'scheduled',
	publishing: 'publishing',
	failed: 'publishing',
	posted: 'posted'
};

/**
 * A story sits in the column of its least advanced post; done counts the posts already past it.
 * Dropped posts do not count.
 */
export function columnOf(states: PostState[]) {
	const live = states.filter((s) => s !== 'dropped').map((s) => COLUMNS.indexOf(AT[s]));
	const at = live.length ? Math.min(...live) : 0;
	const column = COLUMNS[at]!;
	const past = column === 'posted' ? live.length : live.filter((i) => i > at).length;
	return {
		column,
		progress: { done: past, total: live.length },
		failed: states.filter((s) => s === 'failed').length
	};
}
