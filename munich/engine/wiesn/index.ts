// The Theresienwiese: the field and the hill of the Bavaria all year, and in autumn the fair with
// its tents, booths and rides. Nothing is made before somebody comes within 900 metres, and then
// piece by piece, a few milliseconds in every frame.
import { Group, Matrix4, type Texture, Vector3 } from 'three';
import type { Season } from '../../film/types';
import type { Frame, Part } from '../part';
import type { Kit } from '../parts';
import { FairPeople, festively } from './crowd';
import { gathered } from './crowd/places';
import { crowdAt, isOpen, lampsAt, runsAt } from './fest';
import { Field } from './field/ground';
import { groundMap } from './field/plan';
import { Halls } from './inside';
import { peopled } from './inside/life';
import { tentAt, tentRooms } from './inside/plan';
import { fairThings, type FieldHeight, hillThings, onField } from './layout';
import { fairGlows } from './look/glows';
import { fairLight, glowMap, skyFill } from './look/light';
import { signs } from './look/signs';
import { fairSkin, party } from './look/skin';
import { Yard } from './look/yard';
import type { Solids } from '../move/solids';
import type { Indoors } from '../move/space';
import { place } from './pieces';
import { FairRides, roomsOf } from './ride';
import type { CloseRiders } from './ride/look/close';
import { Rides } from './rides';
import { room, wiesnSeam } from './seam';
import { CROSSING, offField, toField, TURN } from './site';
import { shedsOn } from './stalls/closed';
import { tentSeats } from './visit/benches';
import { OwnMug } from './visit/mug';
import { glow } from './visit/tab';

export const REACH = 900;
/** Seconds the fair still stands after its visitor has gone; then the page gets its memory back. */
const LINGER = 20;
/** Milliseconds a frame may spend on building. */
const BUDGET = 5;

class Wiesn implements Part {
	readonly layer = 'facades' as const;
	readonly object = new Group();
	/** What is told in the field's own metres hangs in here. */
	private readonly turned = new Group();
	private readonly height: FieldHeight;
	private readonly eye = new Vector3();
	private season?: Season;
	private work?: Generator<unknown>;
	private field?: Field;
	private hill?: Yard;
	private fair?: Yard;
	/** What stops people behind the tents. */
	private sheds?: Solids;
	private looks?: Rides;
	/** What one can get on, told whether or not its picture is up yet. */
	readonly rides: FairRides;
	/** What one walks on there. Whoever makes the halls of the tents adds theirs to the list. */
	readonly indoors: Indoors;
	private people?: FairPeople;
	private riders?: CloseRiders;
	private skin = fairSkin();
	private names?: Texture;
	/** The insides of the tents, one or two at a time. */
	private readonly halls: Halls;
	/** What the walker has before them there. */
	private readonly mug = new OwnMug();
	/** When somebody was last near enough to see the fair. */
	private near = 0;

	constructor(private readonly kit: Pick<Kit, 'height' | 'renderer' | 'scene'>) {
		this.height = onField(kit.height);
		const there = () => !!this.fair && isOpen(this.season ?? 'summer');
		this.rides = new FairRides(this.height, there);
		this.indoors = {
			...roomsOf([this.rides.indoors, tentRooms(kit.height, there)]),
			solids: () => (there() ? (this.sheds ?? null) : null)
		};
		tentSeats.opens(kit.height, there);
		this.halls = new Halls(kit.renderer, this.height, peopled);
		this.object.name = 'Theresienwiese';
		const move = new Matrix4().makeRotationY(-TURN).setPosition(CROSSING[0], 0, CROSSING[1]);
		this.turned.applyMatrix4(move);
		this.turned.matrixAutoUpdate = false;
		this.object.add(this.turned);
		this.turned.add(this.halls.object);
		this.object.add(this.mug.object);
	}

	private *raise(): Generator<unknown> {
		this.names = signs();
		party.uSigns.value = this.names;
		yield;
		const map = yield* groundMap();
		yield;
		this.field = yield* Field.laid(this.kit.height, map);
		this.object.add(this.field.object);
		wiesnSeam.uWiesnThere.value = 1;
		yield;
		const hill = new Yard();
		yield* hillThings(hill, this.height);
		this.turned.add(hill.build(this.skin, 'hall and Bavaria'));
		this.hill = hill;
	}

