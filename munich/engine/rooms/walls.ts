// The city's walls with the rooms' doors open in them: a walker goes in where a room lets them, and
// stops at its pillars and benches instead of at the outline on the map.
import { type Outline, Walls } from '../../city/outlines';

export class OpenWalls extends Walls {
	constructor(
		list: Outline[],
		private readonly rooms: { free(x: number, z: number): boolean | null }
	) {
		super(list);
	}

	override blocks(x: number, z: number, reach = 0.35): boolean {
		return (
			this.shut(x, z) ||
			this.shut(x + reach, z) ||
			this.shut(x - reach, z) ||
			this.shut(x, z + reach) ||
			this.shut(x, z - reach) ||
			this.corner(x, z, reach * 0.71)
		);
	}

	/** Round pillars slip between the four points above, so a room is asked at four more. */
	private corner(x: number, z: number, r: number): boolean {
		const { rooms } = this;
		return (
			rooms.free(x + r, z + r) === false ||
			rooms.free(x + r, z - r) === false ||
			rooms.free(x - r, z + r) === false ||
			rooms.free(x - r, z - r) === false
		);
	}

	private shut(x: number, z: number): boolean {
		const free = this.rooms.free(x, z);
		return free === null ? super.blocks(x, z, 0) : !free;
	}
}
