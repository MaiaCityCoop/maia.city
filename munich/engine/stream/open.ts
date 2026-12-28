// Opens all that streams in a small city: its houses first, for they are what one sees, and the
// places that come and go. Whoever moves another part over adds it here (STREAMING.md).
import type { Box } from '../../city/geo';
import { railBed } from '../giesing/rails';
import type { Shade } from '../meadow/city';
import { brought } from '../move/comings';
import type { Files } from '../opening';
import type { Air, Turn } from '../part';
import type { Kit, Listed } from '../parts';
import { Afar } from '../afar';
import type { Arrival } from '../render/arrival';
import type { Pipeline } from '../render/pipeline';
import { bodiesOfPart, type PartName } from '../solid/register';
import type { Standing } from '../standing';
import { rising, type SiteName, SITES, streams } from './budget';
import { type Ground, openGround } from './ground';
import { type Growing, openGrowing } from './growing';
import { type Houses, openHouses } from './houses';
import { Stream } from './index';
import { Owned } from './owned';
import { Site, type Stage } from './sites';
import { openRivers, type Rivers } from './water';

/** The city as far as something that streams needs it. */
type Into = { arrival: Arrival; standing: Standing; pipeline: Pipeline; kit?: Kit; air: Air };
/** Every tree of the map, for the grass under it. */
type Trees = { shades: Shade[] };
export type Opened = {
	stream: Stream;
	houses: Houses;
	grown: Growing;
	ground?: Ground;
	rivers?: Rivers;
};

/** `kit` is what the parts of the city are built from, but with the whole map, uncut: whatever comes
 * later stands where nobody was when the page opened. */
export async function openStream(
	kit: Kit,
	files: Files,
	parts: readonly Listed[],
	{ arrival, standing, pipeline, kit: own, air }: Into,
	{ shades }: Trees
): Promise<Opened | undefined> {
	const { renderer, comes } = kit;
	if (!streams(files)) return undefined;
	const stream = new Stream(renderer, files.tiles!.worker);
	const { ground: paved, water } = files.tiles!;
	const { baked, height, pass, scene, small } = kit;
	// Bridges are left out of the list of what is built, and are there all the same.
	const risen: ReadonlySet<PartName> = new Set(rising(files.tiles!.stone));
	const left = new Set([...kit.left!].filter((name) => !risen.has(name)));
	const turn: Turn = (work) => arrival.turn(work);
	const site = { renderer, height, turn, shades, streets: baked.streets };
	const ground = paved && (await openGround(site, stream, paved));
	const wave = !left.has('Eisbach wave');
	const south = !left.has('Isar walk, south') || !!comes?.has('Isar walk, south');
	const map = ground && ((near: (box: Box) => boolean) => ground.mapIn(near));
	const bed = { renderer, scene, height, pass, turn, wave, south, map };
	const rivers = water && (await openRivers(bed, stream, water));
	// The northern walk has read the map of the rivers already, and nobody else asks for it.
	if (rivers) own!.baked.water = baked.water = undefined;
	// It is fetched while the houses are laid out, so nobody waits longer for it.
	const begun = small && rivers?.begin(small);
	const stays = parts.map(({ name }) => name).filter((name) => !left.has(name));
	const houses = await openHouses(kit, stream, files.tiles!, stays);
	await arrival.turn(() => houses.settle());
	const grown = await openGrowing(kit, stream, files.tiles!, {
		turn,
		there: stays,
		season: air.season
	});
	if (grown.bridges) ground?.meadow.onGreen(grown.bridges.turf, '1.0');
	own!.furnished = !!grown.street;
	// Whoever walks asks the tiles for walls (Houses.indoors), and what grows and stands along the
	// streets for its bodies, so the register leaves them out.
	own!.left = new Set<PartName>([...left, 'houses', ...grown.solid]);
	// What stands for good for the places that come: their small shapes, their rides and their games.
	const afar = new Afar(kit);
	void arrival.show([standing.join(afar), standing.join(afar.stadium)]);
	const gives = (name: SiteName, there: boolean) => {
		houses.replace(name, there);
		grown.replace(name, there);
	};
	for (const name of afar.instead) gives(name, true);
	const { list } = kit.walls;
	const stage: Stage = {
		owned: new Owned(),
		road: arrival.road,
		frame: () => stream.frame,
		come: (part) => standing.come(part),
		go: (part) => standing.go(part),
		leave: (pass) => pipeline.leave(pass),
		replace(name, there) {
			// A piece of a place has nothing of the map in its stead.
			if (name in SITES && !afar.instead.includes(name as never)) gives(name as SiteName, there);
			afar.replace(name, there);
		},
		bodies: (name) => brought(bodiesOfPart(name, { height: kit.height, list, baked: kit.baked }))
	};
	// The page lets go of the map's ground (forget in opening.ts); the rails in Giesing need theirs later.
	const kept = { ...baked, ground: railBed(baked) };
	const asks = files.tiles!.worker ? stream.helper.ask.places : undefined;
	const later = { ...kit, baked: kept, asks };
	for (const it of parts)
		if (comes?.has(it.name) && it.name in SITES) stream.add(new Site(it, later, stage));
	await begun;
	return { stream, houses, grown, ground, rivers };
}
