// The two plain ways of the zoom for whoever does not know the pinch: up to the skyline, and down
// into the street in the middle of the picture. Each is there while it leads somewhere.
import type { Mover } from '../../engine/move/mover';
import { WALK } from '../../engine/zoom';
import { el, onPress } from '../dom';

/** From this height on one is up there already. */
const UP = 0.58;

export class Ways {
	readonly box = el('div', { className: 'munich-ways' });
	private readonly up = way('Skyline', 'up', 'Up to the skyline');
	private readonly down = way('Street', 'down', 'Down to the street');

	constructor(rise: () => void, land: () => void) {
		onPress(this.up, rise);
		onPress(this.down, land);
		this.box.append(this.up, this.down);
	}

	show(m: Mover): void {
		const over = m.way === 'foot' && m.view.zoom >= WALK;
		const goes = m.flight ? (m.flight.down ? 'down' : 'up') : '';
		there(this.up, goes !== 'up' && (!over || m.aim < UP));
		there(this.down, goes !== 'down' && over && m.aim >= WALK);
	}
}

function way(textContent: string, to: 'up' | 'down', says: string): HTMLButtonElement {
	const b = el('button', { type: 'button', className: to, textContent });
	b.setAttribute('aria-label', says);
	return b;
}

function there(b: HTMLButtonElement, is: boolean): void {
	if (b.classList.contains('there') === is) return;
	b.classList.toggle('there', is);
	b.disabled = !is;
}
