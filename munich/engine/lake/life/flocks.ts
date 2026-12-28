// Every bird at the lake in one frame: where its table says it is, how far somebody pushed it off
// that place, what it is doing, and whether the camera would see it. Only then are its bones
// worked out. Nothing is allocated here once the flocks are made.
import type { IUniform, PerspectiveCamera } from 'three';
import { chance } from '../../people/random';
import type { Frame } from '../../part';
import { act, actNumber, type Moment } from './birds/acts';
import { Aviary } from './birds/aviary';
import type { Kind } from './birds/kinds';
import { mixPose, newPose, P, type Spot } from './birds/skeleton';
import type { FlockPlan, Ground } from './ways/flock';
import { trace } from './ways/flock';
import { type Comer, newShove, type Shove, shove } from './ways/shy';
import { type Swoop, swoop } from './ways/swoop';
import { type Here, newHere, type Track, whereIs } from './ways/track';

export type Bird = {
	kind: number;
	size: number;
	/** Metres from tail to breast. */
	long: number;
	own: number;
	track: Track;
	shove: Shove;
	guard: boolean;
	/** The first of its flock, whose wake stands for all when they are far. */
	leads: boolean;
	young: number;
};

const smooth = (a: number, b: number, v: number) => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};
/** Metres up to which a bird throws a shadow of its own. */
const SHADOWS = 46;
/** Seconds one act takes to turn into the next. */
const CHANGE = 0.75;
/** Pixels a trunk must cover for each fineness, for a picture 1080 high. */
const PIXELS = [230, 70, 20] as const;
const LEAST = 2.2;
const DIVE = actNumber('dive');
const GO = actNumber('go');
const ALERT = actNumber('alert');
const HISS = actNumber('hiss');
/** From here on in the list a bird is in the air, or as good as. */
const RUN = actNumber('run');
const NOBODY: readonly Comer[] = [];
/** The name under which the ways of the swallows are handed in. */
export const HUNTS = 'swallows';

export class Flocks {
	readonly birds: Bird[] = [];
	readonly aviary: Aviary;
	/** Whether the swallows are here. */
	summer = true;
	/** Of the last frame: birds asked for, shown, and the flocks' own milliseconds. */
	readonly seen = { asked: 0, shown: 0 };
	private readonly long: Float32Array;
	private readonly swallow: number;
	private readonly here: Here = newHere();
	private readonly pose = newPose();
	private readonly spare = newPose();
	private readonly other = newPose();
	private readonly spot: Spot = { x: 0, y: 0, z: 0, heading: 0, size: 1 };
	private readonly moment: Moment = {
		...{ gone: 0, speed: 0, rise: 0, swing: 0, afloat: 0, since: 0, lasts: 1 },
		...{ own: 0, time: 0 }
	};

	constructor(
		/** The painted coats, see birds/painter.ts. */
		plumage: IUniform,
		readonly kinds: readonly Kind[],
		plans: readonly FlockPlan[],
		private readonly ground: Ground,
		private readonly surface: (x: number, z: number, time: number) => number,
		swallows: readonly Swoop[] = [],
		/** Ways that are worked out already, by the name of their flock or of the swallows, and birds
		 * that are made. */
		made?: ReadonlyMap<string, Track[]>,
		aviary?: Aviary
	) {
		this.aviary = aviary ?? new Aviary(kinds, plumage);
		this.long = Float32Array.from(kinds, ({ shape }) => {
			const { trunk } = shape;
			return trunk[trunk.length - 1]![0] - trunk[0]![0] + shape.neck.long * 0.5;
		});
		for (const plan of plans) {
			const tracks = made?.get(plan.name) ?? trace(plan, ground);
			plan.members.forEach((m, i) =>
				this.birds.push({
					kind: m.kind,
					size: m.size,
					long: this.long[m.kind]! * m.size,
					own: chance(plan.seed * 64 + i, 9),
					track: tracks[i]!,
					shove: newShove(),
					guard: !!m.guard,
					leads: i === 0,
					young: m.young ?? 0
				})
			);
		}
		const kind = kinds.findIndex((k) => k.name === 'swallow');
		this.swallow = kind;
		const hunts = made?.get(HUNTS);
		swallows.forEach((s, i) => {
			const track = hunts?.[i] ?? swoop(s, ground.level, ground.toBank, ground.crowns);
			this.birds.push({
				...{ kind, size: 1, long: this.long[kind]!, own: chance(s.seed, 9) },
				...{ guard: false, leads: false, young: 0, track, shove: newShove() }
			});
		});
	}

	/** Metres a kind walks aside in a second when it has to. */
	private hurry(bird: Bird): number {
		const { gait } = this.kinds[bird.kind]!;
		return this.here.afloat > 0.5 ? gait.swim * 3 : gait.walk * 2.4;
	}

