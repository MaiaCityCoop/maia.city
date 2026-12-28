// Has the models of measured people made beside the page. Where no worker may run, its script is
// missing or it hangs, nothing is lost: pieces.ts makes whatever it does not find laid down.
import { Folded } from './people/folded';
import { lay } from './people/made';
import type { PeopleFile } from './people/measured/file';
import type { Word } from './maker';

/** Milliseconds the city waits for its people. It builds nobody meanwhile, so a script that never
 * answers would leave it without people for good. */
export const PATIENCE = 60_000;

/** Kept when the city's wardrobe is complete, or when it is clear that nothing will come. */
export function makeAside(file: PeopleFile, patience = PATIENCE): Promise<void> {
	return new Promise<void>((done, fail) => {
		// Bundlers look for exactly these words; page/build.ts puts its own address in their place.
		const worker = new Worker(new URL('./maker.ts', import.meta.url), { type: 'module' });
		const end = (why: string) => {
			clearTimeout(late);
			worker.terminate();
			fail(new Error(why));
		};
		const late = setTimeout(() => end('it took too long'), patience);
		worker.onerror = (e) => end(e.message || 'its script did not come');
		worker.onmessage = ({ data }: MessageEvent<Word>) => {
			if (data === 'dressed') {
				clearTimeout(late);
				done();
			} else if (data === 'done') worker.terminate();
			else lay(data[0], Folded.again(data[1]));
		};
		worker.postMessage(file);
	}).catch((error) => console.warn('people are made on the page:', error));
}
