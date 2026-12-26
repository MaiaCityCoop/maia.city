// Mouse, touch and keys for the one camera: drag turns, a second button or two fingers pan, the
// wheel or a pinch zooms, WASD walks or glides.
import { move, reach, settle, WALK, type View } from '../engine/zoom';
import type { Walls } from '../city/outlines';

const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);

export class Input {
	private keys = new Set<string>();
	private touches = new Map<number, [number, number]>();
	private stop = new AbortController();
	private aim: number;

	constructor(
		private canvas: HTMLElement,
		public view: View,
		private walls: () => Walls | undefined
	) {
		this.aim = view.zoom;
		const on = { signal: this.stop.signal };
		canvas.addEventListener('pointerdown', (e) => this.down(e), on);
		canvas.addEventListener('pointermove', (e) => this.drag(e), on);
		for (const end of ['pointerup', 'pointercancel'] as const)
			canvas.addEventListener(end, (e) => this.touches.delete(e.pointerId), on);
		canvas.addEventListener('contextmenu', (e) => e.preventDefault(), on);
		canvas.addEventListener('wheel', (e) => this.wheel(e), { ...on, passive: false });
		canvas.addEventListener('keydown', (e) => this.key(e, true), on);
		canvas.addEventListener('keyup', (e) => this.key(e, false), on);
		canvas.addEventListener('blur', () => this.keys.clear(), on);
	}

	dispose(): void {
		this.stop.abort();
	}

	zoomTo(zoom: number): void {
		this.aim = clamp(zoom, 0, 1);
	}

	private down(e: PointerEvent): void {
		this.canvas.focus();
		this.canvas.setPointerCapture(e.pointerId);
		this.touches.set(e.pointerId, [e.clientX, e.clientY]);
	}

	private drag(e: PointerEvent): void {
		const was = this.touches.get(e.pointerId);
		if (!was) return;
		const [dx, dy] = [e.clientX - was[0], e.clientY - was[1]];
		if (this.touches.size === 2) {
			const other = [...this.touches].find(([id]) => id !== e.pointerId)![1];
			const before = Math.hypot(was[0] - other[0], was[1] - other[1]);
			const after = Math.hypot(e.clientX - other[0], e.clientY - other[1]);
			this.zoomTo(this.aim - (after - before) / 700);
			this.pan(dx / 2, dy / 2);
		} else if (e.buttons & 6 || e.shiftKey) this.pan(dx, dy);
		else this.turn(dx, dy);
		this.touches.set(e.pointerId, [e.clientX, e.clientY]);
	}

	private turn(dx: number, dy: number): void {
		const v = this.view;
		this.view = { ...v, yaw: v.yaw - dx * 0.0042, tilt: clamp(v.tilt + dy * 0.0036, -0.8, 0.9) };
	}

	private pan(dx: number, dy: number): void {
		const v = this.view;
		const scale = (reach(v.zoom) + 3) * 0.0011;
		const [sin, cos] = [Math.sin(v.yaw), Math.cos(v.yaw)];
		// Dragging pulls the ground along: right is (cos, sin), ahead is (sin, -cos).
		const x = v.x - (cos * dx - sin * dy) * scale;
		const z = v.z - (sin * dx + cos * dy) * scale;
		if (v.zoom >= WALK || !this.walls()?.blocks(x, z)) this.view = { ...v, x, z };
	}

	private wheel(e: WheelEvent): void {
		e.preventDefault();
		const notch = e.deltaMode ? e.deltaY * 30 : e.deltaY;
		this.zoomTo(this.aim + clamp(notch, -120, 120) * 0.0006);
	}

	private key(e: KeyboardEvent, pressed: boolean): void {
		const known = /^(Key[WASDQE]|Arrow\w+|Shift\w+|Equal|Minus)$/.test(e.code);
		if (!known || e.ctrlKey || e.metaKey) return;
		e.preventDefault();
		if (pressed) this.keys.add(e.code);
		else this.keys.delete(e.code);
	}

	update(dt: number): View {
		const down = (...codes: string[]) => Number(codes.some((c) => this.keys.has(c)));
		const ahead = down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown');
		const side = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft');
		const spin = down('KeyE') - down('KeyQ');
		this.zoomTo(this.aim + (down('Minus') - down('Equal')) * dt * 0.35);
		let v = this.view;
		if (spin) v = { ...v, yaw: v.yaw + spin * dt * 1.4 };
		if (ahead || side)
			v = move(v, ahead, side, dt, down('ShiftLeft', 'ShiftRight') > 0, this.walls());
		const zoom = v.zoom + (this.aim - v.zoom) * (1 - Math.exp(-dt * 6));
		// The planner's tilt eases out on the way down, so you arrive looking along the street.
		v = {
			...v,
			zoom,
			tilt: this.aim < WALK && v.zoom > WALK ? v.tilt * Math.exp(-dt * 3) : v.tilt
		};
		this.view = zoom < WALK ? settle(v, this.walls()) : v;
		return this.view;
	}
}
