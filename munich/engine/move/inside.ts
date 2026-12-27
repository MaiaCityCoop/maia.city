// What a passenger sees of a tram or a bus from within: the car they are in, the ones before and
// behind it, and the people in the seats, who all lean the same way when the driver brakes.
import { Matrix4, Vector3 } from 'three';
import { clothOf } from '../traffic/look/stuff';
import { GIVE, type Rider } from './aboard';
import { fellowsOf, MOST } from './fellows';
import { frameOf, type Garage, insideOf } from './garage';
import { INKS, INSIDE, LIT } from './paint';
import { newPose } from './ride';
import { FIGURES, SITTING } from './things/fellow';

/** The longest thing of the street has four bodies. */
const BODIES = 4;
/** How many places of the garage all this takes. */
export const PLACES = BODIES * (1 + MOST);

const pose = newPose();
const car = new Matrix4();
const one = new Matrix4();
const turn = new Matrix4();
const UP = new Vector3(0, 1, 0);

export const figureOf = (stands: boolean, share: number): string => {
	const i = stands
		? SITTING + Math.floor(share * (FIGURES.length - SITTING))
		: Math.floor(share * SITTING);
	return `fellow ${i}`;
};

export class Inside {
	constructor(
		private readonly garage: Garage,
		private readonly first: number
	) {
		for (let i = 0; i < PLACES; i++) {
			garage.turn(first + i, INSIDE + LIT, 0, 0, 0);
			garage.write(first + i, INKS);
		}
	}

	/** Nobody inside means that nothing is drawn. */
	update(r: Rider | null, now: number): void {
		// Trams and buses of the street have nothing inside; trains bring their own seats.
		const bare = r && (r.ride.kind === 'tram' || r.ride.kind === 'bus') ? r : null;
		for (let k = 0; k < BODIES; k++) {
			const cabin = bare?.ride.cabins[k];
			const there = !!cabin && Math.abs(k - bare!.body) < 3 && bare!.ride.pose(now, k, pose);
			this.garage.show(this.first + k, there ? insideOf(cabin!) : '');
			if (there) this.garage.put(this.first + k, frameOf(pose, 0, car));
			this.people(there ? bare : null, k, now);
		}
	}

	private people(r: Rider | null, body: number, now: number): void {
		const { garage } = this;
		const list = r ? fellowsOf(r.ride, body) : [];
		const up = r ? r.ride.cabins[body]!.floor.up : 0;
		// The push of the ride, back from how far it moves the one who looks.
		const push = r ? 0.02 / (r.seat >= 0 ? GIVE.seated : GIVE.standing) : 0;
		for (let i = 0; i < MOST; i++) {
			const id = this.first + BODIES + body * MOST + i;
			const f = list[i];
			garage.show(id, f ? figureOf(f.stands, f.figure) : '');
			if (!f) continue;
			const idle = 0.03 * Math.sin(now * 0.4 + f.cloth * 40);
			one.makeTranslation(f.left, up + (f.stands ? 0 : 0.045), f.ahead - (f.stands ? 0 : 0.05));
			// They tip over their feet or their seat: ahead when it brakes, outward in a curve.
			one.multiply(turn.makeRotationX(r!.swayAhead * push));
			one.multiply(turn.makeRotationZ(-r!.swayLeft * push));
			one.multiply(turn.makeRotationAxis(UP, -f.turn + idle));
			garage.dress(id, clothOf(f.cloth), 0.5);
			garage.put(id, one.premultiply(car));
		}
	}
}
