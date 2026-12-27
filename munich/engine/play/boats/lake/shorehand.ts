// The one who works at the hire. She waits on the southern pier with an eye on the lake; when
// somebody wants to step into a boat or out of it she comes over and holds out a hand.
import { Matrix4 } from 'three';
import { HIRE, LEVEL } from '../../../lake/place';
import { swing } from '../../../move/wish';
import type { Crew } from '../crew/crew';
import { type Helping, stand } from '../crew/poses';
import { floatMatrix, newFloat } from './float';

const PACE = 1.25;
const SEED = 90210;

export class Shorehand {
	private readonly at = newFloat();
	private readonly matrix = new Matrix4();
	private readonly help: Helping = { reach: 0, walked: 0, walking: 0 };
	private readonly post: { x: number; z: number; yaw: number };

	constructor() {
		const pier = HIRE.piers[0]!;
		const [a, b] = [pier.at(-2)!, pier.at(-1)!];
		// A third of the way out, near the edge where the rowing boats lie.
		const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
		const [ux, uz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
		this.post = {
			x: a[0] + ux * long * 0.3 - uz * 0.55,
			z: a[1] + uz * long * 0.3 + ux * 0.55,
			yaw: Math.atan2(ux, -uz) + 0.5
		};
		Object.assign(this.at, this.post, { y: HIRE.deck });
	}

	/** `guest` is who wants to step in or out next to her, `reach` how much a hand is wanted. */
	update(
		dt: number,
		time: number,
		eye: { x: number; y: number; z: number },
		guest: { x: number; z: number; toX: number; toZ: number } | null,
		reach: number,
		crew: Crew,
		who: number
	): void {
		const { at, help, post } = this;
		const goal = guest ?? post;
		const [dx, dz] = [goal.x - at.x, goal.z - at.z];
		const far = Math.hypot(dx, dz);
		const go = Math.min(PACE * dt, far);
		if (far > 0.05) {
			at.x += (dx / far) * go;
			at.z += (dz / far) * go;
		}
		help.walked += go;
		const ease = 1 - Math.exp(-dt * 6);
		help.walking += ((far > 0.15 ? 1 : 0) - help.walking) * ease;
		help.reach += ((far > 0.6 ? 0 : reach) - help.reach) * (ease * 0.6);
		const face =
			far > 0.15
				? Math.atan2(dx, -dz)
				: guest
					? Math.atan2(guest.toX - at.x, -(guest.toZ - at.z))
					: post.yaw + 0.25 * Math.sin(time * 0.11);
		// A body faces backwards in a boat's frame.
		at.yaw += swing(at.yaw, face + Math.PI) * ease;
		floatMatrix(at, this.matrix);
		stand(crew.body(who), help, SEED, time);
		crew.put(who, this.matrix, Math.hypot(eye.x - at.x, eye.y - LEVEL - 1.4, eye.z - at.z));
	}
}
