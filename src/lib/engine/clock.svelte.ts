// The one clock of a view: its second, whether it runs, and where it ends. Two pictures beside
// each other are drawn from the same one, so they show the same moment.
import type { Trace } from '../../../api/shared';
import { ClipWatch } from './clip-watch';
import { type Player, stepped } from './sound';

export class Clock {
	second = $state(0);
	playing = $state(true);
	length = $state(30);
	/** What sounds with it. */
	sound: (Pick<Player, 'playing' | 'follow' | 'begins'> & { went(): Trace['sound'] }) | null = null;
	/** How its clips are seen. */
	readonly clips = new ClipWatch();
	/** Seconds it stood for its sound although it should have run. */
	stood = 0;
	#last = 0;
	#waited = new Set<object>();

	/** Call for every picture with the browser's own time. */
	step(now: number) {
		const passed = (now - this.#last) / 1000;
		this.#last = now;
		const moving = this.playing && !this.#waited.size;
		const next = stepped(this.second, passed, moving, this.sound);
		if (!moving) return;
		if (next === this.second) this.stood += passed;
		this.second = next >= this.length ? 0 : next;
	}
	/** A picture that is not there yet holds the clock: it would only miss its beginning. */
	wait(who: object, is: boolean) {
		if (is) this.#waited.add(who);
		else this.#waited.delete(who);
	}
	go(second: number) {
		this.second = Math.min(Math.max(second, 0), this.length);
	}
}

/** Steps a clock with every picture the browser draws, for as long as the view is open. */
export function runs(clock: Clock) {
	$effect(() => {
		let frame = requestAnimationFrame(function next(now) {
			clock.step(now);
			frame = requestAnimationFrame(next);
		});
		return () => cancelAnimationFrame(frame);
	});
}

/** A camera that a hand turns round one point. */
export class Orbit {
	turn = $state(0.62);
	up = $state(0.42);
	far = $state(6);
	look = $state([0, 0.2, 0]);
	readonly camera = $derived.by(() => {
		const flat = Math.cos(this.up) * this.far;
		const [x, y, z] = this.look;
		const eye = [
			x + Math.sin(this.turn) * flat,
			y + Math.sin(this.up) * this.far,
			z + Math.cos(this.turn) * flat
		];
		return [...eye, x, y, z, 32, 1];
	});
	drag(x: number, y: number) {
		this.turn -= x * 0.006;
		this.up = Math.min(Math.max(this.up + y * 0.005, 0.04), 1.5);
	}
	zoom(by: number) {
		this.far = Math.min(Math.max(this.far * Math.exp(by * 0.0012), 0.4), 40);
	}
}
