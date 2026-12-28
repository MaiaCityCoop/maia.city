// The insides of the festival tents. A hall is only made when somebody comes near its door, piece
// by piece, and given back when they have gone; so at most two of the twelve exist at a time.
//
// Whoever fills the halls with people gives a `Peopled`: it gets the hall, the way to its light
// and a renderer, builds in the hall's own metres (plan.ts) and hands back what to hang in and to
// call in every frame. A MeshStandardMaterial stands in the hall's light through
// inHall(material, light); a shader of one's own takes HALL_LIGHT and Object.assign(uniforms,
// light.uniforms), calls hallShine, hallMirror and hallHazed, and multiplies by uHallGain.
import { Box3, Frustum, Group, Matrix4, type Object3D, Vector3, type WebGLRenderer } from 'three';
import type { Frame } from '../../part';
import { stand } from '../layout';
import { SETBACK, type Tent, TENTS } from '../site';
import { HallRoom } from './hall';
import type { HallLight } from './hall/light';
import { type Hall, hallOf, ofField } from './plan';

export { HALL_LIGHT } from './hall/light.glsl';
export { HallLight, inHall } from './hall/light';

/** What whoever peoples a hall may use. */
export type Inner = {
	hall: Hall;
	light: HallLight;
	renderer: WebGLRenderer;
	/** From the hall's own metres to the city's. Children of the hall's object have it already. */
	place: Matrix4;
};
/** A moment in a hall: the viewer in its own metres, and whether they stand inside. */
export type Moment = { frame: Frame; eye: Vector3; inside: boolean };
export type Folk = { object: Object3D; update(moment: Moment): void; dispose(): void };
export type Peopled = (inner: Inner) => Generator<void, Folk>;

/** Metres before the front at which a hall begins to be made, and at which it is given up. */
const REACH = { make: 62, keep: 95 } as const;
/** The most halls that are kept at a time. */
export const MOST = 2;
/** Milliseconds a frame may spend on it. */
const BUDGET = 4;

type Open = { room: HallRoom; folk?: Folk; work?: Generator<void>; done: boolean; place: Matrix4 };

/** Metres from a place in a hall's own metres to the hall, 0 inside. */
const offHall = (t: Tent, x: number, z: number): number =>
	Math.hypot(Math.max(Math.abs(x) - t.wide / 2, 0), Math.max(z, -t.deep - z, 0));

/** The hall one looks at most: the one stood in, else the nearest door one is before; and as long as
 * there is none, the one that `was`, until it is far away. */
export function wantedHall(a: number, b: number, was?: Tent): Tent | undefined {
	let best: Tent | undefined;
	let least: number = REACH.make;
	for (const t of TENTS) {
		const [x, z] = ofField(t, a, b);
		const off = offHall(t, x, z);
		// From behind or beside a tent there is nothing to see of its inside.
		const far = off === 0 ? -1 : z > 0 ? off : Number.POSITIVE_INFINITY;
		if (far < least) [best, least] = [t, far];
	}
	if (best || !was) return best;
	return offHall(was, ...ofField(was, a, b)) > REACH.keep ? undefined : was;
}

export class Halls {
	/** Hangs in the field's own metres, like the tents. */
	readonly object = new Group();
	private readonly open = new Map<Tent, Open>();
	private readonly eye = new Vector3();
	private readonly city = new Matrix4();
	private readonly view = new Frustum();
	private readonly box = new Box3();

	constructor(
		private readonly renderer: WebGLRenderer,
		/** Height of the ground at a place of the field. */
		private readonly height: (a: number, b: number) => number,
		private readonly people?: Peopled
	) {
		this.object.name = 'halls';
	}

	private *raise(own: Open): Generator<void> {
		const { room } = own;
		yield* room.raise();
		this.object.add(room.object);
		own.done = true;
		yield;
		if (!this.people) return;
		const { hall, light } = room;
		const inner = { hall, light, renderer: this.renderer, place: own.place };
		own.folk = yield* this.people(inner);
		room.object.add(own.folk.object);
	}

	/** Makes one of them with everybody in it, for whoever keeps it by themselves. */
	*whole(tent: Tent): Generator<void> {
		const own = this.begin(tent);
		if (own?.work) yield* own.work;
		if (own) own.work = undefined;
	}
	/** What the halls that are here show of a frame; none is begun and none given up. */
	keep(frame: Frame, exposure: number): void {
		for (const own of this.open.values()) if (own.done) this.show(own, frame, exposure);
	}

