// A place that is built when somebody comes near and is gone when they have left: the beer garden, a
// monument, later a stadium. It goes through the same door as a tile of houses and holds the same
// lid (keeper.ts), but the page builds it itself, in pieces beside the picture, with the very code
// that builds it in the whole city. In the frame in which it is shown the plain houses give way that
// the map has in its place, and in the one in which it goes they are back.
import type { Material, Object3D } from 'three';
import type { Frame, Part as CityPart } from '../part';
import type { Kit, Listed, Place } from '../parts';
import type { Offers } from '../move/offers';
import { reachOf } from '../pocket';
import type { Road } from '../render/arrival';
import { settle } from '../render/once';
import type { Pass } from '../render/pipeline';
import type { Indoors } from '../move/space';
import type { PartName } from '../solid/register';
import { raised } from './asked';
import { COMES, type PieceName, PIECES, SITES, type SiteName } from './budget';
import type { Kind, Part, TileNote } from './contract';
import type { Owned } from './owned';
import { PLACE, type Piece } from './pieces';

/** Of what gives way to a place the houses, or all the rest: what grows there by the map. */
export type Half = 'houses' | 'rest';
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
	/** The plain houses in its place and its small shape give way, or are back; with `only` just one
	 * half of what the map has there does. */
	replace(name: PartName | PieceName, there: boolean, only?: Half): void;
	/** The bodies it has by the map alone. */
	bodies(name: PartName): Indoors | undefined;
};

type Made = { part: CityPart & Offers; passes: Pass[]; materials: Set<Material> };

/** Metres around its spots in which one is beside a place, for the box that says what lies behind. */
const ROUND = 60;

/** The box and the spots of something that stands at a few of them. */
function around(spots: readonly Place[]): Pick<TileNote, 'box' | 'spots'> {
	const [xs, zs] = [spots.map(([x]) => x), spots.map(([, z]) => z)];
	const box = {
		...{ minX: Math.min(...xs) - ROUND, maxX: Math.max(...xs) + ROUND },
		...{ minZ: Math.min(...zs) - ROUND, maxZ: Math.max(...zs) + ROUND }
	};
	return { box, spots };
}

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
		const { pieces = [] } = listed;
		const kinds = pieces.map((it): Kind => {
			// What stands on the place itself comes after it, and goes before it.
			const on = it.at ? undefined : (it.on ?? PLACE);
			const wanted = (id: string) => !it.when || it.when(stage.frame(), id);
			return { name: it.name, first: -1, on, reach: (_, id) => (wanted(id) ? it.reach : -1) };
		});
		this.kinds = [{ name: PLACE, reach: () => reach }, ...kinds];
		const own = pieces.filter(({ at }) => !at).map(({ name }) => [name, PIECES[name]]);
		const bytes = Object.fromEntries([[PLACE, SITES[this.name]], ...own]);
		this.tiles = [
			{ id: this.name, ...around(listed.along ?? [listed.at!]), bytes },
			...pieces.flatMap(({ name, at = {} }) =>
				Object.entries(at).map(([id, spots]) => ({
					...{ id, ...around(spots), bytes: { [name]: PIECES[name] } }
				}))
			)
		];
	}

	/** The place itself, or one of its pieces. */
	private maker(kind: string): Pick<Piece, 'build'> {
		const { listed } = this;
		return kind === PLACE ? listed : listed.pieces!.find(({ name }) => name === kind)!;
	}

	/** Builds all of it even if nobody wants it any more: half a place cannot be thrown away, for it
	 * may have borrowed what it shares with others and not know yet how to give it back. */
	async build(id: string, kind: string, still: () => boolean): Promise<Object3D> {
		const { kit, stage } = this;
		const maker = this.maker(kind);
		// Lamps join the picture on the first evening somebody is there, long after this.
		const passes: Pass[] = [];
		const pass: Kit['pass'] = (it) => {
			passes.push(it);
			return kit.pass(it);
		};
		const own: Kit = { ...kit, pass, now: () => stage.frame() };
		const since = stage.owned.now();
		const making = function* (): Generator<unknown, CityPart> {
			const it = maker.build(own, id);
			// What draws a game is fetched when somebody comes to it.
			if (it instanceof Promise) return (yield it) as CityPart;
			return 'next' in it ? yield* it : it;
		};
		const part = await raised(making(), stage.road.turn);
		const { object } = part;
		if (part.layer === 'facades') settle(object);
		// What it draws, and with which material, is often decided in its first frame.
		const frame = stage.frame();
		if (frame) part.update(frame);
		await stage.road.ready(object, still);
		const materials = stage.owned.take(object, since);
		const bodies = kind === PLACE ? stage.bodies(this.name) : undefined;
		const whole = Object.assign(part, { bodies });
		const made = { part: whole, passes, materials };
		if (still()) this.made.set(object, made);
		else this.clear(made);
		return object;
	}

	shown(_: string, kind: string, object: Object3D): void {
		this.stage.come(this.made.get(object)!.part);
		this.stage.replace(kind === PLACE ? this.name : (kind as PieceName), true);
	}

	gone(_: string, kind: string, object: Object3D, seen: boolean): void {
		const made = this.made.get(object)!;
		this.made.delete(object);
		if (seen) {
			this.stage.replace(kind === PLACE ? this.name : (kind as PieceName), false);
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