	/**
	 * One frame. `each` hears of every bird that is swimming near the viewer, for wakes and rings.
	 */
	update(
		{ camera, time, dt }: Frame,
		comers: readonly Comer[],
		each?: (x: number, z: number, here: Here, heading: number, far: number, bird: Bird) => void
	): void {
		const { here, spot, aviary } = this;
		this.lens(camera);
		aviary.begin();
		this.seen.asked = this.birds.length;
		for (let i = 0; i < this.birds.length; i++) {
			const bird = this.birds[i]!;
			if (!this.summer && bird.kind === this.swallow) continue;
			whereIs(bird.track, time, here);
			const s = bird.shove;
			const flies = here.doing >= RUN;
			shove(s, here.x, here.z, dt, this.hurry(bird), flies ? NOBODY : comers, bird.own);
			this.place(bird, time);
			const far = this.distance(spot.x, spot.y, spot.z);
			if (each && far < 140 && here.afloat > 0.5)
				each(spot.x, spot.z, here, spot.heading, far, bird);
			const { long } = bird;
			const pixels = (long / Math.max(far, 0.1)) * this.scale;
			if (pixels < LEAST) continue;
			const seen = this.inView(spot.x, spot.y + long * 0.4, spot.z, long * 1.6);
			if (!seen && far > SHADOWS * 0.5) continue;
			this.hold(bird, time);
			const fine = pixels > PIXELS[0] ? 0 : pixels > PIXELS[1] ? 1 : pixels > PIXELS[2] ? 2 : 3;
			if (!aviary.put(bird.kind, this.pose, spot, fine, far < SHADOWS, seen)) break;
		}
		aviary.end();
		this.seen.shown = aviary.count;
	}

	private place(bird: Bird, time: number): void {
		const { here, spot, ground } = this;
		const { shove: s } = bird;
		spot.x = here.x + s.x;
		spot.z = here.z + s.z;
		const off = Math.hypot(s.x, s.z);
		const swims = here.afloat > 0.5 && (off < 0.3 || ground.toBank(spot.x, spot.z) < 0);
		if (swims) spot.y = ground.level + this.surface(spot.x, spot.z, time);
		else spot.y = off < 0.05 || here.doing >= RUN ? here.y : ground.height(spot.x, spot.z);
		here.afloat = swims ? 1 : off < 0.3 ? here.afloat : 0;
		spot.size = bird.size;
		spot.young = bird.young;
		// Pushed aside it turns the way it goes.
		const v = Math.hypot(s.vx, s.vz);
		const w = smooth(0.04, 0.22, v);
		const swing = Math.atan2(s.vx, -s.vz) - here.heading;
		const turn = swing - Math.round(swing / (Math.PI * 2)) * Math.PI * 2;
		spot.heading = here.heading + turn * w;
		here.gone += s.gone;
		here.speed += v;
	}

	/** Its pose: the act of the moment, blended with the last one, and what an offence does to it. */
	private hold(bird: Bird, time: number): void {
		const { here, moment: m, pose, spare, other } = this;
		const kind = this.kinds[bird.kind]!;
		m.gone = here.gone / bird.size;
		m.speed = here.speed;
		m.rise = here.rise;
		m.swing = here.swing;
		m.afloat = here.afloat;
		m.own = bird.own;
		m.time = time;
		m.since = here.since;
		m.lasts = here.lasts;
		act(pose, spare, kind, here.doing, m);
		if (here.since < CHANGE && here.before !== here.doing && here.doing !== DIVE) {
			m.since = 99;
			act(other, spare, kind, here.before === DIVE ? GO : here.before, m);
			mixPose(pose, other, pose, smooth(0, CHANGE, here.since));
		}
		const { upset } = bird.shove;
		if (upset < 0.08) return;
		// A gander does not run from everybody.
		const cross = bird.guard && upset > 0.55 && here.afloat < 0.5;
		m.since = 99;
		act(other, spare, kind, cross ? HISS : upset > 0.3 ? ALERT : GO, m);
		mixPose(pose, pose, other, smooth(0.08, 0.3, upset));
		pose[P.puff] = 1 + 0.06 * upset;
	}

	private scale = 1;
	private readonly e = new Float64Array(16);
	private readonly l = [1, 1];
	private lens(camera: PerspectiveCamera): void {
		for (let i = 0; i < 16; i++) this.e[i] = camera.matrixWorld.elements[i]!;
		const p = camera.projectionMatrix.elements;
		this.l[0] = p[0]!;
		this.l[1] = p[5]!;
		this.scale = p[5]! * 540;
	}

	private distance(x: number, y: number, z: number): number {
		const { e } = this;
		return Math.hypot(x - e[12]!, y - e[13]!, z - e[14]!);
	}

	private inView(x: number, y: number, z: number, r: number): boolean {
		const { e, l } = this;
		const dx = x - e[12]!;
		const dy = y - e[13]!;
		const dz = z - e[14]!;
		const deep = -(dx * e[8]! + dy * e[9]! + dz * e[10]!);
		if (deep < -r) return false;
		const across = Math.abs(dx * e[0]! + dy * e[1]! + dz * e[2]!);
		const high = Math.abs(dx * e[4]! + dy * e[5]! + dz * e[6]!);
		return across * l[0]! < deep + r * (l[0]! + 1) && high * l[1]! < deep + r * (l[1]! + 1);
	}

	dispose(): void {
		this.aviary.dispose();
	}
}
