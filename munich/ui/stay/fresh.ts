// A tab that stays open longer than its release. The host has other files by then, and what this page
// has not fetched yet it never will: far houses stay where near ones should come. That is no hole,
// so nobody is disturbed. A fresh page opens at the same spot, once, when nobody is on the move or
// when somebody comes back to the tab.
import { renew } from './again';

/** Seconds without a step or a look round after which nobody is disturbed. */
const RESTS = 20;

export class Fresh {
	private asked = false;
	private returned = false;

	constructor(private readonly anew: () => boolean = () => renew('files')) {}

	/** Somebody looks at the tab again. */
	returns(): void {
		this.returned = true;
	}

	/** To be told now and then whether files are gone, and for how long nobody has moved. */
	look(lost: boolean, rests: number): void {
		const back = this.returned;
		this.returned = false;
		if (!lost || this.asked || (rests < RESTS && !back)) return;
		this.asked = true;
		this.anew();
	}
}
