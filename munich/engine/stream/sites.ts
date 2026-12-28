// A place that is built when somebody comes near and is gone when they have left: the beer garden, a
// monument, later a stadium. It goes through the same door as a tile of houses and holds the same
// lid (keeper.ts), but the page builds it itself, in pieces beside the picture, with the very code
// that builds it in the whole city. In the frame in which it is shown the plain houses give way that
// the map has in its place, and in the one in which it goes they are back.
import type { Material, Object3D } from 'three';
import type { Frame, Part as CityPart } from '../part';
import type { Kit, Listed } from '../parts';
import type { Offers } from '../move/offers';
import { reachOf } from '../pocket';
import type { Road } from '../render/arrival';
import { settle } from '../render/once';
import type { Pass } from '../render/pipeline';
import type { Indoors } from '../move/space';
import type { PartName } from '../solid/register';
import { COMES, SITES, type SiteName } from './budget';
import type { Kind, Part, TileNote } from './contract';
import type { Owned } from './owned';

/** What the city does for a place; engine/standing.ts and the houses are asked for it. */
export type Stage = {
	road: Road;
	/** Knows which materials came with a place. */
	owned: Owned;
	/** The frame that is being drawn, once there is one. */
	frame(): Frame | undefined;
	/** The place joins the city, or leaves it, with all it has to stand on and to bump into. */
	come(part: CityPart & Offers): void;
	go(part: CityPart & Offers): void;
	/** Takes a full-screen step out of the picture that the place put into it. */
	leave(pass: Pass): void;
	/** The plain houses in its place give way, or are back. */
	replace(name: PartName, there: boolean): void;
	/** The bodies it has by the map alone. */
	bodies(name: PartName): Indoors | undefined;
};

type Made = { part: CityPart & Offers; passes: Pass[]; materials: Set<Material> };

const PLACE = 'place';
/** Metres around its spots in which one is beside a place, for the box that says what lies behind. */
const ROUND = 60;

export class Site implements Part {
	readonly here = true;
	readonly name: SiteName;
	readonly kinds: readonly Kind[];
	readonly tiles: readonly TileNote[];
	private readonly made = new Map<Object3D, Made>();

	constructor(
		private readonly listed: Listed,
		private readonly kit: Kit,
		private readonly stage: Stage
	) {
		this.name = listed.name as SiteName;
		const reach = COMES[this.name] ?? reachOf(this.name);
		this.kinds = [{ name: PLACE, reach: () => reach }];
		const spots = listed.at ? [listed.at] : listed.along!;
		const [xs, zs] = [spots.map(([x]) => x), spots.map(([, z]) => z)];
		const box = {
			...{ minX: Math.min(...xs) - ROUND, maxX: Math.max(...xs) + ROUND },
			...{ minZ: Math.min(...zs) - ROUND, maxZ: Math.max(...zs) + ROUND }
		};
		this.tiles = [{ id: this.name, box, spots, bytes: { [PLACE]: SITES[this.name] } }];
	}

	/** Builds all of it even if nobody wants it any more: half a place cannot be thrown away, for it
	 * may have borrowed what it shares with others and not know yet how to give it back. */
	async build(_: string, __: string, still: () => boolean): Promise<Object3D> {
		const { listed, kit, stage } = this;
		let part: CityPart | undefined;
		// Lamps join the picture on the first evening somebody is there, long after this.
		const passes: Pass[] = [];
		const pass: Kit['pass'] = (it) => {
			passes.push(it);
			return kit.pass(it);
		};
		const own: Kit = { ...kit, pass };
		const since = stage.owned.now();
		await stage.road.turn(
			(function* () {
				const making = listed.build(own);
				if ('next' in making) part = yield* making;
				else if (making instanceof Promise) throw new Error(`${listed.name} waits for something`);
				else part = making;
			})()
		);
		const { object } = part!;
		if (listed.layer === 'facades') settle(object);
		// What it draws, and with which material, is often decided in its first frame.
		const frame = stage.frame();
		if (frame) part!.update(frame);
		await stage.road.ready(object, still);
		const materials = stage.owned.take(object, since);
		const whole = Object.assign(part!, { bodies: stage.bodies(this.name) });
		const made = { part: whole, passes, materials };
		if (still()) this.made.set(object, made);
		else this.clear(made);
		return object;
	}

	shown(_: string, __: string, object: Object3D): void {
		this.stage.come(this.made.get(object)!.part);
		this.stage.replace(this.name, true);
	}

	gone(_: string, __: string, object: Object3D, seen: boolean): void {
		const made = this.made.get(object)!;
		this.made.delete(object);
		if (seen) {
			this.stage.replace(this.name, false);
			this.stage.go(made.part);
		}
		this.clear(made);
	}

	private clear({ part, passes, materials }: Made): void {
		for (const pass of passes) this.stage.leave(pass);
		part.dispose();
		this.stage.owned.give(materials);
	}
}
