// A room set in the city: from its own metres to the city's and back, and where one may walk in it.
import { Matrix4 } from 'three';
import type { HeightAt } from '../../city/height';
import { within } from '../../city/outlines';
import type { Door, Room, V2 } from './contract';

const RAD = Math.PI / 180;

/** How far a point is before a door (positive) or past it, and how far to its side. */
export const atDoor = ({ at, out }: Door, x: number, z: number): V2 => [
	(x - at[0]) * out[0] + (z - at[2]) * out[1],
	(x - at[0]) * out[1] - (z - at[2]) * out[0]
];

export class Stand {
	/** The floor's height in the city. */
	readonly y: number;
	readonly toCity = new Matrix4();
	readonly toRoom = new Matrix4();
	private readonly sin: number;
	private readonly cos: number;
	private readonly box: [number, number, number, number];

	constructor(
		readonly room: Room,
		height: HeightAt
	) {
		const { door, heading, rise } = room.place;
		this.sin = Math.sin(heading * RAD);
		this.cos = Math.cos(heading * RAD);
		// The street before the door, not the ground under the wall.
		this.y = height(door[0] - this.sin * 2, door[1] + this.cos * 2) + rise;
		this.toCity.makeRotationY(-heading * RAD).setPosition(door[0], this.y, door[1]);
		this.toRoom.copy(this.toCity).invert();
		const porches = room.doors.map(({ at, out, porch, w }): V2[] => {
			const [x, z] = [at[0] + out[0] * porch, at[2] + out[1] * porch];
			return [
				[x - w, z - w],
				[x + w, z + w]
			];
		});
		const all = [...room.outline, ...porches.flat()];
		const xs = all.map((p) => p[0]);
		const zs = all.map((p) => p[1]);
		this.box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
	}

	local(x: number, z: number): V2 {
		const [dx, dz] = [x - this.room.place.door[0], z - this.room.place.door[1]];
		return [dx * this.cos + dz * this.sin, dz * this.cos - dx * this.sin];
	}

	city(x: number, z: number): V2 {
		const [a, b] = this.room.place.door;
		return [a + x * this.cos - z * this.sin, b + x * this.sin + z * this.cos];
	}

	/** True when a point of the room lies near enough to ask anything else about it. */
	private near(x: number, z: number): boolean {
		const [a, b, c, d] = this.box;
		return x > a && x < c && z > b && z < d;
	}

	/** Metres of the floor over the room's 0, or null outside. Doorways belong to the room. */
	floor(x: number, z: number): number | null {
		if (!this.near(x, z)) return null;
		if (!within(this.room.outline, x, z)) return this.doorway(x, z) ? 0 : null;
		let y = 0;
		for (const level of this.room.levels ?? []) if (within(level.ring, x, z)) y = level.y;
		return y;
	}

	/** In the thickness of the wall under a door, from the leaves to the room. */
	private doorway(x: number, z: number): boolean {
		return this.room.doors.some((door) => {
			const [before, aside] = atDoor(door, x, z);
			return before <= 0 && before > -door.deep - 0.05 && Math.abs(aside) < door.w / 2;
		});
	}

	/** Before a door, where the map still draws the building. */
	private porch(x: number, z: number): boolean {
		return this.room.doors.some((door) => {
			const [before, aside] = atDoor(door, x, z);
			return before > 0 && before < door.porch && Math.abs(aside) < door.w / 2;
		});
	}

	/** Whether a point of the room can be walked on; null when the room has no say there. */
	free(x: number, z: number): boolean | null {
		if (!this.near(x, z)) return null;
		if (this.floor(x, z) === null) return this.porch(x, z) ? true : null;
		const { pillars = [], blocks = [] } = this.room;
		for (const { at, r } of pillars) if (Math.hypot(x - at[0], z - at[1]) < r) return false;
		return !blocks.some((ring) => within(ring, x, z));
	}

	/** Metres an eye stands past the nearest door it could have come through; negative outside. */
	past(x: number, y: number, z: number): number {
		if (y < -1 || y > this.room.height + 1 || !this.near(x, z)) return -1;
		let nearest = Infinity;
		let best = -1;
		for (const door of this.room.doors) {
			const [before, aside] = atDoor(door, x, z);
			const off = Math.max(Math.abs(aside) - door.w / 2, 0);
			const far = Math.hypot(before, off);
			if (far < nearest) [nearest, best] = [far, off > 0 ? far : -before];
		}
		return this.floor(x, z) === null ? -1 : Math.max(best, 0);
	}
}
