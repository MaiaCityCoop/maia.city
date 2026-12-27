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

export type Choice<T extends string> = { value: T; label: string };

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
		const b = el('button', { type: 'button', textContent: label });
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
	input.oninput = () => {
		shown.textContent = show(Number(input.value));
		move(Number(input.value));
	};
	const label = el('label', { htmlFor: input.id }, name, shown);
	return { row: el('div', { className: 'munich-slider' }, label, input), set };
}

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
