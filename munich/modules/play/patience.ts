// How long the page bears with a game that costs its pictures too much. The watch in the worker only
// sees the module's own step; this one sees what its requests make the city itself do. The porter
// counts what is dear, whatever the machine; this is for what nobody has thought of, and so large
// that an honest game on a slow and crowded computer never meets it.
import { MOST } from '../door/contract';

/** Milliseconds one picture counts at most: a tab that slept pays for nothing, and neither do the
 * shaders of a game, which are made once and may take a slow machine seconds. */
const FRAME = 250;

export class Patience {
	private owed = 0;

	/** `cost` milliseconds the game took of a picture that lasted `long`; false once it is enough. */
	bears(cost: number, long: number): boolean {
		this.owed = Math.max(this.owed + Math.min(cost, FRAME) - Math.min(long, FRAME) * MOST.share, 0);
		return this.owed < MOST.owed;
	}
}
