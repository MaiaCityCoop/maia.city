// The quiet line: what of the city is still on its way. It lies at the edge of the picture and never
// on it, asks for nothing, and goes when there is nothing left to say.
import { el } from './dom';

export class Coming {
	readonly line = el('p', { className: 'munich-coming', textContent: 'Unfolding the map' });

	constructor() {
		this.line.setAttribute('role', 'status');
	}

	/** Names what comes next. */
	says(what: string): void {
		this.line.textContent = `Still coming: ${what}`;
	}
	/** The net is away or slow: nobody has to do anything about it. */
	waits(): void {
		this.line.textContent = 'The net is slow. The city goes on by itself once it is back';
	}
	over(): void {
		this.line.remove();
	}
}
