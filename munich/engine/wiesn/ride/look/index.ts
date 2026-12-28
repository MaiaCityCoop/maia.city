// Puts up the rides of the field with everybody on them, one after another, and moves them. The
// seats of the offers and the pictures of the cars come from the same motions, so they never part.
import { type DataTexture, Matrix4, type Vector3 } from 'three';
import type { Frame } from '../../../part';
import type { Library } from '../../../people/library';
import type { Wardrobe } from '../../../people/wardrobe';
import type { FieldHeight } from '../../layout';
import type { Yard } from '../../look/yard';
import type { Mover, RideKit } from '../../rides/kit';
import { MAKERS, groundOf, toFieldFrom } from '../all';
import type { Riding } from '../kinds';
import { boats, chains } from './fliers';
import { CloseRiders, type Sits, type Sitting, sitting } from './close';
import { cutting, Folk, POSES } from './folk';
import { ghosts } from './ghosts';
import { cars } from './hall';
import { coaster } from './coaster';
import { flume } from './flume';
import { devils, skirt } from './rounds';
import { slide } from './slide';
import { drop } from './towers';
import { wheel } from './wheel';

/** Puts a ride up; the large ones take a breath between their parts, so that no frame waits. */
type Puts = (kit: RideKit, ride: Riding) => Generator<void> | void;
export const LOOKS: Record<string, Puts> = {
	...{ wheel, coaster, drop, chains, boats, slide, cars, mouse: flume },
	...{ disc: devils, crinoline: skirt, ghosts }
};
/** Metres up to which a ride's parts are moved, and its guests; the wheel is seen from everywhere. */
const [SEEN, MET] = [420, 170] as const;
type Up = { ride: Riding; frame: Matrix4; all: Mover[]; folk: Folk; a: number; b: number };

export class RideLooks {
	private readonly up: Up[] = [];
	private readonly m = new Matrix4();
	/** Everybody who ever rides, and those of them who are there now. */
	private readonly all: Sits[] = [];
	private readonly now: Sitting[] = [];
	private close?: CloseRiders;

	constructor(private readonly yard: Yard) {}

	*raise(height: FieldHeight): Generator<void> {
		yield* cutting();
		for (const make of MAKERS) {
			const ride = make();
			yield;
			const frame = toFieldFrom(ride.name, height);
			const all: Mover[] = [];
			const { yard } = this;
			const parts = LOOKS[ride.name]!(
				{
					yard,
					still: (near, far, until = 200) => {
						const last = { shape: far ?? near, until: 1e6 };
						yard.put(yard.kind(...(far ? [{ shape: near, until }, last] : [last])), frame);
					},
					move: (kind, at, tint) => {
						const here = at(0, new Matrix4()).premultiply(frame);
						all.push({ item: yard.put(kind, here, tint, true), at });
					}
				},
				ride
			);
			if (parts) yield* parts;
			yield;
			const folk = new Folk(yard, ride, frame, this.all.length);
			this.all.push(...(yield* folk.seated()));
			const { a, b } = groundOf(ride.name);
			this.up.push({ ride, frame, all, folk, a, b });
			yield;
		}
	}

	/** Dresses those who sit near the walker in the city's own bodies and clothes; `place` leads
	 * from the field to the city. What comes back hangs in the city. */
	*dress(
		chest: { library: Library; wardrobe: Wardrobe; texture: DataTexture },
		place: Matrix4
	): Generator<void, CloseRiders> {
		const poses = yield* sitting(this.all, POSES);
		return (this.close = new CloseRiders(this.all, chest, place, poses));
	}

	/** Those who sat near the walker have gone; the plain figures sit there again. */
	alone(): void {
		this.close = undefined;
	}

	/** `running` is false while the fair sleeps: then everything hangs still. */
	update({ time, camera, quality }: Frame, eye: Vector3, running: boolean): void {
		const now = running ? time : 0;
		this.now.length = 0;
		for (const { ride, frame, all, folk, a, b } of this.up) {
			const far = Math.hypot(eye.x - a, eye.z - b);
			if (far > SEEN && ride.name !== 'wheel') continue;
			for (const { item, at } of all) this.yard.move(item, at(now, this.m).premultiply(frame));
			if (far < MET) folk.sit(now, running, eye, this.now);
		}
		const near = this.close?.choose(this.now, quality) ?? 0;
		for (const { folk, a, b } of this.up)
			if (Math.hypot(eye.x - a, eye.z - b) < MET) folk.update(now, near);
		this.close?.draw(camera, now, quality);
	}
}
