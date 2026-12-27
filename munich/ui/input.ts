// Everything a person can press, drag or push, turned into one wish per frame. What the wish does
// depends on where they are: the same keys walk, drive and fly.
import { pan } from '../engine/move/grip';
import { type Mover, scroll, type Town } from '../engine/move/mover';
import { clamp, newWish, type Wish } from '../engine/move/wish';
import { aimAt } from '../modules/play/aim';
import { WALK } from '../engine/zoom';
import { reaches } from './move/above';
import { Hands } from './move/hands';
import { Keys } from './move/keys';
import { Pads } from './move/pad';
import { Pointer } from './move/pointer';
import { Stick } from './move/stick';
import { taps } from './move/words';

export class Input {
	readonly wish: Wish = newWish();
	/** For thumbs; whoever builds the screen puts it there. */
	readonly stick: Stick;
	readonly hands = new Hands();
	/** How far the zoom was asked to go in this frame. */
	private zoom = 0;
	private readonly stop = new AbortController();
	private readonly keys: Keys;
	private readonly pointer: Pointer;
	private readonly pads = new Pads();
	private pressed = false;
	/** A finger or the mouse stays on the hint. */
	kept = false;

	constructor(private readonly canvas: HTMLElement) {
		const { signal } = this.stop;
		this.keys = new Keys(canvas, signal);
		this.pointer = new Pointer(canvas, this.hands, signal);
		this.stick = new Stick(signal);
		// Another tab, a call, a turned phone: what the fingers held is no longer under them.
		const gone = () => this.hands.cancel();
		document.addEventListener('visibilitychange', gone, { signal });
		addEventListener('orientationchange', gone, { signal });
	}

	/** Ends with this input: whoever listens for as long as somebody plays asks for it. */
	get signal(): AbortSignal {
		return this.stop.signal;
	}

	dispose(): void {
		if (document.pointerLockElement === this.canvas) document.exitPointerLock();
		this.stop.abort();
	}

	/** The hint was tapped: the same as its key. */
	press(): void {
		this.pressed = true;
		this.canvas.focus({ preventScroll: true });
	}

	update(dt: number, m: Mover): Wish {
		const { keys, pointer, stick, hands, wish: w } = this;
		const pad = this.pads.read();
		const [flying, driving] = [m.way === 'drone', m.way === 'wheel'];
		hands.above = m.way === 'foot' && m.view.zoom >= WALK;
		hands.step(dt);
		const gas = driving ? (pad?.pull ?? 0) : 0;
		const ahead = keys.axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']);
		const side = keys.axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']);
		w.ahead = clamp(ahead + stick.y + (gas || (pad?.y ?? 0)), -1, 1);
		w.side = clamp(side + stick.x + (pad?.x ?? 0), -1, 1);
		// A key or a gamepad steers by itself; a finger turns the eye, and the vehicle follows it.
		w.leads = stick.touch && !ahead && !side && !pad;
		w.up = flying ? clamp(keys.axis(['Space'], ['KeyC']) + (pad?.pull ?? 0), -1, 1) : 0;
		w.spin = keys.axis(['KeyE'], ['KeyQ']);
		w.turn = pointer.turn + hands.turn + (pad?.lookX ?? 0) * dt * 2.2;
		w.tilt = pointer.tilt + hands.tilt + (pad?.lookY ?? 0) * dt * 1.5;
		w.fast = Number(keys.held('ShiftLeft', 'ShiftRight') || pad?.fast || stick.fast);
		w.hold = driving && !!(keys.held('Space') || pad?.hold);
		const reached = hands.tapped && taps(m.hint);
		w.act = keys.took() || this.pressed || reached || !!pad?.act;
		this.pressed = false;
		w.down = !!keys.held('KeyF', 'Enter') || this.kept;
		const spot = pointer.clicked ?? hands.touched;
		w.points = spot && (m.hint.kind as string) === 'game' ? aimAt(m.cam, spot, this.canvas) : null;
		const steps = keys.axis(['Minus'], ['Equal']) + (pad?.zoom ?? 0);
		this.zoom = pointer.zoom + steps * dt * 0.35;
		return w;
	}

	/** Moves the zoom and the city under it, after `update` and before the step. */
	lead(m: Mover, town: Town): void {
		const { pointer, hands, canvas } = this;
		scroll(m, this.zoom, town);
		pan(m, pointer.panX, pointer.panY);
		reaches(m, hands, town, canvas);
		pointer.read();
		hands.read();
	}
}
