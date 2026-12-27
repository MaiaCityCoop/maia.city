// The one line where the thumb is, only while there is something to do. It is a button too, for
// whoever has no keys.
import { el, onPress } from '../dom';
import { idle, type Told, words } from './words';

export class HintButton {
	readonly button = el('button', { type: 'button', className: 'munich-hint' });
	private readonly text = el('span');
	private readonly key = el('kbd', { textContent: 'F' });
	private said = '';

	/** `behind` is the picture: turning the wheel over the hint zooms as everywhere else. */
	constructor(press: () => void, behind: HTMLElement) {
		const { button } = this;
		button.append(this.key, this.text);
		button.setAttribute('aria-live', 'polite');
		button.tabIndex = -1;
		onPress(button, press);
		const wheel = (e: WheelEvent) => {
			e.preventDefault();
			behind.dispatchEvent(new WheelEvent('wheel', e));
		};
		button.addEventListener('wheel', wheel, { passive: false });
	}

	show(told: Told): void {
		const text = words(told);
		if (text === this.said) return;
		this.said = text;
		// The old words stay while they fade.
		if (text) {
			this.text.textContent = text;
			this.key.hidden = idle(told);
		}
		this.button.classList.toggle('there', !!text);
		this.button.classList.toggle('idle', idle(told));
		this.button.tabIndex = text ? 0 : -1;
	}
}
