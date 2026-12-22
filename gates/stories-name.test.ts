// G (I-139) The app is called Stories, and every view in the nav has its Dashboard card. Samuel
// 2026-12-08: "Not content". Wherever a person or agent sees it, the stories app is 'Stories': the
// nav, the back button, the Dashboard card, the route (?v=stories; an old ?v=content link still
// lands there) and the MCP operations (stories.*; I-386: the content.* aliases, kept for a
// release after the rename, are gone). The Dashboard has a card for every view the nav
// offers, so a new view cannot ship without one; the Stories card counts stories by column and the
// posts that are live.
// I-143: #325 landed as a merge commit, so this gate never activated; it is proposed again and
// lands through the pipeline with its own squash-merged PR.
// I-154: the tab bar is gone; the apps are listed once in src/lib/apps.ts, and the Dashboard draws
// its tiles from that list, so 'the nav' here is that registry; a tile has one count line.
// I-158: a card shows its group and one line from the registry.
import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ada, useApp } from '../test/helpers/app';
import { APPS } from '../src/lib/apps';
import { BACK } from '../src/lib/back';
import { COLUMNS } from '../api/shared';
import { readStoriesRoute } from '../src/lib/stories-view';
import { canonicalView } from '../src/lib/views';

const root = new URL('../', import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const markup = (src: string) =>
	src.includes('</script>')
		? src.slice(src.indexOf('</script>'), src.indexOf('<style>') >>> 0)
		: src;
const CONTENT = /\bContent\b/;

const { run } = useApp('stories-name');
const person = { ...ada, id: 'u-sam', name: 'Sam', agent: false, client: undefined };

/** The apps the Dashboard offers, and their titles (I-154: the registry replaced the tab bar). */
function navViews() {
	return APPS.map((a) => ({ view: a.view as string, label: a.title }));
}

test('every app has its Dashboard card', () => {
	const views = navViews();
	expect(views.length).toBeGreaterThanOrEqual(6);
	const dashboard = markup(read('src/lib/Dashboard.svelte'));
	expect(dashboard).toMatch(/\{#each apps as app \(app\.view\)\}/);
	expect(dashboard).toMatch(/onclick=\{\(\) => onGo\(app\.view\)\}/);
	expect(dashboard).toMatch(/aria-label="Open \{app\.title\.toLowerCase\(\)\}"/);
	expect(dashboard).toMatch(/<span class="title">\{app\.title\}<\/span>/);
});

test('the app is Stories in the registry, the back button, the card and the route', () => {
	expect(navViews()).toContainEqual({ view: 'stories', label: 'Stories' });
	for (const { label } of navViews()) expect(label).not.toMatch(CONTENT);
	for (const a of APPS) expect(`${a.group} ${a.line}`).not.toMatch(CONTENT);
	expect(BACK).toHaveProperty('stories', 'Back to Stories');
	for (const label of Object.values(BACK)) expect(label).not.toMatch(CONTENT);
	// The route, and an old link to the Content view, which lands on Stories.
	expect(readStoriesRoute('?v=stories&c=abc')).toEqual({ story: 'abc' });
	expect(readStoriesRoute('?v=content&c=abc')).toEqual({ story: 'abc' });
	expect(canonicalView('content')).toBe('stories');
	expect(canonicalView('stories')).toBe('stories');
	expect(canonicalView('inbox')).toBe('inbox');
});

test('no view shows the word Content to a person', () => {
	const files = readdirSync(join(root, 'src/lib'))
		.filter((f) => f.endsWith('.svelte'))
		.map((f) => `src/lib/${f}`)
		.concat('src/routes/+page.svelte');
	for (const f of files) {
		const m = markup(read(f)).replace(/<!--[\s\S]*?-->/g, '');
		const shown = [
			...[...m.matchAll(/>([^<>{}]*)</g)].map((x) => x[1]),
			...[...m.matchAll(/(?:aria-label|title|placeholder)="([^"]*)"/g)].map((x) => x[1])
		];
		for (const text of shown) expect(text, `${f} shows "${text.trim()}"`).not.toMatch(CONTENT);
	}
});

test('the MCP operations are stories.*, under one name each', async () => {
	const { ops } = await import('../api/ops');
	const stories = ops.filter((o) => o.name.startsWith('stories.'));
	const names = stories.map((o) => o.name).sort();
	for (const n of ['stories.stories', 'stories.story', 'stories.draft', 'stories.approve'])
		expect(names).toContain(n);
	for (const n of ['stories.publish', 'stories.reschedule', 'stories.cancel', 'stories.reconcile'])
		expect(names).toContain(n);
	for (const op of stories) expect(op.description, op.name).not.toMatch(CONTENT);
	expect(ops.filter((o) => o.name.startsWith('content.'))).toEqual([]);
	await expect(run('content.stories', {}, person)).rejects.toThrow();
	await run('stories.create_story', { title: 'Through the one name' });
	await run('stories.create_story', { title: 'And again' });
	const viaNew = await run('stories.stories', {}, person);
	expect(viaNew.stories.map((s: { title: string }) => s.title).sort()).toEqual([
		'And again',
		'Through the one name'
	]);
});

test('the Stories card counts stories by column and the posts that are live', async () => {
	const { id: story } = await run('stories.create_story', { title: 'A day' });
	const { id: post } = await run('stories.draft', {
		story,
		platform: 'x',
		type: 'text',
		content: { text: 'One take' }
	});
	await run('stories.submit', { post });
	const s = await run('dashboard.summary', {}, person);
	expect(Object.keys(s.stories.columns)).toEqual([...COLUMNS]);
	// Two stories without posts (the one-name test) and this one in Approval.
	expect(s.stories.columns.story).toBe(2);
	expect(s.stories.columns.approval).toBe(1);
	expect(s.stories.posted).toBe(0);
	// I-154: the tile is compact: one count line, the stories over all columns and the live posts.
	const tile = read('src/lib/Dashboard.svelte');
	expect(tile).toMatch(/sum\(s\.stories\.columns\)/);
	expect(tile).toMatch(/s\.stories\.posted/);
});
