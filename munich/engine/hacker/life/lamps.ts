// The light of lamps far from the middle of the city, laid over the picture by the city's own light
// step, which joins on the first evening somebody comes near: those on the bridge and its platform
// here, those of the Ostbahnhof in rail/lamps.ts.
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

/** A lamp in the city: the strong one of a mast, or a small one that hangs. */
export type Lit = { kind: 'mast' | 'hung'; x: number; y: number; z: number };
/** A small lamp whose light burns at a place. */
export const hung = ([x, y, z]: readonly [number, number, number]): Lit => ({
	...{ kind: 'hung', x, y: y + WIRE, z }
});

/** Over the street the strong ones, over the platform the small ones. */
export function hackerLamps(land: HeightAt): Lit[] {
	const road = lampsAt().map(([x, y, z]) => ({
		kind: 'mast' as const,
		x,
		y: y - LIGHT_AT.mast,
		z: z + ARM
	}));
	return [...road, ...platformLamps(land).map(hung)];
}

function asThings(lamps: readonly Lit[], [ox, oz]: Pt): Things {
	const list = lamps.map((l, i) => ({ ...l, heading: 0, extra: 0.1 + 0.05 * (i % 3) }));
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
		lamps: readonly Lit[],
		private readonly middle: Pt = MIDDLE
	) {
		this.things = asThings(lamps, middle);
		this.halo = halos(asThings(lamps, [0, 0]));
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
	 * told from a middle of its own.
	 */
	private near(light: LampLight): Pass {
		const { eye, middle } = this;
		return {
			render(renderer, from, to, frame) {
				const { camera } = frame;
				eye.projectionMatrix.copy(camera.projectionMatrix);
				eye.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
				eye.matrixWorld.copy(camera.matrixWorld);
				eye.matrixWorld.elements[12]! -= middle[0];
				eye.matrixWorld.elements[14]! -= middle[1];
				eye.matrixWorldInverse.copy(eye.matrixWorld).invert();
				eye.position.set(
					camera.position.x - middle[0],
					camera.position.y,
					camera.position.z - middle[1]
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
