// The low railing between the ways and the water, as whoever walks meets it: every rail that
// furniture.ts draws, from post to post.
import { type Body, box } from '../../body';
import { groundAt } from '../place';
import { posts } from './furniture';
import type { Plan } from './plan';

/** Half as thick as a post, and as tall. */
const [THICK, TALL] = [0.04, 0.72];

export const railBodies = (plan: Plan): Body[] =>
	posts(plan).rails.map(([[ax, az], [bx, bz]]) => {
		const [x, z] = [(ax + bx) / 2, (az + bz) / 2];
		const half = Math.hypot(bx - ax, bz - az) / 2 + THICK;
		return box(
			'railing',
			[x, groundAt(x, z), z],
			[half, THICK, TALL],
			Math.atan2(bz - az, bx - ax)
		);
	});
