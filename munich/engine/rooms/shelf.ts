// Where the files of the rooms come from: one with the baked light, one with photographs if the
// room has any. A room without its light stays shut, so the city opens whatever is missing.
import { load } from '../../city/pack';
import type { Room } from './contract';
import { develop, type Photographs } from './pictures';
import { READY } from './ready';
import type { LightMeta, LightFile } from './store';

export type RoomFiles = { light: LightFile; photographs: Photographs | null };
/** Addresses by name: `asamkirche`, and `asamkirche-pictures` where there are any. */
export type Addresses = Record<string, string>;

export class Shelf {
	private readonly taken = new Map<string, Promise<RoomFiles | null>>();

	constructor(private readonly at: (name: string) => string | undefined) {}

	take(room: Room): Promise<RoomFiles | null> {
		let files = this.taken.get(room.name);
		if (!files) this.taken.set(room.name, (files = this.fetch(room)));
		return files;
	}

	private async fetch(room: Room): Promise<RoomFiles | null> {
		const address = this.at(room.name);
		if (!address) return null;
		try {
			const [light, photographs] = await Promise.all([
				load<LightMeta>(address),
				room.pictures?.length ? this.photographs(room.name) : null
			]);
			return { light, photographs };
		} catch {
			return null;
		}
	}

	private async photographs(name: string): Promise<Photographs | null> {
		const address = this.at(`${name}-pictures`);
		if (!address) return null;
		const { arrays } = await load(address);
		return develop(arrays as Record<string, Uint8Array>);
	}
}

/**
 * The capture tools serve every file of the map's folder by its name, so a room is found beside the
 * terrain. A bundler gives its files other names; the app hands over their addresses instead.
 */
export const beside = (terrain: string): ((name: string) => string | undefined) => {
	const folder = /^(.*\/)terrain\.bin$/.exec(terrain)?.[1];
	return (name) =>
		folder === undefined || !READY.includes(name.replace('-pictures', ''))
			? undefined
			: `${folder}room-${name}.bin`;
};
