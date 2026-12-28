// Opens all that streams in a small city: its houses first, for they are what one sees, and the
// places that come and go. Whoever moves another part over adds it here (STREAMING.md).
import { railBed } from '../giesing/rails';
import { brought } from '../move/comings';
import type { Files } from '../opening';
import type { Kit, Listed } from '../parts';
import { Afar } from '../places/afar';
import type { Arrival } from '../render/arrival';
import type { Pipeline } from '../render/pipeline';
import { bodiesOfPart, type PartName } from '../solid/register';
import type { Standing } from '../standing';
import { type SiteName, SITES, streams } from './budget';
import { type Houses, openHouses } from './houses';
import { Stream } from './index';
import { Owned } from './owned';
import { Site, type Stage } from './sites';

/** The city as far as something that streams needs it. */
type Into = { arrival: Arrival; standing: Standing; pipeline: Pipeline; kit?: Kit };
export type Opened = { stream: Stream; houses: Houses };

/** `kit` is what the parts of the city are built from, but with the whole map, uncut: whatever comes
 * later stands where nobody was when the page opened. */
export async function openStream(
	kit: Kit,
	files: Files,
	parts: readonly Listed[],
	{ arrival, standing, pipeline, kit: own }: Into
): Promise<Opened | undefined> {
	const { renderer, comes } = kit;
	if (!streams(files)) return undefined;
	const stream = new Stream(renderer, files.tiles!.worker);
	const stays = parts.map(({ name }) => name).filter((name) => !kit.left!.has(name));
	const houses = await openHouses(kit, stream, files.tiles!, stays);
	await arrival.turn(() => houses.settle());
	// Whoever walks asks the tiles for walls (Houses.indoors), so the register leaves them out.
	own!.left = new Set<PartName>([...own!.left!, 'houses']);
	// What stands for good for the places that come: their small shapes, their rides and their games.
	const afar = new Afar(kit);
	void arrival.show([standing.join(afar), standing.join(afar.stadium)]);
	for (const name of afar.instead) houses.replace(name, true);
	const { list } = kit.walls;
	const stage: Stage = {
		road: arrival.road,
		owned: new Owned(),
		frame: () => stream.frame,
		come: (part) => standing.come(part),
		go: (part) => standing.go(part),
		leave: (pass) => pipeline.leave(pass),
		replace(name, there) {
			// A piece of a place has no houses of the map in its stead.
			if (name in SITES && !afar.instead.includes(name as never))
				houses.replace(name as SiteName, there);
			afar.replace(name, there);
		},
		bodies: (name) => brought(bodiesOfPart(name, { height: kit.height, list, baked: kit.baked }))
	};
	// The page lets go of the map's ground (forget in opening.ts); the rails in Giesing need theirs later.
	const baked = { ...kit.baked, ground: railBed(kit.baked) };
	const later = { ...kit, baked, asks: files.tiles!.worker ? stream.helper.ask.places : undefined };
	for (const it of parts) if (comes?.has(it.name)) stream.add(new Site(it, later, stage));
	return { stream, houses };
}
