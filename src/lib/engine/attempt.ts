// Work that may need more memory than a phone gives a page. A browser then ends the page without a
// word and loads it again, which would end it again; so a mark is left before the work, and a page
// that finds one says what happened instead of trying at once. The next load tries again.
const MARK = 'engine-compiling';

type Marks = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export async function attempt<T>(marks: Marks, page: EventTarget, work: () => Promise<T>) {
	const died = marks.getItem(MARK);
	marks.removeItem(MARK);
	if (died)
		throw new Error(
			'This browser ran out of memory while it compiled, and closed the page. Open it once on a computer: the result is kept, and then it plays here too. Or reload to try again.'
		);
	const clear = () => marks.removeItem(MARK);
	marks.setItem(MARK, '1');
	// Whoever leaves the page while it works has not run out of memory.
	page.addEventListener('pagehide', clear);
	try {
		return await work();
	} finally {
		page.removeEventListener('pagehide', clear);
		clear();
	}
}
