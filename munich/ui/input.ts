// Everything a person can press, drag or push, turned into one wish per frame. What the wish does
// depends on where they are: the same keys walk, drive and fly.
import type { Mover } from '../engine/move/mover';
import { newWish, type Wish } from '../engine/move/wish';
import { Keys } from './move/keys';
import { Pads } from './move/pad';
import { Pointer } from './move/pointer';

const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);

export class Input {
	readonly wish: Wish = newWish();
	/** How far the zoom was asked to go in this frame, and the pull of the ground in pixels. */
	zoom = 0;
	panX = 0;
	panY = 0;
	private readonly stop = new AbortController();
	private readonly keys: Keys;
	private readonly pointer: Pointer;
	private readonly pads = new Pads();
	private pressed = false;

	constructor(private readonly canvas: HTMLElement) {
		this.keys = new Keys(canvas, this.stop.signal);
		this.pointer = new Pointer(canvas, this.stop.signal);
	}

	dispose(): void {
		if (document.pointerLockElement === this.canvas) document.exitPointerLock();
		this.stop.abort();
	}

	/** The hint was tapped: the same as its key. */
	press(): void {
		this.pressed = true;
		this.canvas.focus();
	}

	update(dt: number, m: Mover): Wish {
		const { keys, pointer, wish: w } = this;
		const pad = this.pads.read();
		const [flying, driving] = [m.way === 'drone', m.way === 'wheel'];
		const above = m.way === 'foot' && m.view.zoom >= 0.12;
		const stickY = above ? 0 : -pointer.stickY;
		const gas = driving ? (pad?.pull ?? 0) : 0;
		const ahead = keys.axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']);
		const side = keys.axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']);
		w.ahead = clamp(ahead + stickY + (gas || (pad?.y ?? 0)), -1, 1);
		w.side = clamp(side + (above ? 0 : pointer.stickX) + (pad?.x ?? 0), -1, 1);
		w.up = flying ? clamp(keys.axis(['Space'], ['KeyC']) + (pad?.pull ?? 0), -1, 1) : 0;
		w.spin = keys.axis(['KeyE'], ['KeyQ']);
		w.turn = pointer.turn + (pad?.lookX ?? 0) * dt * 2.2;
		w.tilt = pointer.tilt + (pad?.lookY ?? 0) * dt * 1.5;
		w.fast = Number(keys.held('ShiftLeft', 'ShiftRight') || pad?.fast || false);
		w.hold = driving && !!(keys.held('Space') || pad?.hold);
		w.act = keys.took() || this.pressed || !!pad?.act;
		this.pressed = false;
		const steps = keys.axis(['Minus'], ['Equal']) + (pad?.zoom ?? 0);
		this.zoom = pointer.zoom + steps * dt * 0.35;
		// From above two fingers or the second button pull the ground along.
		this.panX = above ? pointer.panX : 0;
		this.panY = above ? pointer.panY : 0;
		pointer.read();
		return w;
	}
}
