// Somebody who walks through a world: they stand where a view stands, look round with a drag, and
// walk by keys, the wheel or a stick under a thumb: on the ground a world names, up and down its stairs, or else at the
// height the view has. Walls do not hold them.
import type { Ground } from './ground';
import type { View } from './scene';

/** Metres in a second. */
const PACE = 4.4;
/** How far before them the point lies that they look at: what is near it has the finest shadow. */
const AHEAD = 4;
/** Nearly straight up or down. */
const STEEP = 1.45;
/** No more than this is walked at once, however long the page stood. */
const STRIDE = 0.1;
/** A slow picture is walked in parts of so many seconds: its stride is no longer than a stair's tread. */
const PART = 0.02;
/** How high their eyes are over their feet. */
const TALL = 1.6;
/** How wide a foot is to each side: small gaps in the ground do not swallow it. */
const FOOT = 0.11;
/** Deeper than this nobody goes down at once. */
const DROP = 0.6;
/** How much of the way to their new height is left after a second. */
const SETTLE = 0.002;
/** Nobody climbs faster than their eyes come after: until these are this near, they wait. */
const LAG = 0.25;
/** Where the way ahead ends they go along its edge, turned by as little as it takes: degrees. */
const ALONG = [0, 15, -15, 30, -30, 45, -45, 60, -60, 75, -75];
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
	/** How high their feet are, once there is ground. */
	#feet: number | null = null;
	readonly #held = new Set<string>();
	/** Where a thumb pushes them: ahead and to the right, at most one. */
	#push: readonly [number, number] = [0, 0];
	/** What carries them; without one they walk level. */
	ground: Ground | null = null;

	enter({ id, eye, look, fov }: View) {
		const [x, y, z] = look.map((n, i) => n - eye[i]);
		this.at = id;
		this.#eye = eye;
		this.#turn = Math.atan2(x, -z);
		this.#up = Math.atan2(y, Math.hypot(x, z));
		this.#fov = fov;
		this.#feet = null;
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
	/** The look follows the hand, as with a mouse in a game. */
	drag(x: number, y: number) {
		this.#turn += x * 0.0035;
		this.#up = Math.min(Math.max(this.#up - y * 0.0035, -STEEP), STEEP);
	}
	zoom(by: number) {
		this.#walk(Math.min(Math.max(-by * 0.006, -0.6), 0.6), 0);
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
		this.#push = [0, 0];
	}
	/** Walks on by itself until it is told otherwise: how far ahead and to the right, 1 being as fast
	 * as with keys. */
	push(ahead: number, right: number) {
		this.#push = [ahead, right];
	}
	/** Call for every picture with the seconds since the last one. */
	step(seconds: number) {
		const all = Math.min(seconds, STRIDE);
		const parts = Math.max(1, Math.ceil(all / PART));
		for (let i = 0; i < parts; i++) this.#part(all / parts);
	}
	#part(seconds: number) {
		this.#settle(seconds);
		let [ahead, right] = this.#push;
		for (const code of this.#held) {
			ahead += KEYS[code][0];
			right += KEYS[code][1];
		}
		const both = Math.hypot(ahead, right);
		if (!both) return;
		const far = (PACE * seconds) / Math.max(both, 1);
		this.#walk(ahead * far, right * far);
	}
	#walk(ahead: number, right: number) {
		const [x, y, z] = this.#eye;
		const [s, c] = [Math.sin(this.#turn), Math.cos(this.#turn)];
		const way = [s * ahead + c * right, s * right - c * ahead];
		if (!this.ground) {
			this.#eye = [x + way[0], y, z + way[1]];
			return;
		}
		this.#feet ??= this.#stands(x, z, y - TALL) ?? y - TALL;
		if (Math.abs(this.#feet + TALL - y) > LAG) return;
		for (const turn of ALONG) {
			const [sin, cos] = [Math.sin((turn * Math.PI) / 180), Math.cos((turn * Math.PI) / 180)];
			const to = [x + (way[0] * cos - way[1] * sin) * cos, z + (way[0] * sin + way[1] * cos) * cos];
			const feet = this.#stands(to[0], to[1], this.#feet);
			if (feet === null || feet < this.#feet - DROP) continue;
			this.#feet = feet;
			this.#eye = [to[0], y, to[1]];
			return;
		}
	}
	/** How high a foot stands here: on the highest of what is under it. */
	#stands(x: number, z: number, feet: number): number | null {
		const around = [
			...[
				[0, 0],
				[FOOT, 0],
				[-FOOT, 0]
			],
			...[
				[0, FOOT],
				[0, -FOOT]
			]
		];
		const all = around.flatMap(([a, b]) => this.ground?.under(x + a, z + b, feet) ?? []);
		return all.length ? Math.max(...all) : null;
	}
	/** Their eyes come after their feet, so that a stair is no row of jolts. */
	#settle(seconds: number) {
		if (this.#feet === null) return;
		const [x, y, z] = this.#eye;
		const to = this.#feet + TALL;
		if (Math.abs(to - y) < 1e-4) return;
		this.#eye = [x, to + (y - to) * SETTLE ** seconds, z];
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
