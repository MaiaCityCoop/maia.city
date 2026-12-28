// All that comes and goes with the eye in a small city: one for the whole city, so that there is one
// lid, one worker and one who decides. Films, kept versions, tools and computers have none of it and
// get everything at once (engine/opening.ts, housesFor).
import type { WebGLRenderer } from 'three';
import type { Frame } from '../part';
import type { Builders } from './builders';
import type { Eye, Part } from './contract';
import { Follow } from './eye';
import { type Helper, hire } from './helper';
import { Keeper, type Limits, LIMITS } from './keeper';
import { Sender } from './send';

/** The builders themselves, for a page whose worker does not start. All others are spared them: they
 * grow with every part that moves over (gates/stream-early-page.test.ts). */
const here = async (): Promise<Builders> => (await import('./builders')).builders();

/** Addresses as a worker understands them, which lies in another folder than the page. */
export const whole = (address: string): string => {
	const base = globalThis.document?.baseURI;
	return base ? new URL(address, base).href : address;
};

export class Stream {
	readonly keeper: Keeper;
	readonly sender: Sender;
	readonly helper: Helper<Builders>;
	/** Whoever looks, and the frame, as they were told last. */
	eye?: Eye;
	frame?: Frame;
	private readonly follow = new Follow();

	/** `worker` is the address of its script; without one the page builds everything itself. */
	constructor(renderer: WebGLRenderer, worker?: string, limits: Limits = { ...LIMITS }) {
		this.sender = new Sender(renderer);
		this.helper = hire(worker && whole(worker), here);
		this.keeper = new Keeper([], (it) => this.sender.send(it), limits);
	}

	add(part: Part): void {
		this.keeper.add(part);
	}

	/** To be told of every frame before anybody else: what is seen in it is decided here. */
	update(frame: Frame): void {
		this.frame = frame;
		this.eye = this.follow.step(frame);
		this.keeper.update(this.eye);
	}

	/** Whether all that is wanted from here is seen. */
	get settled(): boolean {
		return !!this.eye && this.keeper.settled(this.eye);
	}

	dispose(): void {
		this.keeper.dispose();
		this.sender.dispose();
		this.helper.end();
	}
}
