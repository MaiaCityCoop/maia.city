// The walk along the Isar north of the Ludwigsbrücke: both banks from the Volksbad to the woods of
// the Herzogpark. Nothing is built before somebody comes near, and then in small pieces.
import { Group, type Object3D } from 'three';
import type { Stands } from '../../mould';
import type { Frame, Part } from '../../part';
import type { Kit } from '../../parts';
import { dressFloor, floorMaterial } from './floor';
import { solid, type Standing } from '../solid';
import { Things } from '../things';
import { folk } from './folk';
import { stuffOf } from './furniture';
import { tables } from './garden';
import { Growth } from './growth';
import { type Walk, walkOf } from './opened';
import { between, HOME, walkSeam, WHOLE } from './plan';
import { Sheet } from './sheet';

type Seen = Pick<Kit, 'baked' | 'renderer' | 'height'>;

/** Metres from the walk at which it is built and shown. */
const NEAR = 900;
/** Seconds it still stands after its visitor has gone; then the card gets its memory back. */
const LINGER = 20;
/** Milliseconds a running picture gives to the building of it in each frame. */
const SPARE = 5;

/** Metres from the eye to the walk, over the ground and through the air. */
export function away(x: number, high: number, z: number): number {
	const row = Math.min(Math.max(z, HOME.at(-1)![0]), HOME[0]![0]);
	const [, west, east] = between(HOME, row) as [number, number, number];
	return Math.hypot(Math.max(west - x, 0, x - east), z - row, Math.max(high, 0));
}

/** Something of the walk that is built piece by piece and then told about every frame. */
export type Piece = { object: Object3D; update(frame: Frame): void; dispose(): void };
export type Making = Generator<void, Piece>;

/** The ground, or a stretch of it `from` north to south. */
export function* ground(walk: Walk, from?: readonly [number, number]): Making {
	const material = floorMaterial(walk.sown!);
	const sheet = yield* Sheet.grow(walk.land, walk.wood, material, from);
	return {
		object: sheet.mesh,
		update: ({ camera, air }) => {
			dressFloor(air.season);
			sheet.look(camera.position);
		},
		dispose: () => {
			sheet.dispose();
			material.dispose();
		}
	};
}

// biome-ignore lint/correctness/useYield: every piece is made the same way, the small ones at once
export function* undergrowth(walk: Walk): Making {
	return new Growth(walk);
}

/** What stands all year is in the city's own register; the bicycles of the guests join it here. */
export function* stuff(walk: Walk, baked: Kit['baked'], join: (guests: Standing) => void): Making {
	const { things } = yield* stuffOf(walk, baked);
	yield;
	const drawn = yield* Things.laid(things);
	const guests = solid(things.filter((t) => t.brought !== undefined));
	join(guests);
	return {
		object: drawn.object,
		update(frame) {
			drawn.update(frame);
			guests.tide(frame.air);
		},
		dispose: () => drawn.dispose()
	};
}

// biome-ignore lint/correctness/useYield: see above
export function* garden(walk: Walk): Making {
	return tables(walk);
}

export function* people(walk: Walk, { baked, renderer, height }: Seen): Making {
	const laid = yield* stuffOf(walk, baked);
	yield;
	return yield* folk(renderer, walk, baked.streets, laid, height);
}

/** A part that waits for somebody to come near before it builds its pieces one after the other, and
 * gives them back once they have gone: else a city weighs more with every place one has seen. */
export class Waiting implements Part {
	readonly object = new Group();
	private readonly pieces: Piece[] = [];
	private work?: Making;
	/** What is still to be built, and when somebody was near for the last time. */
	private left: (() => Making)[];
	private near = 0;

	constructor(
		readonly layer: Part['layer'],
		private readonly plans: (() => Making)[],
		private readonly shown: (there: boolean) => void = () => {}
	) {
		this.object.name = `Isar walk, ${layer}`;
		this.left = [...plans];
	}

	private leave(now: number): void {
		// A film's clock may leap back.
		this.near = Math.min(this.near, now);
		if (now - this.near < LINGER || this.left.length === this.plans.length) return;
		this.dispose();
		this.object.clear();
		this.pieces.length = 0;
		this.work = undefined;
		this.left = [...this.plans];
	}

	/** Goes on building; a film's cut (`dt` 0) waits for all of it. */
	private build(dt: number): void {
		const start = performance.now();
		while (this.left.length || this.work) {
			this.work ??= this.left.shift()!();
			const { done, value } = this.work.next();
			if (done) {
				this.work = undefined;
				this.pieces.push(value);
				this.object.add(value.object);
			}
			if (dt > 0 && performance.now() - start > SPARE) return;
		}
	}

	update(frame: Frame): void {
		const { x, z } = frame.camera.position;
		const near = away(x, frame.above, z) < NEAR;
		if (near) {
			this.near = frame.time;
			this.build(frame.dt);
		} else this.leave(frame.time);
		for (const { object } of this.pieces) object.visible = near;
		this.shown(near && this.pieces.length > 0);
		if (near) for (const piece of this.pieces) piece.update(frame);
	}

	dispose(): void {
		for (const piece of this.pieces) piece.dispose();
	}
}

/** The ground of the walk and whatever lies and stands on it. */
export function northGround({ height, baked }: Pick<Kit, 'height' | 'baked'>): Part & Stands {
	const walk = walkOf(height);
	let guests: Standing | undefined;
	const join = (them: Standing) => {
		guests = them;
	};
	const plans = walk?.sown
		? [
				() => ground(walk),
				() => undergrowth(walk),
				() => stuff(walk, baked, join),
				() => garden(walk)
			]
		: [];
	const part = new Waiting('map', plans, (there) => {
		walkSeam.uWalkThere.value = there ? WHOLE : 0;
	});
	const solids = () => guests?.solids?.() ?? null;
	return Object.assign(part, { indoors: { floor: () => null, free: () => null, solids } });
}

/** Everybody on it. */
export function northFolk(kit: Seen): Part {
	const walk = walkOf(kit.height);
	return new Waiting('people', walk ? [() => people(walk, kit)] : []);
}
