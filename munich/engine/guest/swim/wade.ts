// Walking into the water: the same walker as everywhere, on the river's own ground. Nobody falls
// over the edge of a quay or climbs its wall; the deeper, the slower; and the current pushes.
import { isWater, toBank } from '../../lake/place';
import { inLake } from '../../lake/seam';
import { inPlace } from '../../eisbach/plan';
import { atWave } from '../../eisbach/seam';
import { newTouch } from '../../move/solids';
import type { Indoors, Space, Spot } from '../../move/space';
import { clamp, newWish, type Wish } from '../../move/wish';
import { still, waterAt } from '../../water/surface';
import { onPier } from '../kinds/water/shore';
import { onDeck } from '../../riverside/decks';
import type { Waters } from './waters';

/** The highest edge one simply steps down, into water a little higher, and up again. */
const DOWN = 0.62;
const INTO = 0.95;
const UP = 0.55;
/** Metres from the water within which all this counts. */
const BESIDE = 4;

const here = still();
const touch = newTouch();
const smooth = (a: number, b: number, v: number) => {
	const t = clamp((v - a) / (b - a), 0, 1);
	return t * t * (3 - 2 * t);
};

/** How much of one's pace is left, up to the knee, the hips and the chest. */
export const wades = (deep: number): number =>
	1 -
	0.2 * smooth(0.05, 0.25, deep) -
	0.28 * smooth(0.25, 0.6, deep) -
	0.26 * smooth(0.6, 1.2, deep);
/** How much of the river's pace the feet give in to. */
export const pushed = (deep: number): number => 0.42 * smooth(0.45, 1.3, deep) ** 1.4;
/** Whether the river takes one's feet away: deep times fast, as rescuers reckon. */
export const swept = (deep: number, run: number): boolean => deep > 0.62 && deep * run > 1.25;

const slow = newWish();

export class Wading {
	/** The city's space, as somebody meets it who may go into the water. */
	readonly space: Space;
	private readonly room: Indoors;

	constructor(
		private readonly city: Space,
		private readonly waters: Waters
	) {
		this.room = { floor: () => null, free: (x, y, z) => this.free(x, y, z) };
		const { bed } = waters;
		// Everything it does not know better it asks the city.
		this.space = Object.assign(Object.create(city) as Space, {
			rooms: [this.room],
			height: (x: number, z: number) =>
				!onDeck(x, z) && this.wet(x, z) ? bed.ground(x, z) : bed.over(x, z),
			floor: (x: number, y: number, z: number) => {
				const inside = city.inside(x, y, z);
				return inside !== null && inside > y - DOWN ? inside : bed.floor(x, y, z);
			},
			carry: (at: Spot, dt: number) => this.carry(at, dt)
		});
	}

	/** Whether a place belongs to the water: wet, or gravel the river has laid down. */
	private wet(x: number, z: number): boolean {
		return inLake(x, z) ? isWater(x, z) && !onPier(x, z) : this.waters.bed.mine(x, z);
	}

	/** Whether somebody on foot is near enough to the water, and not in a station under it. */
	near(x: number, y: number, z: number): boolean {
		const { bed } = this.waters;
		if (inLake(x, z)) return toBank(x, z) < BESIDE;
		const close = atWave(x, z)
			? [-BESIDE, 0, BESIDE].some((off) => inPlace(x + off, z))
			: !!bed.sheet?.read(x, z) && bed.sheet.here.edge > -BESIDE;
		return close && y > bed.ground(x, z) - 1.2;
	}

	/** The space to walk in from here. Rooms may have been opened since the last step. */
	from(x: number, y: number, z: number): Space {
		if (!this.near(x, y, z)) return this.city;
		const { rooms } = this.space;
		if (rooms.length !== this.city.rooms.length + 1)
			rooms.splice(0, rooms.length, this.room, ...this.city.rooms);
		return this.space;
	}

	private free(x: number, y: number, z: number): boolean | null {
		const { bed } = this.waters;
		if (bed.carried(x, y, z)) return null;
		if (!this.wet(x, z)) {
			if (onDeck(x, z) || inLake(x, z)) return null;
			const up = bed.over(x, z) - y;
			return up > UP && up < 9 ? false : null;
		}
		const g = bed.ground(x, z);
		if (y - g > (waterAt(x, z, 0, here) ? INTO : DOWN) || g - y > UP) return false;
		at.x = x;
		at.y = y + 1;
		at.z = z;
		return this.waters.stands(x, z) && !this.city.nearest(at, 0.28, touch);
	}

	private carry(p: Spot, dt: number): void {
		const w = waterAt(p.x, p.z, 0, here);
		if (!w || this.waters.bed.carried(p.x, p.y, p.z)) {
			this.city.carry(p, dt);
			return;
		}
		const push = pushed(w.level - p.y) * dt;
		p.x += w.flowX * push;
		p.z += w.flowZ * push;
	}

	/** What is left of a wish at this depth of the feet: nobody runs in the water. */
	wish(wish: Wish, deep: number): Wish {
		if (deep < 0.03) return wish;
		const k = wades(deep);
		Object.assign(slow, wish);
		slow.ahead *= k;
		slow.side *= k;
		slow.fast *= 1 - smooth(0.1, 0.5, deep);
		return slow;
	}
}

const at = { x: 0, y: 0, z: 0 };
