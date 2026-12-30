// The Solarpunk League: the order of its board, and what a startup may check.
import { expect, test } from 'bun:test';
import {
	CATEGORIES,
	FOUNDERS,
	founderOf,
	MOST,
	picked,
	PLATFORMS,
	ranked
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

test('a startup checks up to three categories, and may take one off again', () => {
	const three = picked(picked(picked([], 'energy'), 'water'), 'food');
	expect(three).toEqual(['energy', 'water', 'food']);
	expect(picked(three, 'homes')).toEqual(three);
	expect(picked(three, 'water')).toEqual(['energy', 'food']);
});

test('every founder has a page, likes for each platform and up to three categories', () => {
	for (const f of FOUNDERS) {
		expect(founderOf(f.id)).toBe(f);
		expect(f.likes).toHaveLength(PLATFORMS.length);
		expect(f.categories.length).toBeLessThanOrEqual(MOST);
		for (const c of f.categories) expect(CATEGORIES[c]).toBeTruthy();
	}
	expect(founderOf('nobody')).toBeUndefined();
});
