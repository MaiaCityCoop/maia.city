// The mouse, and the way of the fingers to hands.ts. Dragging turns the head; a second button pulls
// the city along from above; the wheel is the one zoom. A double click hands the mouse to the drone
// or the driver until Escape, so one can look without holding a button.
import type { Hands } from './hands';

const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);
/** Pixels a mouse may move between down and up and still have clicked. */
const STILL = 5;

export class Pointer {
	/** What has gathered since it was read last: radians, zoom, pixels. */
	turn = 0;
	tilt = 0;
	zoom = 0;
	panX = 0;
	panY = 0;
	/** Where the mouse has clicked without dragging, in pixels of the picture. */
	clicked: { x: number; y: number } | null = null;
	private was: [x: number, y: number] | null = null;
	private began = { x: 0, y: 0 };
	/** Where the picture lies in the window, for fingers that are told in its own pixels. */
	private corner = { left: 0, top: 0 };

	constructor(
		private readonly target: HTMLElement,
		private readonly hands: Hands,
		signal: AbortSignal
	) {
		const on = { signal };
		target.addEventListener('pointerdown', (e) => this.down(e), on);
		target.addEventListener('pointermove', (e) => this.move(e), on);
		target.addEventListener('pointerup', (e) => this.up(e), on);
		target.addEventListener('pointercancel', (e) => this.cancel(e), on);
		target.addEventListener('contextmenu', (e) => e.preventDefault(), on);
		target.addEventListener('wheel', (e) => this.wheel(e), { ...on, passive: false });
		target.addEventListener('dblclick', (e) => this.lock(e), on);
	}

	private lock(e: MouseEvent): void {
		// Two taps mean a place, and no phone has a mouse to hand over.
		if ((e as PointerEvent).pointerType === 'touch') return;
		// Some browsers refuse; then dragging still works.
		const asked = this.target.requestPointerLock?.() as Promise<void> | undefined;
		asked?.catch(() => {});
	}

	private down(e: PointerEvent): void {
		this.target.focus({ preventScroll: true });
		if (document.pointerLockElement === this.target) {
			this.clicked = { x: this.target.clientWidth / 2, y: this.target.clientHeight / 2 };
			return;
		}
		this.target.setPointerCapture(e.pointerId);
		if (e.pointerType === 'mouse') {
			this.was = [e.clientX, e.clientY];
			this.began = { x: e.clientX, y: e.clientY };
		} else {
			this.corner = this.target.getBoundingClientRect();
			this.hands.press(e.pointerId, ...this.within(e), e.timeStamp);
		}
	}

	private within(e: PointerEvent): [number, number] {
		return [e.clientX - this.corner.left, e.clientY - this.corner.top];
	}

	private up(e: PointerEvent): void {
		if (e.pointerType === 'mouse') {
			const { left, top } = this.target.getBoundingClientRect();
			const [dx, dy] = [e.clientX - this.began.x, e.clientY - this.began.y];
			if (this.was && e.button === 0 && Math.hypot(dx, dy) < STILL)
				this.clicked = { x: e.clientX - left, y: e.clientY - top };
			this.was = null;
		} else this.hands.release(e.pointerId, e.timeStamp);
	}

	private cancel(e: PointerEvent): void {
		if (e.pointerType === 'mouse') this.was = null;
		else this.hands.cancel();
	}

	private move(e: PointerEvent): void {
		if (document.pointerLockElement === this.target) {
			this.turn += e.movementX * 0.0022;
			this.tilt -= e.movementY * 0.0022;
			return;
		}
		if (e.pointerType !== 'mouse') {
			// A slow phone gathers a whole flick into one call; its speed is in what was gathered.
			const all = this.hands.down === 1 ? e.getCoalescedEvents?.() : [];
			for (const one of all?.length ? all : [e])
				this.hands.move(e.pointerId, ...this.within(one), one.timeStamp);
			return;
		}
		const { was } = this;
		if (!was) return;
		const [dx, dy] = [e.clientX - was[0], e.clientY - was[1]];
		this.was = [e.clientX, e.clientY];
		if (e.buttons & 6 || e.shiftKey) {
			this.panX += dx;
			this.panY += dy;
		} else {
			this.turn -= dx * 0.0042;
			this.tilt += dy * 0.0036;
		}
	}

	private wheel(e: WheelEvent): void {
		e.preventDefault();
		const notch = e.deltaMode ? e.deltaY * 30 : e.deltaY;
		this.zoom += clamp(notch, -120, 120) * 0.0006;
	}

	/** Forgets what has been read. */
	read(): void {
		this.turn = this.tilt = this.zoom = this.panX = this.panY = 0;
		this.clicked = null;
	}
}
