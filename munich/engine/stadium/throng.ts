// Whoever sits or stands in the stands is somebody one cannot walk through, and while a match is on
// the grass belongs to the players. Who is there follows from the hour alone, as in crowd/folk.ts.
import type { Space } from '../move/space';
import { fullOf } from './crowd/when';
import { matchSecond, stageAt } from './match/clock';
import { placesNear } from './near';
import { LEVEL, looks, PITCH, toCity, toStadium, TURN } from './plan/frame';
import { lot, type Place, standOf } from './plan/places';

/** Half a body from chest to back and from side to side. */
const [THICK, WIDE] = [0.1, 0.13];
/** Whoever sits draws in the knees for somebody who wants past, and leans back this far. */
const LEANS = 0.1;
/** Half the width of whoever walks: engine/move/walk.ts. */
const WALKER = 0.3;
const REACH = 1.6;

/** The grass: shut while somebody plays, but whoever stands on it already may leave. */
export const turf = { shut: false, inside: false };
/** Metres beyond the lines that belong to the match, and how high above it one is out of it. */
const [BESIDE, OVER] = [1, 2.5];
export const onTurf = (x: number, y: number, z: number): boolean =>
	Math.abs(x) < PITCH.long / 2 + BESIDE && Math.abs(z) < PITCH.wide / 2 + BESIDE && y < OVER;

/** Seconds for which a seat that is offered stays free. */
const WHILE = 600;

export class Throng {
	private full = 0;
	private soon = 0;
	private readonly list: Place[] = [];

	/** The hour of the city: it says who has come, and whether anybody plays. */
	to(time: number, hour: number): void {
		this.full = fullOf(hour, time);
		this.soon = Math.max(this.full, fullOf(hour, time + WHILE));
		turf.shut = stageAt(matchSecond(hour, time)) !== 'empty';
	}

	/** Whether somebody has this place now. */
	readonly here = (p: Place): boolean => lot(p, 1) < this.full;
	/** Whether a visitor may have it: nobody sits there, and nobody comes for it in a while. */
	readonly spare = (p: Place): boolean => lot(p, 1) >= this.soon;

	/** People round a walker as boxes nobody walks through, in the manner of engine/move/yard.ts. */
	crowd(space: Space, x: number, z: number): void {
		const [a, b] = toStadium(x, z);
		for (const p of placesNear(a, b, REACH, this.list)) {
			if (!this.here(p)) continue;
			const [ax, az] = looks(p.face);
			const back = p.kind === 'seat' ? LEANS : 0;
			const [px, pz] = toCity(p.x - ax * back, p.z - az * back);
			const [fx, fz] = looks(p.face + TURN);
			// Whoever has just come and stands where one stands oneself does not hold one fast.
			const [dx, dz] = [x - px, z - pz];
			const deep = Math.abs(dx * fx + dz * fz) < THICK + WALKER;
			if (deep && Math.abs(dx * fz - dz * fx) < WIDE + WALKER) continue;
			const box = (space.boxes[space.crowded++] ??= {
				...{ x: 0, y: 0, z: 0, fx: 0, fz: 0, half: 0, wide: 0, tall: 0 }
			});
			// Over the heads of the row below one walks freely.
			const tall = standOf(p.stand).rise * 0.9;
			Object.assign(box, { x: px, y: LEVEL + p.y, z: pz, fx, fz, half: THICK, wide: WIDE, tall });
		}
	}

	parked(): number {
		return -1;
	}
}
