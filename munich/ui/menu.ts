// On a phone the panel folds away behind one button, so that thumbs and picture have the screen for
// themselves. On a wide screen with a mouse it lies under the picture as ever.
import { el, onPress } from './dom';

/** Played with fingers, or in a window as narrow as a phone. */
const THUMBS = '(pointer: coarse), (max-width: 40rem)';

export class Menu {
	readonly button = el('button', { type: 'button', className: 'munich-menu', textContent: 'Menu' });
	private open = false;
	private readonly asks = matchMedia(THUMBS);

	/** `extras` are the lines that lie on the picture where there is room, and in the menu if not. */
	constructor(
		private readonly host: HTMLElement,
		private readonly panel: HTMLElement,
		private readonly extras: readonly HTMLElement[],
		signal: AbortSignal
	) {
		panel.id = 'munich-panel';
		this.button.setAttribute('aria-controls', panel.id);
		onPress(this.button, () => this.fold(!this.open));
		this.asks.addEventListener('change', () => this.arrange(), { signal });
		const away = (e: KeyboardEvent) => e.key === 'Escape' && this.fold(false);
		host.addEventListener('keydown', away, { signal });
		signal.addEventListener('abort', () => this.leave());
		this.arrange();
	}

	/** Whether there is a menu at all: the panel is folded for thumbs only. */
	get small(): boolean {
		return this.asks.matches;
	}

	fold(open: boolean): void {
		this.open = open;
		const shut = this.small && !open;
		this.host.classList.toggle('menu-open', this.small && open);
		this.panel.inert = shut;
		this.button.setAttribute('aria-expanded', String(!shut));
		this.button.textContent = open ? 'Close' : 'Menu';
		if (open) this.panel.scrollTop = 0;
	}

	private arrange(): void {
		const { small, host, panel, extras } = this;
		host.classList.toggle('thumbs', small);
		(small ? panel : host).append(...extras);
		this.fold(false);
	}

	/** The next view finds the lines where it left them. */
	private leave(): void {
		this.host.classList.remove('thumbs', 'menu-open');
		this.host.append(...this.extras);
	}
}