	private *raiseFair(): Generator<void> {
		fairLight.uFair.value ??= glowMap(fairGlows());
		yield;
		const fair = new Yard();
		yield* fairThings(fair, this.height);
		yield;
		this.sheds ??= shedsOn(this.kit.height);
		yield;
		const rides = new Rides(fair);
		yield* rides.raise(this.height);
		this.turned.add(fair.build(this.skin, 'fair'));
		this.fair = fair;
		this.looks = rides;
		yield;
		const { height, renderer } = this.kit;
		const folk = yield* gathered(height);
		yield;
		this.people = new FairPeople(renderer, yield* festively(height, folk));
		this.object.add(this.people.object);
		yield;
		this.riders = yield* rides.dress(this.people.chest, this.turned.matrix);
		this.object.add(this.riders.object);
	}

	/** Takes the fair down once its visitor is far away, or home from it after the last day: it is
	 * seventy megabytes in the page and as many on the card. Coming back it is built once more. */
	private leave(off: number, reach: number, now: number): void {
		if (!this.fair || this.work) return;
		// A film's clock may leap back.
		if (off < reach || now < this.near) this.near = now;
		if (now - this.near < LINGER) return;
		const { fair, people, riders } = this;
		this.turned.remove(fair.mesh);
		for (const gone of [people, riders]) if (gone) this.object.remove(gone.object);
		for (const gone of [fair, riders, people]) gone?.dispose();
		this.halls.dispose();
		this.halls.doors(party.uInner.value);
		this.fair = this.looks = this.people = this.riders = undefined;
	}

	/** Goes on building, a little per frame; whoever arrives in one leap gets all of it at once. */
	private build(near: number, open: boolean, leap: boolean): void {
		const whole = leap && near < 250;
		if (!room.made) return;
		if (near < REACH && !this.work) {
			if (!this.field) this.work = this.raise();
			else if (open && !this.fair) this.work = this.raiseFair();
		}
		const began = performance.now();
		while (this.work && (whole || performance.now() - began < BUDGET))
			if (this.work.next().done) {
				this.work = undefined;
				if (whole && open && !this.fair) this.work = this.raiseFair();
			}
	}

	update(frame: Frame): void {
		const { air, camera } = frame;
		const [a, b] = toField(camera.position.x, camera.position.z);
		const open = isOpen(air.season);
		// A film cuts, a walker does not: only a cut in place or season may cost a long frame.
		const leap = Math.hypot(a - this.eye.x, b - this.eye.z) > 60 || air.season !== this.season;
		this.season = air.season;
		const off = Math.hypot(Math.max(offField(a, b), 0), frame.above * 0.6);
		this.leave(off, open ? 2 * REACH : REACH, frame.time);
		this.build(off, open, leap);
		this.eye.set(a, camera.position.y, b);
		party.uParty.value = open ? 1 : 0;
		party.uFull.value = open ? crowdAt(air.hour) : 0;
		fairLight.uFairOn.value = open && this.fair ? lampsAt(air.hour, air.night) : 0;
		fairLight.uFairFill.value = skyFill(air, open);
		this.field?.update(air.season);
		const reach = frame.quality === 'low' ? 0.55 : frame.quality === 'medium' ? 0.8 : 1;
		this.hill?.see(this.eye, reach);
		if (!this.fair) return;
		this.fair.mesh.visible = open;
		if (this.people) this.people.object.visible = open;
		if (this.riders) this.riders.object.visible = open;
		this.halls.object.visible = open;
		this.mug.object.visible = false;
		glow.now = 0;
		if (!open) return;
		this.fair.see(this.eye, reach);
		this.looks?.update(frame, this.eye, runsAt(air.hour));
		this.people?.update(frame, crowdAt(air.hour));
		const { exposure = 0.5 } = this.kit.scene.userData.light ?? {};
		this.halls.update(frame, a, b, exposure, leap);
		this.halls.doors(party.uInner.value);
		this.mug.update(frame.time, frame.quality, this.halls.light);
		const tent = tentAt(a, b);
		glow.now = tent ? 0.8 * (this.halls.light(tent)?.uniforms.uHallGain.value ?? 0) : 0;
	}

	/** From the far streets it is hidden, and then `update` is not called. */
	away({ camera, time }: Frame): void {
		this.leave(offField(...toField(camera.position.x, camera.position.z)), REACH, time);
	}

	dispose(): void {
		wiesnSeam.uWiesnThere.value = 0;
		this.field?.dispose();
		this.hill?.dispose();
		this.fair?.dispose();
		this.riders?.dispose();
		this.people?.dispose();
		this.halls.dispose();
		this.mug.dispose();
		this.skin.dispose();
		this.names?.dispose();
		fairLight.uFair.value?.dispose();
	}
}

/** A city that streams gets only what stands all year; the rest comes after it (pieces.ts). */
export const buildWiesn = (kit: Kit): Part | Generator<unknown, Part> =>
	kit.comes?.has('Theresienwiese') ? place(kit) : new Wiesn(kit);
