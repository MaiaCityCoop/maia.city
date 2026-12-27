// The keys that move somebody, whatever they are in: the same few for feet, wheels and wings.
const KNOWN = /^(Key[WASDQECF]|Arrow\w+|Shift\w+|Space|Equal|Minus|Enter)$/;

export class Keys {
	private readonly down = new Set<string>();
	/** The one key, since it was asked last. */
	private acted = false;

	constructor(target: HTMLElement, signal: AbortSignal) {
		target.addEventListener('keydown', (e) => this.key(e, true), { signal });
		target.addEventListener('keyup', (e) => this.key(e, false), { signal });
		target.addEventListener('blur', () => this.down.clear(), { signal });
	}

	private key(e: KeyboardEvent, pressed: boolean): void {
		if (!KNOWN.test(e.code) || e.ctrlKey || e.metaKey || e.altKey) return;
		e.preventDefault();
		if (!pressed) {
			this.down.delete(e.code);
			return;
		}
		if (!e.repeat && (e.code === 'KeyF' || e.code === 'Enter')) this.acted = true;
		this.down.add(e.code);
	}

	/** 1 while one of these is held. */
	held(...codes: string[]): number {
		return Number(codes.some((c) => this.down.has(c)));
	}

	/** One direction against the other. */
	axis(more: string[], less: string[]): number {
		return this.held(...more) - this.held(...less);
	}

	took(): boolean {
		const { acted } = this;
		this.acted = false;
		return acted;
	}
}
