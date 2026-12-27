// The body that belongs to a walker, without a picture: it reads what they do, lets the head lean
// and glance, and moves arms and legs. index.ts draws it, the gate watches it.
import type { Offers } from '../offer';
import type { Traveller } from '../travel';
import { type DoingNow, newDoing } from './doing';
import type { Figure } from './figure';
import { type Ground, Tells } from './from';
import { glance, newGlance } from './glance';
import { type Body, bodyOf, newBody } from './somebody';

/** The city as far as a body needs it: move/space.ts, and who gives lifts. */
export type Around = { space: Ground; offers: readonly Offers[] };

export class Follow {
	readonly doing: DoingNow = newDoing();
	readonly tells = new Tells(this.doing);
	readonly eyes = newGlance();
	state: Body = newBody();
	/** How tall they are against 1.80 m. */
	scale = 1;

	/**
	 * One step, after the walker's own and before the camera is placed: `t.m.cam` may lean a little.
	 * Null while the eye is not in the head and nothing of the body is to be seen.
	 */
	step(t: Traveller, time: number, dt: number, town: Around): Figure | null {
		const { tells, eyes, doing } = this;
		const { cam, calm, view } = t.m;
		if (view.zoom < 0.004) {
			const leans = tells.leans(t, time);
			glance(eyes, cam, tells.matters(t, time, town.offers), leans, tells.face, dt, calm);
		}
		if (!tells.tell(t, time, town.space)) return null;
		return bodyOf(this.state, doing, dt, this.scale);
	}
}
