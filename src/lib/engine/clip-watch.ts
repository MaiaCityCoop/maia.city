// How evenly a film's clips were seen, for the report of the run: a video runs beside the picture's
// own clock, so the time between two pictures of the film says nothing about it.
import type { Trace } from '../../../api/shared';
import { spread } from './trace';

type Video = Pick<HTMLVideoElement, 'seeking' | 'playbackRate'>;

export class ClipWatch {
	#last: number | null = null;
	#gaps: number[] = [];
	#pictures = 0;
	#sent = 0;
	#going = false;
	#kept = 0;
	#sped = 0;

	/** The browser has put a new picture of a video there; `now` is its own time. */
	picture(now: number, seen: boolean) {
		if (seen) {
			this.#pictures++;
			if (this.#last !== null) this.#gaps.push(now - this.#last);
		}
		this.#last = seen ? now : null;
	}
	/** Call when the video in view was held to the film's clock. */
	kept({ seeking, playbackRate }: Video, seen: boolean) {
		if (!seen) return;
		this.#kept++;
		if (seeking && !this.#going) this.#sent++;
		this.#going = seeking;
		if (playbackRate !== 1) this.#sped++;
	}
	/** The film stood: that is no gap. */
	still() {
		this.#last = null;
	}
	went(): Trace['clips'] {
		if (!this.#pictures) return undefined;
		return {
			pictures: this.#pictures,
			gap: spread(this.#gaps),
			sent: this.#sent,
			sped: Math.round((this.#sped / Math.max(this.#kept, 1)) * 100) / 100
		};
	}
}
