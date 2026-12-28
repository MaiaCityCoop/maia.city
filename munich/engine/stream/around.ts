// Something that is only there around the eye, and is made anew as the eye moves on: the relief of
// the walls. The one that stands goes in the very frame in which the next one lies on the card.
import type { Object3D } from 'three';
import type { Around, Eye } from './contract';
import type { Send } from './keeper';

/** Milliseconds before something that did not come is asked for again. */
export const AGAIN = 4000;

type Next = {
	x: number;
	z: number;
	object?: Object3D;
	sending?: Iterator<number>;
	/** What it was asked for has changed since. */
	stale?: boolean;
};

export class Follower {
	private at?: { x: number; z: number };
	private next?: Next;
	private now?: Object3D;
	private weighs = 0;
	private until = 0;

	constructor(
		private readonly it: Around,
		private readonly send: Send
	) {}

	/** Bytes that have to be left free for it: what stands, and as much as the next one may be. */
	aside(eye: Eye): number {
		return eye.above < this.it.above ? this.weighs + this.it.most : 0;
	}
	settled(eye: Eye): boolean {
		return eye.above >= this.it.above || (!this.next && !!this.at && !this.moved(eye));
	}

	private moved({ x, z }: Eye): boolean {
		return !this.at || Math.hypot(this.at.x - x, this.at.z - z) > this.it.step;
	}

	/** One frame: asks for the next one, sends what has come. Says how many bytes went. */
	update(eye: Eye, left: () => boolean, time: number): number {
		const { it, next } = this;
		if (eye.above >= it.above) {
			this.drop();
			return 0;
		}
		if (!next) {
			if (this.moved(eye) && time >= this.until) this.ask(eye, time);
			return 0;
		}
		let sent = 0;
		while (next.sending && left()) {
			const { done, value } = next.sending.next();
			if (!done) sent += value;
			else {
				this.clear();
				[this.now, this.weighs] = [next.object, it.weight(next.object!)];
				it.shown(next.object!);
				this.at = next.stale ? undefined : next;
				this.next = undefined;
				break;
			}
		}
		return sent;
	}

	private ask({ x, z }: Eye, time: number): void {
		const own: Next = { x, z };
		this.next = own;
		this.it.build(x, z).then(
			(sheets) => {
				// Meanwhile somebody may have flown up, and nobody wants it any more.
				if (this.next !== own) return this.it.refused(sheets);
				own.object = this.it.dress(sheets);
				own.sending = this.send(own.object);
			},
			() => {
				if (this.next === own) this.next = undefined;
				this.until = time + AGAIN;
			}
		);
	}

	/** Something else stands around here now: as soon as there is time it is made anew. */
	again(): void {
		this.at = undefined;
		if (this.next) this.next.stale = true;
	}

	private clear(): void {
		if (this.now) this.it.gone(this.now);
		[this.now, this.weighs] = [undefined, 0];
	}

	drop(): void {
		if (this.next?.object) this.it.gone(this.next.object);
		this.next = this.at = undefined;
		this.clear();
	}
}
