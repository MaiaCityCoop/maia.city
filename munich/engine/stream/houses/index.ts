// The houses of a city that comes as one goes: all of them from afar at once, and the near ones with
// faces, cornices, dormers and the relief of their walls, tile by tile, under the lid of all that
// streams. Films, kept versions and computers go on building all houses at once (facades/blocks.ts).
import type { Object3D } from 'three';
import { BLOOM } from '../../air';
import { boxed, thingsMaterial } from '../../facades/roofscape';
import { grain, signs } from '../../facades/textures';
import type { Member } from '../../move/offers';
import type { Frame } from '../../part';
import type { Kit } from '../../parts';
import type { PartName } from '../../solid/register';
import { type Stream, whole } from '../index';
import type { StoneFiles } from '../stone';
import { farMaterial, nearMaterial } from './look';
import type { Addresses, FarMeta, Opened } from './mason';
import { HousePart } from './part';
import { ROOM } from './slim';
import { NearWalls } from './solid';

/** Where the tiles lie, and the script of the worker that builds them. */
export type TileFiles = {
	houses: Addresses;
	/** All that grows (stream/green); without them it is planted as before. */
	green?: Addresses;
	/** The furniture of all streets, one file (stream/street). */
	street?: string;
	ground?: Addresses;
	water?: Addresses;
	/** Bridges and other moulded buildings, set by set (stream/stone). */
	stone?: StoneFiles;
	/** The file of the Kleinhesseloher See, fetched when somebody comes near (lake/sites.ts). */
	lake?: string;
	worker?: string;
};

export class Houses implements Member {
	readonly layer = 'blocks';
	readonly object: Object3D;
	readonly part: HousePart;
	/** The walls around whoever moves (engine/move): it asks this instead of the whole map. */
	readonly indoors: NearWalls;
	private readonly uniforms;

	constructor(
		{ renderer }: Pick<Kit, 'renderer'>,
		private readonly stream: Stream,
		opened: Opened
	) {
		this.uniforms = {
			uGrain: { value: grain() },
			uSigns: { value: signs() },
			uHour: { value: 12 },
			uBloom: { value: 1 }
		};
		const { skins, material } = nearMaterial(renderer, ROOM, this.uniforms);
		const ask = stream.helper.ask.houses;
		this.part = new HousePart(opened, ask, {
			...{ skins, near: material, things: thingsMaterial(), box: boxed() },
			far: farMaterial(opened.paint, this.uniforms.uHour)
		});
		this.indoors = new NearWalls(opened.tiles, (id) => ask.standing(id));
		this.object = this.part.object;
		this.object.name = 'blocks';
		// Whoever gives the plain houses their faces finds them there already.
		this.object.userData.faced = true;
		this.object.add(this.part.samples());
		stream.add(this.part);
	}

	/** Says that a part of the city stands in the place of its houses now, or that it has gone. Then
	 * the plain ones are back in this very frame, as they look from afar, and a little later in full. */
	replace(name: PartName, there: boolean): void {
		this.part.replace(name, there);
		this.stream.keeper.again();
	}

	update(frame: Frame): void {
		this.uniforms.uHour.value = frame.air.hour;
		this.uniforms.uBloom.value = BLOOM[frame.air.season];
		const { eye } = this.stream;
		if (!eye) return;
		this.part.shades(eye.x, eye.z, eye.above);
		this.indoors.update(eye.x, eye.z, Math.hypot(...eye.speed));
	}

	/** Sends the houses as they look from afar, a tile at a step. After that the page holds none of
	 * their numbers. */
	*settle(): Generator<unknown, void> {
		for (const mesh of this.part.distant()) yield* this.stream.sender.send(mesh);
	}

	/** After the stream has let go of whatever it held of them. */
	dispose(): void {
		this.part.dispose();
		for (const { value } of [this.uniforms.uGrain, this.uniforms.uSigns]) value.dispose();
	}
}

/** Opens the houses: fetches what is seen from afar. `there` names the parts that stand for good, in
 * whose place there are no plain houses. */
export async function openHouses(
	kit: Pick<Kit, 'renderer'>,
	stream: Stream,
	{ houses }: TileFiles,
	there: Iterable<PartName> = []
): Promise<Houses> {
	const files = Object.fromEntries(Object.entries(houses).map(([id, at]) => [id, whole(at)]));
	const all = new Houses(kit, stream, await stream.helper.ask.houses.open(files));
	for (const name of there) all.replace(name, true);
	return all;
}
export type { FarMeta };
