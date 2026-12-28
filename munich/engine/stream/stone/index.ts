// Opens a set of buildings of stone (bridges, landmarks) in a small city: as they look from afar they
// are all there before the first picture, and whatever is near gets its small parts and its bodies as
// one goes (part.ts). Computers, films and gates mould them as before.
import type { Object3D } from 'three';
import { hasSheet, type Lamps, masonry } from '../../landmarks/material';
import type { Turn } from '../../part';
import type { Kit } from '../../parts';
import type { Weight } from '../contract';
import { type Stream, whole } from '../index';
import type { Addresses } from './carver';
import { StonePart } from './part';

export type { Addresses } from './carver';
/** The files of every set by its name. */
export type StoneFiles = Readonly<Record<string, Addresses>>;

export type Stones = { part: StonePart; object: Object3D; lamps: Lamps; dispose(): void };

/** `set` is a folder of assets/tiles/stone, `most` its line in the table of the lid. */
export async function openStone(
	{ renderer, turn }: Pick<Kit, 'renderer'> & { turn: Turn },
	stream: Stream,
	set: string,
	files: Addresses,
	most?: Weight
): Promise<Stones> {
	const at = Object.fromEntries(Object.entries(files).map(([id, it]) => [id, whole(it)]));
	const { stone } = stream.helper.ask;
	const opened = await stone.open(set, at);
	const painted = hasSheet(renderer) ? undefined : await stone.paint();
	return turn(function* () {
		const stuff = masonry(renderer, painted);
		yield;
		const part = new StonePart(set, opened, stone, stuff.material, most);
		for (const it of part.distant()) yield* stream.sender.send(it);
		stream.add(part);
		return stonesOf(part, stuff);
	});
}

/** What is handed out is made here and not above: there it would hold all that was fetched for as
 * long as the city stands, 19 MB of lists that lie on the card already. */
function stonesOf(
	part: StonePart,
	{ material, lamps, texture }: ReturnType<typeof masonry>
): Stones {
	const dispose = () => {
		part.dispose();
		material.dispose();
		texture.dispose();
	};
	return { part, object: part.object, lamps, dispose };
}
