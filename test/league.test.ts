// The Solarpunk League: the order of its board, and what a startup may check.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import {
	CATEGORIES,
	FOOTNOTE,
	FOUNDERS,
	founderOf,
	fromOf,
	footnote,
	MOST,
	picked,
	PLATFORMS,
	ranked,
	SHORTS,
	shorts,
	votesIn
} from '../src/lib/league/league';

test('the board: most likes of all platforms first, each with its share of the first', () => {
	const [a, b] = FOUNDERS;
	const board = ranked([
		{ ...a, likes: [1, 1, 1, 1, 1] },
		{ ...b, likes: [0, 0, 10, 0, 0] }
	]);
	expect(board.map((e) => [e.founder.id, e.place, e.votes, e.share])).toEqual([
		[b.id, 1, 10, 1],
		[a.id, 2, 5, 0.5]
	]);
	expect(ranked([])).toEqual([]);
});

test('live shows no sample numbers: only the first nominees, until the likes are real', () => {
	expect(['live', 'next', 'localhost'].map(votesIn)).toEqual([false, true, true]);
	// Whatever shows a place or likes asks first whether there is a vote.
	for (const file of [
		'Board',
		'FounderPage',
		'Film',
		'Header',
		'FrontCover',
		'Movement',
		'Ranking'
	]) {
		const text = readFileSync(`src/lib/league/${file}.svelte`, 'utf8');
		expect(text).toContain("import { OPEN } from './open'");
	}
});

test('the front page turns like a magazine: after each picture a calm page in a brand colour', () => {
	const page = readFileSync('src/lib/league/League.svelte', 'utf8');
	const order = [...page.matchAll(/<(Stage|Movement|Ranking)\b/g)].map(([, name]) => name);
	expect(order).toEqual(['Stage', 'Movement', 'Stage', 'Ranking', 'Stage']);
	for (const [name, tone] of [
		['Movement', 'light'],
		['Ranking', 'dark']
	])
		expect(readFileSync(`src/lib/league/${name}.svelte`, 'utf8')).toContain(
			`<Spread tone="${tone}"`
		);
	// Nobody has voted on live: the page may promise the vote there, never claim it.
	for (const name of ['FrontCover', 'Ranking'])
		expect(readFileSync(`src/lib/league/${name}.svelte`, 'utf8')).toMatch(/OPEN\s*\?/);
});

test('the footer says how the ranking comes about, and that no founder endorses it', () => {
	expect(footnote(true)).toBe(`Ranked by community vote. ${FOOTNOTE}`);
	// Nothing is ranked before there is a vote.
	expect(footnote(false)).toBe(FOOTNOTE);
	for (const page of ['League', 'FounderPage']) {
		expect(readFileSync(`src/lib/league/${page}.svelte`, 'utf8')).toContain('<Footer');
	}
	for (const f of FOUNDERS) {
		expect(f.sources.length).toBeGreaterThanOrEqual(2);
		for (const [name, url] of f.sources)
			expect([!!name, new URL(url).protocol]).toEqual([true, 'https:']);
	}
});

test('Omar Yaghi stands under the full name and Amman, and for no company', () => {
	const omar = founderOf('sky');
	expect([omar?.short, omar?.startup, omar && fromOf(omar)]).toEqual([
		'Omar Yaghi',
		undefined,
		'Amman, Jordan'
	]);
	expect(FOUNDERS.map(fromOf)).toContain('Solar Foods, Finland');
});

test('a startup checks up to three categories, and may take one off again', () => {
	const three = picked(picked(picked([], 'energy'), 'water'), 'food');
	expect(three).toEqual(['energy', 'water', 'food']);
	expect(picked(three, 'homes')).toEqual(three);
	expect(picked(three, 'water')).toEqual(['energy', 'food']);
});

test('every founder has a page, likes for each platform and up to three categories', () => {
	for (const f of FOUNDERS) {
		expect(founderOf(f.id)).toBe(f);
		// The board says what they made, and does not repeat the cover's title.
		expect(f.what.split(' ').length).toBeLessThanOrEqual(12);
		expect(f.what).not.toContain(f.title);
		expect(f.likes).toHaveLength(PLATFORMS.length);
		expect(f.categories.length).toBeLessThanOrEqual(MOST);
		for (const c of f.categories) expect(CATEGORIES[c]).toBeTruthy();
	}
	expect(founderOf('nobody')).toBeUndefined();
});

test('the shorts to watch next: at most four, the most liked first, never the one on the page', () => {
	const many = [...FOUNDERS, ...FOUNDERS.map((f) => ({ ...f, id: `${f.id}-2`, likes: [1] }))];
	expect(SHORTS).toBe(4);
	expect(shorts(many)).toHaveLength(4);
	expect(shorts(many).map((f) => f.id)).toEqual(ranked(FOUNDERS).map((e) => e.founder.id));
	expect(shorts(many, 'air')).toHaveLength(4);
	expect(shorts(many, 'air').map((f) => f.id)).not.toContain('air');
	expect(shorts(FOUNDERS, 'air')).toHaveLength(3);
});
