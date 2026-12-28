// The walk along the Isar south of the Ludwigsbrücke, both banks up to where the river leaves the
// map: worn paths, benches, steps and stones to sit on, what people bring to the gravel, and the
// people themselves. Its bridges are built with all others (engine/riverside), its gravel with the
// river (shore). Nothing is built before the eye is within NEAR metres, and then piece by piece.
import { Group, type Object3D } from 'three';
import { bridged, onDeck } from '../riverside/decks';
import { closeChest, openChest } from '../lake/chest';
import type { Frame, Part } from '../part';
import type { Indoors } from '../move/space';
import type { Kit } from '../parts';
import { away } from './course';
import { Ducks } from './ducks';
import { ducksOf } from './ducks/plan';
import { Floor } from './floor';
import { Bathers } from './folk';
import { guests } from './folk/cast';
import { passing } from './folk/passing';
import { drifters, drifts } from './folk/drift';
import { joined, roundsOf, standsBy } from './folk/rounds';
import { layPaths, skinsOf } from './ribbon';
import { Growth } from './lawn/growth';
import { campsOf, type Site, thingsOn } from './lawn/plan';
import { rails } from './lawn/rails';
import { tracksOf } from './lawn/tracks';
import { floodWall } from './lawn/wall';
import { sowing } from './lawn/wood';
import { type Shore, shoreNow } from './shore';
import { solid, type Standing } from './solid';
import { Things } from './things';
import { trunksOf } from './trunks';
import { Near, waysOf } from './ways';

export { away } from './course';

const NEAR = 900;
/** Metres over the ground from which on only the river's own picture is left of the walk. */
const HIGH = 700;

/** Something of the walk that is told about every frame. */
export type Piece = {
	object: Object3D;
	update?(frame: Frame): void;
	dispose(): void;
	/** What of it stands in the way of whoever walks. */
	indoors?: Standing;
};

/** Builds the walk, one piece at every step. */
export function* pieces({ baked, height, renderer }: Kit, shore: Shore): Generator<Piece | null> {
	const floor = new Floor(shore.ground ?? baked.ground.arrays, height);
	shore.ground = undefined;
	floor.sheet = shore.sheet;
	yield null;
	const ways = waysOf(baked.streets);
	const trunk = trunksOf(baked.props.arrays);
	const site: Site = { floor, rims: shore.rims, near: new Near(ways), ways, trunk };
	yield null;
	const paths = layPaths([...skinsOf(ways), ...tracksOf(site)], floor);
	yield {
		object: paths,
		dispose: () => {
			paths.geometry.dispose();
			(paths.material as { dispose(): void }).dispose();
		}
	};
	yield new Growth(sowing(site, baked.props.arrays), floor.at);
	const camps = campsOf(site);
	yield null;
	const railings = rails(site);
	yield null;
	const lying = [...thingsOn(site, camps), ...railings];
	const wall = floodWall(site, lying);
	yield null;
	const things = [...lying, ...wall];
	yield Object.assign(new Things(things), { indoors: solid(things) });
	yield new Ducks(ducksOf(site, camps));
	const over = bridged(height);
	const ground = (x: number, z: number) => (onDeck(x, z) ? over(x, z) : floor.at(x, z));
	const lanes = joined(roundsOf(site, ground, standsBy(things, baked.props.arrays)), drifts(site));
	yield null;
	const all = [...passing(lanes.loops), ...guests(site, camps, []), ...drifters(lanes.loops)];
	// The chest of bodies and clothes is the longest single piece of work: it gets a frame alone.
	openChest();
	yield null;
	yield new Bathers(renderer, lanes, all, ground);
	closeChest();
}

export function southWalk(kit: Kit): Part & { indoors: Indoors } {
	const object = new Group();
	object.name = 'Isar walk, south';
	object.visible = false;
	const built: Piece[] = [];
	let work: Generator<Piece | null> | null | undefined;
	// Held for as long as the walk stands: whoever comes back is told of the same river.
	let own: Shore | undefined;
	let stands: Standing | undefined;
	return {
		layer: 'map',
		object,
		indoors: { floor: () => null, free: () => null, solids: () => stands?.solids?.() ?? null },
		update(frame) {
			const { x, z } = frame.camera.position;
			object.visible = frame.above < HIGH && away(x, z) < NEAR;
			const shore = object.visible && shoreNow();
			if (!shore) return;
			if (work === undefined) {
				own = shore;
				own.laid = true;
				work = pieces(kit, own);
			}
			// A film's cut waits for all of it; a running picture builds one piece a frame.
			while (work) {
				const { done, value } = work.next();
				if (done) work = null;
				else if (value) {
					built.push(value);
					object.add(value.object);
					stands ??= value.indoors;
				}
				if (frame.dt > 0) break;
			}
			stands?.tide(frame.air);
			for (const piece of built) piece.update?.(frame);
		},
		dispose() {
			for (const piece of built) piece.dispose();
			if (own) own.laid = false;
			own = undefined;
		}
	};
}
