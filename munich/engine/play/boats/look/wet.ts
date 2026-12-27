// Water in the air, rings on the lake and white water: what oars and paddles leave behind them.
import { chance } from '../../../people/random';
import { END } from '../model/pedalboat';
import { Churn } from './churn';
import { Drops } from './drops';
import { Rings } from './rings';

/** Seconds between two throws of the paddle wheel. */
const THROW = 0.13;

export class Wet {
	readonly drops = new Drops();
	readonly rings = new Rings();
	readonly churn = new Churn();
	readonly meshes = [this.churn.mesh, this.rings.mesh, this.drops.mesh] as const;

	/** Behind a pedal boat that goes `speed` metres a second; `work` is how hard they pedal. */
	paddle(
		x: number,
		z: number,
		yaw: number,
		speed: number,
		work: number,
		time: number,
		near: boolean
	): void {
		this.churn.put(x, z, yaw, work);
		if (!near || work < 0.25) return;
		const [ax, az] = [Math.sin(yaw), -Math.cos(yaw)];
		const last = Math.floor(time / THROW);
		for (let k = 0; k < 5; k++) {
			const n = last - k;
			const age = time - n * THROW;
			const back = END + 0.06 + speed * age;
			const side = (chance(n, 5) - 0.5) * 0.42;
			this.drops.splash(x - ax * back - az * side, z - az * back + ax * side, age, n, work * 0.6);
		}
	}

	done(): void {
		this.drops.done();
		this.rings.done();
		this.churn.done();
	}

	dispose(): void {
		this.drops.dispose();
		this.rings.dispose();
		this.churn.dispose();
	}
}
