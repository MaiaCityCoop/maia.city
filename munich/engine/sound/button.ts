// The one button a page needs. It says what is true: that a tap is still needed, that there is sound,
// or that there is none; and it wakes the sound itself, for a click is what browsers wait for.
import { BUTTON, type Sound } from './index';

export function soundButton(sound: Sound): HTMLButtonElement {
	const button = document.createElement('button');
	button.type = 'button';
	button.className = BUTTON;
	button.setAttribute('aria-label', 'Sound of the city');
	const show = () => {
		const heard = sound.on && sound.running;
		button.textContent = heard ? 'Sound on' : sound.on ? 'Tap for sound' : 'Sound off';
		button.setAttribute('aria-pressed', String(heard));
		button.hidden = !sound.able;
	};
	button.onclick = async () => {
		// The first tap on a silent page means yes, whatever was meant to be on already.
		if (!sound.on || sound.running) sound.on = !sound.on;
		show();
		if (sound.on) await sound.wake();
		show();
	};
	sound.changed = show;
	show();
	return button;
}
