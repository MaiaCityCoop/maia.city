// A card over the picture: one sentence and, where there is one, a way on.
import { el } from '../dom';
import { type Ending, type Said, said } from './words';

export type Way = NonNullable<Said['ways']>[number];
const LABELS: Record<Way, string> = {
	lite: 'Open the light version',
	again: 'Open it again',
	bare: 'Open the smallest city',
	anew: 'Try again'
};

export class Notice {
	readonly card = el('section', { className: 'munich-notice', hidden: true });
	private readonly line = el('p');
	private readonly row = el('div', { className: 'munich-choices' });
	/** What only whoever builds the city can read something from. */
	private readonly small = el('small', { hidden: true });

	/** `go` follows a way; one that leads nowhere new is left out. */
	constructor(private readonly go: Partial<Record<Way, () => void>>) {
		this.card.setAttribute('role', 'alert');
		this.card.append(this.line, this.row, this.small);
	}

	say(ending: Ending, small = ''): void {
		const { line, ways = [] }: Said = said[ending];
		const buttons = ways.flatMap((way) => {
			const onclick = this.go[way];
			return onclick ? [el('button', { type: 'button', textContent: LABELS[way], onclick })] : [];
		});
		this.line.textContent = line;
		this.row.replaceChildren(...buttons);
		this.small.textContent = small;
		this.small.hidden = !small;
		this.card.hidden = false;
	}

	hide(): void {
		this.card.hidden = true;
	}
}
