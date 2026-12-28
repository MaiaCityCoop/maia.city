// The light of the lamps on the bridge and on the platform, laid over the picture by the city's own
// light step, which joins on the first evening somebody comes near.
import { Group, type Mesh, PerspectiveCamera } from 'three';
import type { Pt } from '../../../city/geo';
import type { HeightAt } from '../../../city/height';
import type { Frame } from '../../part';
import type { Kit } from '../../parts';
import { halos, LampLight } from '../../people/lamplight';
import { LIGHT_AT } from '../../people/models/lamps';
import { PER_THING } from '../../people/thing-glsl';
import type { Things } from '../../people/things';
import { lampsAt } from '../bridge/railing';
import { MIDDLE } from '../plan';
import { platformLamps } from '../platform/build';
import type { Pass } from '../../render/pipeline';
import { off } from '../../render/off';

/** The city's light step takes a lamp's wire for its place and hangs the light this much lower. */
const WIRE = 0.7;
/** A street lamp's light it holds this far north of the post when it looks north. */
const ARM = 1.6;

function asThings(land: HeightAt, [ox, oz]: Pt): Things {
	// Over the street the strong ones of a mast, over the platform the small ones of a wire.
	const road = lampsAt().map(([x, y, z]) => ({
		kind: 'mast',
		x,
		y: y - LIGHT_AT.mast,
		z: z + ARM
	}));
	const low = platformLamps(land).map(([x, y, z]) => ({ kind: 'hung', x, y: y + WIRE, z }));
	const list = [...road, ...low].map((l, i) => ({ ...l, heading: 0, extra: 0.1 + 0.05 * (i % 3) }));
	const rows = new Float32Array(list.length * PER_THING * 4);
	const near = list.map((l) => ({ ...l, x: l.x - ox, z: l.z - oz }));
	near.forEach((l, i) => rows.set([l.x, l.y, l.z, l.heading], i * PER_THING * 4));
	return { list: near, rows } as unknown as Things;
}

export class Lamps {
	readonly object = new Group();
	private readonly halo: Mesh;
	private light?: LampLight;
	/** Takes the light step out of the picture again. */
	private leave?: () => void;
	private readonly eye = new PerspectiveCamera();
	private readonly things: Things;

	constructor(
		private readonly kit: Pick<Kit, 'pass'>,
		private readonly there: () => boolean,
		land: HeightAt
	) {
		this.things = asThings(land, MIDDLE);
		this.halo = halos(asThings(land, [0, 0]));
		this.object.add(this.halo);
	}

	update({ air }: Frame): void {
		this.halo.visible = air.night > 0.02;
		if (this.light || !this.halo.visible) return;
		this.light = new LampLight(this.things, this.there);
		this.leave = this.kit.pass(this.near(this.light));
	}

	/**
	 * The light step finds every pixel's place from its depth. Two kilometres from the middle of the
	 * city its numbers run short by some centimetres and the light gets holes, so here everything is
	 * told from the middle of the bridge.
	 */
	private near(light: LampLight): Pass {
		const { eye } = this;
		return {
			render(renderer, from, to, frame) {
				const { camera } = frame;
				eye.projectionMatrix.copy(camera.projectionMatrix);
				eye.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
				eye.matrixWorld.copy(camera.matrixWorld);
				eye.matrixWorld.elements[12]! -= MIDDLE[0];
				eye.matrixWorld.elements[14]! -= MIDDLE[1];
				eye.matrixWorldInverse.copy(eye.matrixWorld).invert();
				eye.position.set(
					camera.position.x - MIDDLE[0],
					camera.position.y,
					camera.position.z - MIDDLE[1]
				);
				light.render(renderer, from, to, { ...frame, camera: eye });
			},
			size: (width, height) => light.size(width, height),
			dispose: () => light.dispose()
		};
	}

	dispose(): void {
		this.leave?.();
		off(this.halo);
	}
}
