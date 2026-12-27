// The standing wave under the bridge as somebody meets it on foot: a board leans at the deck, one
// takes it, waits for one's turn, jumps in and rides until the water has one. How that goes belongs
// to play/surf (ride/walker.ts); here it becomes one more thing the one key offers.
import { glide, stand } from '../../move/mover';
import type { Cam, Wish } from '../../move/wish';
import type { Surfing } from '../../play/surf/ride/surfing';
import { Surfer } from '../../play/surf/ride/walker';
import type { Say, Traveller } from '../travel';

export class Wave {
	private readonly surfer: Surfer;

	constructor(readonly surfing: Surfing) {
		this.surfer = new Surfer(surfing);
	}

	/** Whether somebody has the board now: then nothing else moves them. */
	get on(): boolean {
		return this.surfing.phase !== 'none';
	}

	/** Lets go of the board at once: one is going somewhere else. */
	drops(): void {
		this.surfing.phase = 'none';
		this.surfing.board_ = null;
	}

	/** Says what the key would do, once everything else has had its say. */
	offers({ m, on, say }: Traveller): void {
		if (on || say.does || m.way !== 'foot' || m.view.zoom > 0 || m.aim > 0) return;
		if (!this.surfing.nearest(m.walker.x, m.walker.z)) return;
		m.hint = tell(say, 'board') as never;
	}

	/** Whether this press takes the board. */
	takes({ say }: Traveller, wish: Wish): boolean {
		return wish.act && say.does === 'board' && say.kind === 'surfboard';
	}

	/** One step with the board. Afterwards one stands on the deck or on the bank, soaked. */
	step({ m, say }: Traveller, wish: Wish, dt: number, time: number): Cam {
		const { does, cam, left } = this.surfer.step(wish, dt, time, m.cam);
		if (left) {
			glide(m, 0.8);
			stand(m, left.x, left.y, left.z, left.yaw);
		} else if (cam) Object.assign(m.cam, cam);
		m.hint = tell(say, left ? '' : does) as never;
		return m.cam;
	}
}

function tell(say: Say, does: string): Say {
	say.does = does;
	say.kind = 'surfboard';
	say.line = say.to = say.stop = '';
	return say;
}
