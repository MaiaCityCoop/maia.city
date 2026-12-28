// The ground of a city that comes as one goes: all of it from afar at once, and around the eye the
// pavement with its kerbs, the lawns and the grass, tile by tile, under the lid of all that streams.
// Films, kept versions and computers go on laying all of it at once (engine/ground).
import { Group, type Object3D, type WebGLRenderer } from 'three';
import type { Box } from '../../../city/geo';
import type { HeightAt } from '../../../city/height';
import type { Arrays } from '../../../city/pack';
import { paving } from '../../ground';
import { southGreen } from '../../isar/green';
import type { Meadow } from '../../meadow';
import type { Shade } from '../../meadow/city';
import { greenIn } from '../../meadow/wide';
import { landUnder, sowMeadow } from '../../opening';
import type { Member } from '../../move/offers';
import type { Frame, Turn } from '../../part';
import type { Baked } from '../../parts';
import { once } from '../../render/once';
import { type Stream, whole } from '../index';
import { Lawns } from './lawns';
import { farGround, GREEN, kindsPicture, nearGround, There } from './look';
import { GroundPart } from './part';
import type { Addresses, Opened } from './paver';
import { Rolling } from './rolling';
import { groundMesh } from './sheet';

export type { Addresses } from './paver';

/** What the ground of a small city is made from. */
export type Site = {
	renderer: WebGLRenderer;
	height: HeightAt;
	streets: Baked['streets'];
	/** Every tree of the map: grass is thinner under a crown. */
	shades: Shade[];
	turn: Turn;
};

export class Ground implements Member {
	readonly layer = 'map';
	/** What lies around the eye. It stands beside `map` and not in it: only that is the floor on which
	 * the map of all heights stands (render/heights.ts), and it is always there. */
	readonly object: Object3D;
	readonly map = new Group();
	readonly part: GroundPart;

	constructor(
		private readonly stream: Stream,
		part: GroundPart,
		private readonly field: Rolling,
		readonly meadow: Meadow
	) {
		this.part = part;
		this.object = part.object;
		this.map.name = 'map';
		stream.add(part);
	}

	/** The map's own ground in all tiles that are near a place that is built on it (again.ts). */
	mapIn(near: (box: Box) => boolean): Promise<Arrays> {
		const some = this.part.tiles.filter(({ box }) => near(box));
		return this.stream.helper.ask.ground.map(some.map(({ id }) => id));
	}

	update(_: Frame): void {
		const { eye } = this.stream;
		if (eye) this.field.move(eye.x, eye.z);
	}

	dispose(): void {
		this.part.dispose();
		this.field.dispose();
	}
}

/** Lays it: what is seen from afar is on the page when the promise is kept. */
export async function openGround(site: Site, stream: Stream, files: Addresses): Promise<Ground> {
	const { renderer, height, turn } = site;
	const at = Object.fromEntries(Object.entries(files).map(([id, address]) => [id, whole(address)]));
	const opened: Opened = await stream.helper.ask.ground.open(at);
	return turn(function* () {
		const stones = yield* paving();
		const field = new Rolling(renderer, opened.field);
		const lawns = new Lawns();
		const wide = southGreen(greenIn(lawns.cover, site.shades), site.streets);
		const land = landUnder(height);
		const meadow = yield* sowMeadow(height, wide, lawns.lying(land));
		const there = new There(opened.order);
		const material = nearGround(stones, field);
		meadow.onGreen(material, GREEN.near);
		const known = { lawns, field, changed: (box: Box) => meadow.again(box) };
		const part = new GroundPart(opened.tiles, stream.helper.ask.ground, material, there, known);
		const ground = new Ground(stream, part, field, meadow);
		const picture = once(kindsPicture(opened.kinds));
		const far = farGround(stones, field, picture, there);
		meadow.onGreen(far, GREEN.far);
		const mesh = groundMesh(opened.sheet, [0, 0, 0], far);
		// Most of it lies behind something that is drawn before it.
		mesh.renderOrder = 1;
		ground.map.add(mesh);
		return ground;
	});
}
