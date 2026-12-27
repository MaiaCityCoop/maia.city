// Whoever has the oars or the pedals: what their hands or their eyes ask for reaches the boat.
import { byThumb, handBoat, led } from '../move/lead';
import { headingOf, newPose } from '../move/ride';
import { swing, type Wish } from '../move/wish';
import type { Offer, Place } from './offer';

type Rower = { ride: Offer; body: number; seat: number; yaw: number; swings: number };
const pose = newPose();

/** With two thumbs the bow comes round to where one has turned the eye, and the eye keeps its
 * direction over the lake meanwhile. Backwards and at rest one only looks round. */
export function rows(p: Rower, { face }: Place, wish: Wish, dt: number, time: number): void {
	const bow = p.ride.pose(time, p.body, pose) ? headingOf(pose) : 0;
	const leads = led(wish) && wish.ahead > 0;
	const side = wish.leads ? byThumb(wish.side) : wish.side;
	const asked = leads ? handBoat(swing(-face, p.yaw), p.swings) : side;
	p.ride.work?.(p.seat, wish.ahead, asked, dt, time);
	if (dt <= 0 || !p.ride.pose(time, p.body, pose)) return;
	const by = swing(bow, headingOf(pose));
	p.swings = by / dt;
	if (leads) p.yaw -= by;
}
