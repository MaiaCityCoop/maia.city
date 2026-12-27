// The one hint: a few plain words where the thumb is, only while there is something to do. It is a
// button too, for whoever has no keys.
import type { Hint } from '../../engine/move/change';
import { el } from '../dom';

const LOOK = `position:absolute;left:50%;bottom:max(26%,9.5rem);transform:translateX(-50%);
	display:flex;gap:.6rem;align-items:center;padding:.4rem .9rem .4rem .5rem;border-radius:.7rem;
	background:rgb(16 22 28/.62);backdrop-filter:blur(10px);transition:opacity .25s;font-size:1.05rem`;
const KEY = `display:grid;place-content:center;min-width:1.7rem;height:1.7rem;border-radius:.4rem;
	background:rgb(255 255 255/.92);color:#16202a;font-weight:600;font-size:.95rem`;

/** What the hint says. Short, and about the thing in front of one, not about keys. */
export function words({ does, kind, line, to, stop }: Hint): string {
	const name = kind === 'bus' ? `bus ${line}` : kind === 'tram' ? `tram ${line}` : `the ${line}`;
	switch (does) {
		case 'fly':
			return 'Let the drone go';
		case 'land':
			return 'Come down here';
		case 'board':
			return to ? `Get on ${name} to ${to}` : `Get on ${name}`;
		case 'leave':
			return stop ? `Get off at ${stop}` : 'Get off';
		case 'sit':
			return 'Sit by the window';
		case 'stand':
			return 'Stand up';
		case 'drive':
			return 'Take the wheel';
		case 'cycle':
			return 'Ride';
		case 'out':
			return 'Get out';
		default:
			return '';
	}
}

export class HintButton {
	readonly button = el('button', { type: 'button' });
	private readonly text = el('span');
	private said = '';

	/** `behind` is the picture: turning the wheel over the hint zooms as everywhere else. */
	constructor(press: () => void, behind: HTMLElement) {
		this.button.style.cssText = `${LOOK};opacity:0;pointer-events:none`;
		const key = el('kbd', { textContent: 'F' });
		key.style.cssText = KEY;
		this.button.append(key, this.text);
		this.button.setAttribute('aria-live', 'polite');
		this.button.tabIndex = -1;
		this.button.onclick = press;
		const wheel = (e: WheelEvent) => {
			e.preventDefault();
			behind.dispatchEvent(new WheelEvent('wheel', e));
		};
		this.button.addEventListener('wheel', wheel, { passive: false });
	}

	show(hint: Hint): void {
		const text = words(hint);
		if (text === this.said) return;
		this.said = text;
		// The old words stay while they fade.
		if (text) this.text.textContent = text;
		this.button.style.opacity = text ? '1' : '0';
		this.button.style.pointerEvents = text ? 'auto' : 'none';
		this.button.tabIndex = text ? 0 : -1;
	}
}
