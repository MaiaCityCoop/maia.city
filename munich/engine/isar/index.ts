// The walk along the Isar south of the Ludwigsbrücke, both banks up to where the river leaves the
// map: worn paths, benches, steps and stones to sit on, what people bring to the gravel, and the
// people themselves. Its bridges are built with all others (engine/riverside), its gravel with the
// river (shore). Nothing is built before the eye is within NEAR metres, and then piece by piece.
import { Group, type Object3D } from 'three';
import { closeChest, openChest } from '../lake/chest';
import type { Frame, Part } from '../part';
import type { Indoors } from '../move/space';
import type { Kit } from '../parts';
import { away } from './course';
import { Ducks } from './ducks';
import { ducksOf } from './ducks/plan';
import { Bathers } from './folk';
import { guests } from './folk/cast';
import { passing } from './folk/passing';
import { drifters, drifts } from './folk/drift';
import { joined, rounding, standsBy } from './folk/rounds';
import { type Laid, laying } from './laid';
import { layingPaths, skinsOf } from './ribbon';
import { Growth } from './lawn/growth';
import { tracksOf } from './lawn/tracks';
import { sowing } from './lawn/wood';
import { type Shore, shoreNow } from './shore';
import { solid, type Standing } from './solid';
import { Things } from './things';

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

/** The paths as they are worn. */
export function* worn({ site }: Laid): Generator<void, Piece> {
	const skins = [...skinsOf(site.ways), ...tracksOf(site)];
	yield;
	const paths = yield* layingPaths(skins, site.floor);
	return {
		object: paths,
		dispose: () => {
			paths.geometry.dispose();
			(paths.material as { dispose(): void }).dispose();
		}
	};
}
export function* grown({ site, trees }: Laid): Generator<void, Piece> {
	const sows = sowing(site, trees);
	yield;
	return yield* Growth.sown(sows, site.floor.at);
}
export function* lying({ things }: Laid): Generator<void, Piece> {
	const laid = yield* Things.laid(things);
	yield;
	return Object.assign(laid, { indoors: solid(things) });
}
export function* ducks({ site, camps }: Laid): Generator<void, Piece> {
	const some = ducksOf(site, camps);
	yield;
	return new Ducks(some);
}

/** Everybody on the walk and in the river. */
export function* bathers(
	{ site, camps, things, trees, ground }: Laid,
	renderer: Kit['renderer']
): Generator<void, Piece> {
	const rounds = yield* rounding(site, ground, standsBy(things, trees));
	const lanes = joined(rounds, drifts(site));
	yield;
	const all = [...passing(lanes.loops), ...guests(site, camps, []), ...drifters(lanes.loops)];
	// The chest of bodies and clothes is the longest single piece of work: it gets a frame alone.
	openChest();
	yield;
	const people = yield* Bathers.gathered(renderer, lanes, all, ground);
	closeChest();
	return people;
}

/** Builds the walk and hands over one piece after the other. */
function* pieces(kit: Kit, shore: Shore, add: (piece: Piece) => void): Generator<void, void> {
	const laid = yield* laying(kit, shore);
	for (const make of [worn, grown, lying, ducks]) {
		add(yield* make(laid));
		yield;
	}
	add(yield* bathers(laid, kit.renderer));
}

export function southWalk(kit: Kit): Part & { indoors: Indoors } {
	const object = new Group();
	object.name = 'Isar walk, south';
	object.visible = false;
	const built: Piece[] = [];
	let work: Generator<void, void> | null | undefined;
	// Held for as long as the walk stands: whoever comes back is told of the same river.
	let own: Shore | undefined;
	let stands: Standing | undefined;
	const add = (piece: Piece) => {
		built.push(piece);
		object.add(piece.object);
		stands ??= piece.indoors;
	};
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
				work = pieces(kit, own, add);
			}
			// A film's cut waits for all of it; a running picture builds one piece a frame.
			while (work) {
				if (work.next().done) work = null;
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
