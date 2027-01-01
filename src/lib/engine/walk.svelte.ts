// Somebody who walks through a world: they stand where a view stands, look round with a drag, and
// walk by keys or the wheel, always at the height the view has. Walls do not hold them.
import type { View } from './scene';

/** Metres in a second. */
const PACE = 2.2;
/** How far before them the point lies that they look at: what is near it has the finest shadow. */
const AHEAD = 4;
/** Nearly straight up or down. */
const STEEP = 1.45;
/** No more than this is walked at once, however long the page stood. */
const STRIDE = 0.1;
/** Where each key goes: how far ahead, how far to the right. */
const KEYS: Record<string, readonly [number, number]> = {
	...{ KeyW: [1, 0], ArrowUp: [1, 0], KeyS: [-1, 0], ArrowDown: [-1, 0] },
	...{ KeyA: [0, -1], ArrowLeft: [0, -1], KeyD: [0, 1], ArrowRight: [0, 1] }
};

export class Walk {
	/** The view they came in by. */
	at = $state('');
	#eye = $state.raw<readonly number[]>([0, 1.6, 0]);
	/** Round, from -z to the right, and up. */
	#turn = $state(0);
	#up = $state(0);
	#fov = $state(60);
	readonly #held = new Set<string>();

	enter({ id, eye, look, fov }: View) {
		const [x, y, z] = look.map((n, i) => n - eye[i]);
		this.at = id;
		this.#eye = eye;
		this.#turn = Math.atan2(x, -z);
		this.#up = Math.atan2(y, Math.hypot(x, z));
		this.#fov = fov;
		this.rest();
	}
	get camera(): number[] {
		const [x, y, z] = this.#eye;
		const flat = Math.cos(this.#up) * AHEAD;
		const to = [
			x + Math.sin(this.#turn) * flat,
			y + Math.sin(this.#up) * AHEAD,
			z - Math.cos(this.#turn) * flat
		];
		return [x, y, z, ...to, this.#fov, 1];
	}
	/** The picture follows the hand, as in a map of a street. */
	drag(x: number, y: number) {
		this.#turn -= x * 0.0035;
		this.#up = Math.min(Math.max(this.#up + y * 0.0035, -STEEP), STEEP);
	}
	zoom(by: number) {
		this.#walk(Math.min(Math.max(-by * 0.003, -0.6), 0.6), 0);
	}
	/** Whether this key is one to walk with. */
	press(code: string, down: boolean) {
		if (!Object.hasOwn(KEYS, code)) return false;
		if (down) this.#held.add(code);
		else this.#held.delete(code);
		return true;
	}
	/** Nobody hears a key that goes up while another page is in view. */
	rest() {
		this.#held.clear();
	}
	/** Call for every picture with the seconds since the last one. */
	step(seconds: number) {
		let [ahead, right] = [0, 0];
		for (const code of this.#held) {
			ahead += KEYS[code][0];
			right += KEYS[code][1];
		}
		const both = Math.hypot(ahead, right);
		if (!both) return;
		const far = (PACE * Math.min(seconds, STRIDE)) / both;
		this.#walk(ahead * far, right * far);
	}
	#walk(ahead: number, right: number) {
		const [x, y, z] = this.#eye;
		const [s, c] = [Math.sin(this.#turn), Math.cos(this.#turn)];
		this.#eye = [x + s * ahead + c * right, y, z - c * ahead + s * right];
	}
}

/** The keys of a page go to somebody who walks, but not while a field has them. */
export function walks(walk: () => Walk | null) {
	$effect(() => {
		const who = walk();
		if (!who) return;
		const busy = (e: KeyboardEvent) =>
			e.target instanceof Element &&
			!!e.target.closest('input, textarea, select, [contenteditable]');
		const key = (e: KeyboardEvent) => {
			const down = e.type === 'keydown';
			if (down && (busy(e) || e.ctrlKey || e.metaKey || e.altKey)) return;
			if (who.press(e.code, down) && down) e.preventDefault();
		};
		const rest = () => who.rest();
		let last = 0;
		let frame = requestAnimationFrame(function next(now) {
			who.step(last ? (now - last) / 1000 : 0);
			last = now;
			frame = requestAnimationFrame(next);
		});
		addEventListener('keydown', key);
		addEventListener('keyup', key);
		addEventListener('blur', rest);
		return () => {
			cancelAnimationFrame(frame);
			removeEventListener('keydown', key);
			removeEventListener('keyup', key);
			removeEventListener('blur', rest);
			who.rest();
		};
	});
}
