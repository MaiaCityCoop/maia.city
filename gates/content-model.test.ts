// I-126: a story derives posts; limits are checked at draft time; only a person approves.
import { expect, test } from 'bun:test';
import { columnOf, problems } from '../api/shared';
import { ada, useApp } from '../test/helpers/app';

const app = useApp('content');
const sam = { ...ada, id: 'u-sam', name: 'Sam', agent: false, client: null };

test('a story sits at its least advanced post; dropped posts do not count', () => {
	expect(columnOf([]).column).toBe('story');
	expect(columnOf(['posted', 'review', 'dropped'])).toEqual({
		column: 'approval',
		progress: { done: 1, total: 2 },
		failed: 0
	});
	expect(columnOf(['posted', 'posted']).progress).toEqual({ done: 2, total: 2 });
	expect(columnOf(['posted', 'draft']).column).toBe('derive');
	expect(columnOf(['failed']).failed).toBe(1);
});

test('each destination accepts its types within its limits', () => {
	expect(problems('x', 'text', { text: 'a'.repeat(280) })).toEqual([]);
	expect(problems('x', 'text', { text: 'a'.repeat(281) }).length).toBe(1);
	expect(
		problems('x', 'text', { text: `${'a'.repeat(256)} https://maia.city/${'p'.repeat(90)}` })
	).toEqual([]);
	expect(problems('x', 'article', { text: 'a' }).length).toBe(1);
	expect(problems('youtube', 'text', { text: 'a' }).length).toBe(1);
});

test('drafted by agents, approved only by a person, and an edit takes approval away', async () => {
	const { id: story } = await app.run('stories.create_story', { title: 'Day 1' });
	const long = { story, platform: 'x', type: 'text', content: { text: 'a'.repeat(300) } };
	await expect(app.run('stories.draft', long)).rejects.toThrow('bad_content');
	const { id: post } = await app.run('stories.draft', { ...long, content: { text: 'We began.' } });
	await expect(app.run('stories.approve', { post }, sam)).rejects.toThrow('wrong_state');
	await app.run('stories.submit', { post });
	await expect(app.run('stories.approve', { post })).rejects.toThrow('humans_only');
	expect(await app.run('stories.approve', { story }, sam)).toEqual({ approved: 1 });
	expect((await app.run('stories.story', { story })).column).toBe('scheduled');
	await app.run('stories.edit', { post, content: { text: 'We began today.' } });
	const after = await app.run('stories.story', { story });
	expect(after.column).toBe('derive');
	expect(after.posts[0].approved_by).toBe(null);
	await app.run('stories.drop', { post });
	expect((await app.run('stories.story', { story })).column).toBe('story');
	const traveler = { ...ada, role: 'traveler' };
	await expect(app.run('stories.stories', {}, traveler)).rejects.toThrow('forbidden');
});
