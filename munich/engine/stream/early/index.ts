// The first picture one can move in. A page opens with this and nothing else: the sky, the ground as
// a small picture, all houses as they look from afar, and the heights and walls to walk by; 0.7 MB
// of files. The houses around the eye come at once, tile by tile. Only then the rest is fetched,
// its script too, and the whole city (engine/city.ts) goes on with this very stage: whatever it
// brings takes the place of what is here in the frame that shows it.
import type { HeightAt, HeightMeta } from '../../../city/height';
import { load } from '../../../city/pack';
import type { Files } from '../../opening';
import type { Part } from '../../part';
import type { Kit } from '../../parts';
import type { PartName } from '../../solid/register';
import { lighten } from '../../render/carry';
import { buildSky } from '../../sky';
import { Stage } from '../../stage';
import { type View, WALK } from '../../zoom';
import { type Houses, openHouses } from '../houses';
import { Stream } from '../index';
import { limitsOf } from '../keeper';
import { CoarseWalls } from './coarse';
import { firstHeight } from './height';
import { type FirstGround, type LaysFirst, layFirst } from './land';
import { patiently } from './line';
import { Walker } from './walker';

export type Looks = {
	/** There is a sky: whoever looks on draws a frame, and goes on drawing. */
	seen(): void;
	/** There is a city, and one can move in it. */
	moves(walker: Walker): void;
	/** Something did not come at the first try. It is asked for again by itself. */
	late(): void;
};

const calm = <T>(promise: Promise<T>): Promise<T> => {
	// Whoever waits for it below hears of a failure; until then nobody has to.
	promise.catch(() => {});
	return promise;
};

export class First extends Stage {
	/** The baked heights, for whoever builds on: nobody fetches them twice. */
	terrain?: { meta: HeightMeta; cm: Int16Array };
	/** Houses to hover over and to look for a place between, until the map is there. */
	walls?: CoarseWalls;
	houses?: Houses;
	private ground?: FirstGround;

	/** Opens the city at a place. `lays` makes the ground of it (land.ts). */
	async open(files: Files, view: View, looks: Looks, lays: LaysFirst = layFirst): Promise<void> {
		const { arrival, renderer, scene } = this;
		lighten(!!files.light, files.rung);
		// Everything the first picture is made of is asked for at once, and nothing else is on the line.
		const comes = <T>(ask: () => Promise<T>) => calm(patiently(ask, undefined, looks.late));
		const terrain = comes(() => load<HeightMeta>(files.terrain));
		const early = comes(() => load(files.early!));
		this.stream = new Stream(renderer, files.tiles!.worker, limitsOf(files.rung));
		const { stream } = this;
		const town = comes(() => openHouses({ renderer }, stream, files.tiles!));
		const sky = this.standing.join(
			buildSky({ scene, renderer, pass: (p) => this.pipeline.join(p) } as Kit)
		);
		arrival.begin();
		looks.seen();
		// Rain and snow hang in the sky already, unseen until the weather turns.
		void calm(arrival.ready(sky.object));
		void calm(this.pipeline.ready());
		const { meta, arrays } = await terrain;
		this.terrain = { meta, cm: arrays.cm as Int16Array };
		const file = await early;
		const height = firstHeight(this.terrain, file);
		this.height = height;
		this.ground = await arrival.turn(() => lays(file, height));
		const houses = (this.houses = await town);
		const parts = [plain(this.ground.object), houses as Part];
		for (const part of parts) this.standing.join(part);
		await arrival.turn(() => houses.settle());
		this.walls = new CoarseWalls(await this.stream.helper.ask.houses.coarse());
		await arrival.show(parts);
		await this.walled(view);
		looks.moves(new Walker(this, view, houses.indoors));
	}

	/** Whoever arrives in the street waits for the walls around them: they could not take a step. */
	private async walled({ x, z, zoom }: View): Promise<void> {
		while (zoom < WALK && !this.houses!.indoors.here(x, z))
			await new Promise((done) => setTimeout(done, 50));
	}

	/** The real ground is seen from now on, and it is as high as this. With it come all buildings of
	 * the `risen` parts, and their plain houses go. */
	lies(height: HeightAt, risen: Iterable<string> = []): void {
		this.height = height;
		for (const name of risen) this.houses?.replace(name as PartName, true);
		this.leaves(this.ground?.object);
		this.ground?.dispose();
		this.ground = undefined;
	}

	/** The whole city brings houses of its own, and those are the ones it has to give faces to. */
	aside(): void {
		if (this.houses) this.houses.object.name = 'first houses';
	}

	/** The real houses are seen: a computer has all of them at once, and nothing streams any more. */
	stands(): void {
		const { houses, stream } = this;
		this.leaves(houses?.object);
		stream?.dispose();
		houses?.dispose();
		this.stream = this.houses = undefined;
	}

	/** The whole city stands and has all it needs: what one hovered and walked by here can go. */
	forgets(): void {
		this.terrain = this.walls = undefined;
		this.height = () => 0;
	}

	private leaves(object?: Part['object']): void {
		const part = this.standing.parts.find((it) => it.object === object);
		if (part) this.standing.go(part);
	}
}

const plain = (object: Part['object']): Part => ({
	...{ layer: 'map', object, update: () => {}, dispose: () => {} }
});