	private begin(tent: Tent): Open | undefined {
		if (this.open.has(tent)) return undefined;
		const room = new HallRoom(hallOf(tent));
		const { side, b } = tent;
		const own = stand(side * SETBACK, this.height(side * SETBACK, b), b, side > 0 ? Math.PI : 0);
		room.object.matrix.copy(own);
		room.object.matrixWorldNeedsUpdate = true;
		const made: Open = { room, done: false, place: new Matrix4() };
		this.object.updateWorldMatrix(true, false);
		made.place.multiplyMatrices(this.object.matrixWorld, own);
		made.work = this.raise(made);
		this.open.set(tent, made);
		return made;
	}

	/**
	 * Writes the middle doors of the tents whose inside is there to be seen: the city's x and z and
	 * a 1, so that the painted panes behind those doors can go (look/skin.ts).
	 */
	static doors(halls: readonly Halls[], into: readonly Vector3[]): void {
		const own = halls.flatMap(({ open }) => [...open.values()].filter((o) => o.done));
		into.forEach((v, i) => {
			const { place } = own[i] ?? {};
			if (!place) return v.set(0, 0, 0);
			v.setFromMatrixPosition(place);
			return v.set(v.x, v.z, 1);
		});
	}

	doors(into: readonly Vector3[]): void {
		Halls.doors([this], into);
	}

	/** Two halls at a time are enough: the farther ones go when a third is begun. */
	private spare(wish: Tent, a: number, b: number): void {
		if (this.open.has(wish)) return;
		const far = ([t]: [Tent, Open]) => offHall(t, ...ofField(t, a, b));
		const own = [...this.open].sort((p, q) => far(p) - far(q));
		for (const [tent, one] of own.slice(MOST - 1)) this.close(tent, one);
	}

	/** `a` and `b` are the viewer in the field's metres; `leap` builds all at once, for a film's cut. */
	update(frame: Frame, a: number, b: number, exposure: number, leap = false): void {
		const wish = wantedHall(a, b);
		if (wish) {
			this.spare(wish, a, b);
			this.begin(wish);
		}
		for (const [tent, own] of this.open) {
			const [x, z] = ofField(tent, a, b);
			if (tent !== wish && offHall(tent, x, z) > REACH.keep) {
				this.close(tent, own);
				continue;
			}
			if (own.work) this.go(own, leap);
			if (own.done) this.show(own, frame, exposure);
		}
	}

	private go(own: Open, leap: boolean): void {
		const began = performance.now();
		while (own.work && (leap || performance.now() - began < BUDGET))
			if (own.work.next().done) own.work = undefined;
	}

	private show(own: Open, frame: Frame, exposure: number): void {
		const { room, folk } = own;
		const eye = this.eye
			.copy(frame.camera.position)
			.applyMatrix4(this.city.copy(own.place).invert());
		room.light.set(own.place, eye, frame.sun, frame.air, exposure, frame.time);
		room.see(eye, frame.quality);
		const { tent } = room.hall;
		const inside = offHall(tent, eye.x, eye.z) === 0;
		// Nothing is drawn for somebody behind the tent or with their back to it.
		room.object.visible = inside || (eye.z > 0 && this.sees(own, frame));
		if (room.object.visible) folk?.update({ frame, eye, inside });
	}

	private sees({ room, place }: Open, { camera }: Frame): boolean {
		const { tent } = room.hall;
		this.box.min.set(-tent.wide / 2, 0, -tent.deep);
		this.box.max.set(tent.wide / 2, tent.ridge, 0);
		this.city.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(place);
		return this.view.setFromProjectionMatrix(this.city).intersectsBox(this.box);
	}

	/** The light of a hall that stands, for what somebody else brings into it. */
	readonly light = (tent: Tent): HallLight | undefined => {
		const own = this.open.get(tent);
		return own?.done ? own.room.light : undefined;
	};

	private close(tent: Tent, { room, folk, work }: Open): void {
		// Whoever still builds in it stops.
		work?.return(undefined as never);
		this.object.remove(room.object);
		folk?.dispose();
		room.dispose();
		this.open.delete(tent);
	}

	dispose(): void {
		for (const [tent, own] of [...this.open]) this.close(tent, own);
	}
}
