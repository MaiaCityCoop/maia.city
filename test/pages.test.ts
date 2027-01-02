// A page that lists everything asks until a short page comes back: with more than one page of documents
// the Playground once found no worlds, which come last.
import { expect, test } from 'bun:test';
import { MOST, everyPage } from '../src/lib/pages';

test('every page is read, and no more than there are', async () => {
	const all = Array.from({ length: MOST * 2 + 8 }, (_, i) => i);
	const asked: (string | undefined)[] = [];
	const ask = async ({ limit, cursor }: { limit: number; cursor?: string }) => {
		asked.push(cursor);
		return all.slice(Number(cursor ?? 0), Number(cursor ?? 0) + limit);
	};
	expect(await everyPage(ask)).toEqual(all);
	expect(asked).toEqual(['0', String(MOST), String(MOST * 2)]);
	expect(await everyPage(async () => [1])).toEqual([1]);
});
