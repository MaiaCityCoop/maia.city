// The stick for a thumb, for whoever has no keys: it walks, drives, rows and leans. It is there from
// the first touch on. Pulled beyond its rim it hurries.
import { el } from '../dom';

/** Pixels from the middle to the rim, and how far out one runs, as a share of that. */
const RIM = 52;
const RUNS = 1.45;

export class Stick {
	readonly base = el('div', { className: 'munich-stick', hidden: true });
	/** To the right and ahead, -1 to 1. */
	x = 0;
	y = 0;
	fast = false;
	private readonly knob = el('div');
	private finger = -1;

	constructor(signal: AbortSignal) {
		const { base } = this;
		base.append(this.knob);
		base.setAttribute('aria-hidden', 'true');
		const on = { signal };
		const touched = (e: PointerEvent) => {
			if (e.pointerType === 'touch') base.hidden = false;
		};
		addEventListener('pointerdown', touched, { signal, capture: true });
		if (matchMedia('(pointer: coarse)').matches) base.hidden = false;
		base.addEventListener('pointerdown', (e) => this.down(e), on);
		base.addEventListener('pointermove', (e) => this.move(e), on);
		for (const end of ['pointerup', 'pointercancel'] as const)
			base.addEventListener(end, (e) => this.up(e), on);
		base.addEventListener('contextmenu', (e) => e.preventDefault(), on);
		// A call or another tab takes the thumb away without a word; nobody walks on by themselves.
		document.addEventListener('visibilitychange', () => this.rest(), on);
		addEventListener('blur', () => this.rest(), on);
	}

	/** Whether somebody plays with their fingers. */
	get touch(): boolean {
		return !this.base.hidden;
	}

	private down(e: PointerEvent): void {
		e.preventDefault();
		this.finger = e.pointerId;
		this.base.setPointerCapture(e.pointerId);
		this.move(e);
	}

	private move(e: PointerEvent): void {
		if (e.pointerId !== this.finger) return;
		const box = this.base.getBoundingClientRect();
		const dx = (e.clientX - box.left - box.width / 2) / RIM;
		const dy = (e.clientY - box.top - box.height / 2) / RIM;
		const far = Math.hypot(dx, dy);
		const k = far > 1 ? 1 / far : 1;
		// A resting thumb is never quite in the middle.
		const past = far < 0.16 ? 0 : k;
		this.x = dx * past;
		this.y = -dy * past;
		this.fast = far > RUNS;
		this.base.classList.toggle('fast', this.fast);
		this.knob.style.transform = `translate(${dx * k * RIM}px, ${dy * k * RIM}px)`;
	}

	private up(e: PointerEvent): void {
		if (e.pointerId === this.finger) this.rest();
	}

	private rest(): void {
		this.finger = -1;
		this.x = this.y = 0;
		this.fast = false;
		this.base.classList.remove('fast');
		this.knob.style.transform = '';
	}
}
