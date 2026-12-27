// Going around an opened thing: one finger or the mouse turns, two fingers or the wheel come close,
// the arrow keys and + and - do the same.
import type { Look } from './link';

const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);

export function turned(look: Look, across: number, down: number): void {
	look.turn = ((((look.turn - across * 0.35 + 180) % 360) + 360) % 360) - 180;
	look.tilt = clamp(look.tilt + down * 0.25, -12, 85);
}
export function closer(look: Look, by: number): void {
	look.near = clamp(look.near + by, -1, 1);
}

/** Listens until the returned function is called. */
export function hands(stage: HTMLElement, look: Look, moved: () => void): () => void {
	const stop = new AbortController();
	const { signal } = stop;
	const down = new Map<number, [number, number]>();
	const spread = () => {
		const [a, b] = [...down.values()];
		return a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0;
	};
	stage.tabIndex = 0;
	stage.setAttribute('role', 'group');
	stage.setAttribute(
		'aria-label',
		'Drag or use the arrow keys to go around it, plus to come close'
	);
	const on = <K extends keyof HTMLElementEventMap>(
		name: K,
		work: (e: HTMLElementEventMap[K]) => void,
		passive = true
	) => stage.addEventListener(name, work, { signal, passive });
	on('pointerdown', (e) => {
		if (e.target instanceof Element && e.target.closest('[role="slider"]')) return;
		stage.setPointerCapture(e.pointerId);
		down.set(e.pointerId, [e.clientX, e.clientY]);
	});
	on('pointermove', (e) => {
		const last = down.get(e.pointerId);
		if (!last) return;
		const before = spread();
		down.set(e.pointerId, [e.clientX, e.clientY]);
		if (down.size === 1) turned(look, e.clientX - last[0], e.clientY - last[1]);
		else if (before) closer(look, Math.log(spread() / before) * 0.45);
		moved();
	});
	for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
		on(end, (e) => down.delete(e.pointerId));
	on(
		'wheel',
		(e) => {
			e.preventDefault();
			closer(look, -clamp(e.deltaY * (e.deltaMode ? 24 : 1), -120, 120) * 0.0011);
			moved();
		},
		false
	);
	stage.addEventListener(
		'keydown',
		(e) => {
			if (e.target !== stage || e.ctrlKey || e.metaKey || e.altKey) return;
			const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[
				e.key
			];
			if (way) turned(look, way[0]! * 18, way[1]! * 18);
			else if (e.key === '+' || e.key === '=') closer(look, 0.08);
			else if (e.key === '-') closer(look, -0.08);
			else return;
			e.preventDefault();
			moved();
		},
		{ signal }
	);
	return () => stop.abort();
}
