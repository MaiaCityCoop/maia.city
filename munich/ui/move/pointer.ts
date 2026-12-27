// Mouse and fingers. Dragging turns the head; a second button or two fingers pull the city along
// from above and walk or steer below; the wheel and a pinch are the one zoom. A double click hands
// the mouse to the drone or the driver until Escape, so one can look without holding a button.
const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);

/** Pixels a pair of fingers has to move before it means something, and for full speed. */
const REST = 14;
const FULL = 90;

export class Pointer {
	/** What has gathered since it was read last: radians, zoom, pixels. */
	turn = 0;
	tilt = 0;
	zoom = 0;
	panX = 0;
	panY = 0;
	/** Two fingers held away from where they came down: a stick, -1 to 1. */
	stickX = 0;
	stickY = 0;
	private readonly fingers = new Map<number, [number, number]>();
	private readonly start = { x: 0, y: 0, wide: 0, pinched: false };

	constructor(
		private readonly target: HTMLElement,
		signal: AbortSignal
	) {
		const on = { signal };
		target.addEventListener('pointerdown', (e) => this.down(e), on);
		target.addEventListener('pointermove', (e) => this.move(e), on);
		for (const end of ['pointerup', 'pointercancel'] as const)
			target.addEventListener(end, (e) => this.up(e), on);
		target.addEventListener('contextmenu', (e) => e.preventDefault(), on);
		target.addEventListener('wheel', (e) => this.wheel(e), { ...on, passive: false });
		target.addEventListener('dblclick', () => this.lock(), on);
	}

	private lock(): void {
		// Some browsers refuse; then dragging still works.
		const asked = this.target.requestPointerLock?.() as Promise<void> | undefined;
		asked?.catch(() => {});
	}

	private down(e: PointerEvent): void {
		this.target.focus();
		if (document.pointerLockElement === this.target) return;
		this.target.setPointerCapture(e.pointerId);
		this.fingers.set(e.pointerId, [e.clientX, e.clientY]);
		if (this.fingers.size === 2) this.pair(true);
	}

	private up(e: PointerEvent): void {
		this.fingers.delete(e.pointerId);
		this.stickX = this.stickY = 0;
	}

	private move(e: PointerEvent): void {
		if (document.pointerLockElement === this.target) {
			this.turn += e.movementX * 0.0022;
			this.tilt -= e.movementY * 0.0022;
			return;
		}
		const was = this.fingers.get(e.pointerId);
		if (!was) return;
		const [dx, dy] = [e.clientX - was[0], e.clientY - was[1]];
		this.fingers.set(e.pointerId, [e.clientX, e.clientY]);
		if (this.fingers.size === 2) {
			this.panX += dx / 2;
			this.panY += dy / 2;
			this.pair(false);
		} else if (e.buttons & 6 || e.shiftKey) {
			this.panX += dx;
			this.panY += dy;
		} else {
			this.turn -= dx * 0.0042;
			this.tilt += dy * 0.0036;
		}
	}

	/** Reads two fingers as a pinch and as a stick, from where they came down. */
	private pair(first: boolean): void {
		const [a, b] = [...this.fingers.values()] as [[number, number], [number, number]];
		const [x, y] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
		const wide = Math.hypot(a[0] - b[0], a[1] - b[1]);
		const { start } = this;
		if (first) Object.assign(start, { x, y, wide, pinched: false });
		// Fingers that only walk also drift apart a little; that is not a pinch yet.
		if (Math.abs(wide - start.wide) > 2 * REST) start.pinched = true;
		if (start.pinched) {
			this.zoom -= (wide - start.wide) / 700;
			start.wide = wide;
		}
		const stick = (v: number) => {
			const past = Math.max(Math.abs(v) - REST, 0) / (FULL - REST);
			return Math.sign(v) * Math.min(past, 1);
		};
		this.stickX = stick(x - start.x);
		this.stickY = stick(y - start.y);
	}

	private wheel(e: WheelEvent): void {
		e.preventDefault();
		const notch = e.deltaMode ? e.deltaY * 30 : e.deltaY;
		this.zoom += clamp(notch, -120, 120) * 0.0006;
	}

	/** Forgets what has been read. */
	read(): void {
		this.turn = this.tilt = this.zoom = this.panX = this.panY = 0;
	}
}
