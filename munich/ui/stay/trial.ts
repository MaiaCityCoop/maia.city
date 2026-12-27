// A phone that is asked for more than it can hold does not complain: the browser closes the page
// and opens it again, and with the same choice it closes again, for ever. So a finer picture on a
// phone is on trial. It leaves a mark while it opens; a mark that is still there the next time means
// that nobody lived to take it away, and the city opens light again.
import type { Asked } from '../../engine/governor';

const KEY = 'munich.trial';
/** Milliseconds a finer city has to stand before it is trusted. */
export const TRUSTED = 20_000;

/** What a phone opens with, given what was asked for; says whether the last try ended badly. */
export function tried(kept: Storage | undefined, asked: Asked): { picked: Asked; fell: boolean } {
	try {
		const fell = !!kept?.getItem(KEY) && asked !== 'auto' && asked !== 'lite';
		kept?.removeItem(KEY);
		return fell ? { picked: 'auto', fell } : { picked: asked, fell };
	} catch {
		return { picked: asked, fell: false };
	}
}

/** Leaves the mark for a finer picture; the function that is returned takes it away. Whoever goes
 * on to another page has not fallen over either. */
export function onTrial(kept: Storage | undefined, picked: Asked, page: EventTarget): () => void {
	if (picked === 'auto' || picked === 'lite') return () => {};
	const over = () => {
		page.removeEventListener('pagehide', over);
		try {
			kept?.removeItem(KEY);
		} catch {
			// A browser that keeps nothing has no mark to take away.
		}
	};
	try {
		kept?.setItem(KEY, picked);
	} catch {
		return () => {};
	}
	page.addEventListener('pagehide', over);
	return over;
}
