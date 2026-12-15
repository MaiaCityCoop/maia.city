// G (I-127) The Stories view (named so in I-139): a story board with progress bars and approval. Decided with Samuel
// on I-125: an admin-only view, 'Stories' since I-139, runs STORIES in the columns Story, Derive, Approval,
// Scheduled, Publishing, Posted; a story sits in the column of its least advanced post with a
// line for how many of its posts are past that step, and failures show on the card. A story's page
// lists its posts with a preview, platform and type, state, planned time, link and failure. The
// only thing a person does there is approve: one post, or all posts waiting for approval, with
// buttons and no input fields. It reads stories.stories and stories.story (I-126's contract),
// loads as its own chunk when opened, and fits a phone like the intent board.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ada, useBrain } from '../test/helpers/brain';
import * as v from '../src/lib/stories-view';
import { COLUMNS } from '../api/shared';

const root = new URL('../', import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const markup = (src: string) => src.slice(src.indexOf('</script>'), src.indexOf('<style>'));
const style = (src: string) => src.slice(src.indexOf('<style>'));

const { run } = useBrain('content-board');
const person = { ...ada, id: 'u-sam', name: 'Sam', agent: false, client: undefined };

test('the board has the six columns in order, each named', () => {
	expect([...COLUMNS]).toEqual([
		'story',
		'derive',
		'approval',
		'scheduled',
		'publishing',
		'posted'
	]);
	expect(COLUMNS.map((c) => v.COLUMN_LABEL[c])).toEqual([
		'Story',
		'Derive',
		'Approval',
		'Scheduled',
		'Publishing',
		'Posted'
	]);
});

test('a story card sits in its column with a line for its posts past that step', async () => {
	const { id } = await run('stories.create_story', { title: 'Day 1: this happened' });
	const draft = (text: string) =>
		run('stories.draft', { story: id, platform: 'x', type: 'text', content: { text } });
	const a = await draft('First take');
	const b = await draft('Second take');
	await run('stories.submit', { post: b.id });

	const { stories } = await run('stories.stories', {}, person);
	const cols = v.byColumn(stories);
	expect(Object.keys(cols)).toEqual([...COLUMNS]);
	const card = cols.derive.find((s: v.StoryCard) => s.id === id)!;
	expect(card.progress).toEqual({ done: 1, total: 2 });
	expect(v.line(card)).toBe(0.5);
	expect(v.line({ ...card, progress: { done: 0, total: 0 } })).toBe(0);
	expect(v.failures({ ...card, failed: 2 })).toBe('2 failed');
	expect(v.failures(card)).toBe('');

	// The story's page: what each post would say, and which posts wait for a person.
	await run('stories.submit', { post: a.id });
	const story = await run('stories.story', { story: id }, person);
	expect(story.posts.map(v.preview).sort()).toEqual(['First take', 'Second take']);
	expect(v.waiting(story.posts).length).toBe(2);
	expect(await run('stories.approve', { story: id }, person)).toEqual({ approved: 2 });
	const after = await run('stories.story', { story: id }, person);
	expect(v.waiting(after.posts)).toEqual([]);
	expect(after.column).toBe('scheduled');
});

test('a preview shows a thread, a title and media plainly', () => {
	const post = (content: object) => ({ content }) as v.Post;
	expect(v.preview(post({ parts: ['One', 'Two', 'Three'] }))).toBe('One (+2 more parts)');
	expect(v.preview(post({ title: 'A video', text: 'About it' }))).toBe('A video');
	expect(v.preview(post({ media: [{ kind: 'image', alt: 'A cat' }] }))).toBe('Image: A cat');
	expect(v.preview(post({}))).toBe('(empty)');
});

test('the route keeps the open story in the URL', () => {
	expect(v.readStoriesRoute('?v=stories&c=abc')).toEqual({ story: 'abc' });
	expect(v.readStoriesRoute('?v=stories')).toEqual({ story: null });
	const page = read('src/routes/+page.svelte');
	expect(page).toMatch(/'stories'/);
	// I-154: no tab bar; the Stories tile opens ?v=stories and an open story keeps ?c=.
	expect(markup(page)).toMatch(/onStory=\{\(c\) => go\(\{ v: 'stories', c \}\)\}/);
});

test('the view reads two ops and writes only approve, by buttons, no input fields', () => {
	const files = ['src/lib/StoriesView.svelte', 'src/lib/StoryPage.svelte'].map(read);
	const ops = files.flatMap((f) => [...f.matchAll(/op<[^>]*>\(\s*'([a-z_.]+)'/g)].map((m) => m[1]));
	expect([...new Set(ops)].sort()).toEqual(['stories.approve', 'stories.stories', 'stories.story']);
	for (const f of files) expect(f).not.toMatch(/<(input|textarea|select)\b|contenteditable/);
	const story = markup(files[1]);
	expect(story).toMatch(/<button[^>]*onclick=\{\(\) => approve\(\{ post: p\.id \}\)\}/);
	expect(story).toMatch(/<button[^>]*onclick=\{\(\) => approve\(\{ story: id \}\)\}/);
	expect(markup(files[0])).toMatch(/<ProgressBar[^>]*value=\{v\.line\(/);
});

test('the view is fetched only when opened and fits a phone like the intent board', () => {
	const page = read('src/routes/+page.svelte');
	expect(page).toMatch(/import\('#lib\/StoriesView\.svelte'\)/);
	expect(page).not.toMatch(/import \w+ from '#lib\/StoriesView\.svelte'/);
	const board = style(read('src/lib/StoriesView.svelte'));
	expect(board).toMatch(
		/@media \(max-width: 760px\)[\s\S]*grid-template-columns: repeat\(6, 85vw\)/
	);
	expect(board).toMatch(/scroll-snap-type: x mandatory/);
	expect(read('e2e/app.spec.ts')).toContain("await noSideways('Stories');");
});
