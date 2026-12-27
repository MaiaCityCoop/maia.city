// The light of a station as one eye sees it, from the pavement down to the platform. Real daylight
// is a hundred times as strong as the lamps below, and no single exposure shows both. An eye that
// looks into a stairwell gets along all the same, so by day the lamps count for more down here:
// from the street one sees them burn, and at the foot of the stairs the day no longer blinds.
import type { Light } from '../sky/light';
import type { Air } from '../part';
import { Hall } from '../rooms/hall';
import type { RoomLight } from '../rooms/mix';
import { aimSun, outsideOf } from '../rooms/uniforms';

/** City units per lux of a lamp by day; the street counts 0.0001 then. */
const BY_DAY = 6.2e-3;
/**
 * How much more a lamp counts for whoever still stands in the sun: an eye that looks down a dark
 * stairwell gets used to that part of its picture. On the way down it fades with the glare.
 */
const PEEKED = 1.5;
/** Metres under the street at which an eye begins to get used to a station, and where it has. */
export const USED: readonly [number, number] = [0.1, 2.2];

export const smooth = (a: number, b: number, v: number): number => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};
/** How far an eye gets used to a room's own colour: red ceilings do not paint the walls for long. */
const USED_TO = 0.72;

/** What a lux below the street is in the city's units: at night the same as above. */
export const luxBelow = (night: number): number =>
	(BY_DAY ** 4 + (1e-4 * 160 ** Math.min(Math.max(night, 0), 1)) ** 4) ** 0.25;

/** The same for an eye so many metres below the street. */
export const luxSeen = (night: number, deep: number): number =>
	luxBelow(night) *
	(1 + PEEKED * (1 - Math.min(Math.max(night, 0), 1)) * (1 - smooth(...USED, deep)));

export class StationHall extends Hall {
	/** Metres below the street the eye stands that looks at it. */
	deep = 0;
	private readonly balance = [1, 1, 1];
	private balanced = false;

	/** The mean colour of the lamps' light at the height of eyes, taken back by most of itself. */
	private look(baked: RoomLight): void {
		const c = baked.colours.fill(0);
		baked.meta.sets.forEach(({ name }, s) => {
			if (name === 'candles' || name === 'lamps') c.fill(1, s * 3, s * 3 + 3);
		});
		baked.update(0);
		const [min, size, cell] = [baked.meta.min, baked.meta.size, baked.meta.cell];
		const sum = [0, 0, 0];
		for (let i = 0; i < size[0]; i += 2)
			for (let k = 0; k < size[2]; k += 2) {
				const at = baked.at([min[0] + (i + 0.5) * cell, 1.6, min[2] + (k + 0.5) * cell]);
				at.toArray().forEach((v, ch) => {
					sum[ch]! += v;
				});
			}
		const [r, g, b] = sum as [number, number, number];
		const grey = 0.21 * r + 0.72 * g + 0.07 * b;
		if (grey > 0)
			sum.forEach((v, ch) => {
				this.balance[ch] = (grey / Math.max(v, grey * 0.1)) ** USED_TO;
			});
		this.balanced = true;
	}

	/** As a room does it, with the lamps' own scale; the sun falls through the openings itself. */
	override shine(light: Light, air: Air, slack = 0.015): boolean {
		const { outside: o, uniforms: u, light: baked, room } = this;
		outsideOf(light, air, o);
		o.lux = luxSeen(air.night, this.deep);
		aimSun(u, this.stand, room.windows, o);
		u.uLamps.value = u.uCandles.value = o.lux;
		if (!baked) return false;
		// The first look leaves a mix in which a lamp counts for one, sixty times too much by night:
		// the true one has to stand before anybody sees the room, not bit by bit over nine frames.
		const first = !this.balanced;
		if (first) this.look(baked);
		const c = baked.colours.fill(0);
		baked.meta.sets.forEach(({ name }, s) => {
			if (name === 'sky') o.sky.toArray(c, s * 3);
			else if (name === 'land') o.land.toArray(c, s * 3);
			else if (name === 'candles' || name === 'lamps')
				this.balance.forEach((v, ch) => {
					c[s * 3 + ch] = o.lux * v;
				});
		});
		return baked.update(first ? 0 : slack);
	}
}
