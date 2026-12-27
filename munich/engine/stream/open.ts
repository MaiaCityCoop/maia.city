// Opens all that streams in a small city: its houses first, for they are what one sees, and the
// places that come and go. Whoever moves another part over adds it here (STREAMING.md).
import { brought } from '../move/comings';
import type { Files } from '../opening';
import type { Kit, Listed } from '../parts';
import type { Arrival } from '../render/arrival';
import type { Pipeline } from '../render/pipeline';
import { bodiesOfPart, type PartName } from '../solid/register';
import type { Standing } from '../standing';
import { streams } from './budget';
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
	const { list } = kit.walls;
	const stage: Stage = {
		road: arrival.road,
		owned: new Owned(),
		frame: () => stream.frame,
		come: (part) => standing.come(part),
		go: (part) => standing.go(part),
		leave: (pass) => pipeline.leave(pass),
		replace: (name, there) => houses.replace(name, there),
		bodies: (name) => brought(bodiesOfPart(name, { height: kit.height, list, baked: kit.baked }))
	};
	for (const it of parts) if (comes?.has(it.name)) stream.add(new Site(it, kit, stage));
	return { stream, houses };
}
