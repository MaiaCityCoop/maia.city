// Small helpers for the controls. The interface is plain DOM, so the app's two routes and the
// stand-alone page share it.
export function el<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	props: Partial<HTMLElementTagNameMap[K]> = {},
	...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
	const node = Object.assign(document.createElement(tag), props);
	node.append(...children);
	return node;
}

/**
 * A button that also works while another finger is down: a browser sends no click for a second
 * finger. Mouse, keys and screen readers click as ever.
 */
export function onPress(b: HTMLButtonElement, done: () => void): void {
	let finger = -1;
	let last = -1e9;
	b.addEventListener('pointerdown', (e) => {
		if (e.pointerType === 'touch') finger = e.pointerId;
	});
	b.addEventListener('pointercancel', () => {
		finger = -1;
	});
	b.addEventListener('pointerup', (e) => {
		if (e.pointerId !== finger) return;
		finger = -1;
		const { left, right, top, bottom } = b.getBoundingClientRect();
		const { clientX: x, clientY: y } = e;
		if (b.disabled || x < left || x > right || y < top || y > bottom) return;
		last = e.timeStamp;
		done();
	});
	// The same touch may still end in a click a moment later.
	b.addEventListener('click', (e) => {
		if (e.timeStamp - last > 700) done();
	});
}

export type Choice<T extends string> = { value: T; label: string };

/** Presses the button of a row that stands for this value, unless it is pressed already. */
export function press(row: HTMLElement, value: string): void {
	for (const b of row.querySelectorAll('button'))
		if (b.value === value && b.getAttribute('aria-pressed') !== 'true') b.click();
}

/** A row of exclusive buttons, marked with aria-pressed. */
export function choices<T extends string>(
	name: string,
	options: Choice<T>[],
	first: T,
	pick: (value: T) => void
): HTMLElement {
	const row = el('div', { className: 'munich-choices' });
	row.setAttribute('role', 'group');
	row.setAttribute('aria-label', name);
	const buttons = options.map(({ value, label }) => {
		const b = el('button', { type: 'button', textContent: label, value });
		b.setAttribute('aria-pressed', String(value === first));
		b.onclick = () => {
			for (const other of buttons) other.setAttribute('aria-pressed', String(other === b));
			pick(value);
		};
		return b;
	});
	row.append(...buttons);
	return row;
}

export function slider(
	name: string,
	range: { min: number; max: number; step: number; value: number },
	show: (v: number) => string,
	move: (v: number) => void
): { row: HTMLElement; set: (v: number) => void } {
	const input = el('input', { type: 'range' });
	input.id = `munich-${name.toLowerCase().replace(/\W+/g, '-')}`;
	for (const k of ['min', 'max', 'step', 'value'] as const) input[k] = String(range[k]);
	const shown = el('output', { textContent: show(range.value) });
	const set = (v: number) => {
		input.value = String(v);
		shown.textContent = show(v);
	};
	const changed = () => {
		shown.textContent = show(Number(input.value));
		move(Number(input.value));
	};
	const passes = passing(input, changed);
	input.oninput = () => passes() || changed();
	const label = el('label', { htmlFor: input.id }, name, shown);
	return { row: el('div', { className: 'munich-slider' }, label, input), set };
}

/** A finger that scrolls a menu often begins on a slider and must not move it. So its touch counts
 * only once it goes sideways or leaves where it came down. True while that is open. */
function passing(input: HTMLInputElement, changed: () => void): () => boolean {
	let [open, from, was] = [false, 0, ''];
	const counts = () => {
		if (!open) return;
		open = false;
		changed();
	};
	input.addEventListener('pointerdown', (e) => {
		if (e.pointerType === 'touch') [open, from, was] = [true, e.clientX, input.value];
	});
	input.addEventListener('pointermove', (e) => Math.abs(e.clientX - from) > 8 && counts());
	input.addEventListener('pointerup', counts);
	// The browser has taken the finger away to scroll with it.
	input.addEventListener('pointercancel', () => {
		if (open) input.value = was;
		open = false;
	});
	return () => open;
}

/** Milliseconds after which nobody waits for a frame any more: a tab behind another one draws none. */
const UNSEEN = 100;
/** Resolves once what stands on the page now has been painted, so that it is seen during hard work. */
export const painted = (): Promise<void> =>
	new Promise((done) => {
		// A frame is painted after its callbacks, so the work begins in the task behind them.
		requestAnimationFrame(() => setTimeout(done));
		setTimeout(done, UNSEEN);
	});

/** Calls tick on every visible frame with the seconds since the last one, until stopped. */
export function everyFrame(
	tick: (dt: number, ms: number) => void,
	resumed: () => void
): () => void {
	let last = performance.now();
	const seen = () => {
		last = performance.now();
		resumed();
	};
	document.addEventListener('visibilitychange', seen);
	let id = requestAnimationFrame(function next() {
		const now = performance.now();
		const ms = now - last;
		last = now;
		tick(Math.min(ms / 1000, 0.1), ms);
		id = requestAnimationFrame(next);
	});
	return () => {
		cancelAnimationFrame(id);
		document.removeEventListener('visibilitychange', seen);
	};
}
