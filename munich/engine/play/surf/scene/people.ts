// Everybody at the wave as one part: grows the bodies once, then every frame tells the round, the
// watchers and the spray what second it is.
import { Group, type WebGLRenderer } from 'three';
import { atOnce, type Frame, type Part, type Turn } from '../../../part';
import { surfaceAt, ZERO } from '../../../eisbach/plan';
import { CUTS } from '../body/board';
import { Dog, growDog } from './dog';
import { growBoard, growSeat, STILL } from '../body/seat';
import { newBones, solve } from '../body/skeleton';
import { grow, type Who } from '../body/wear';
import { Figures, type Model, UNSEEN } from '../look/figures';
import { Murk } from '../look/murk';
import { ROW } from '../look/shader';
import { type Dress, dressFor, paintSurfer, RIDERS, riding, standing, SURFERS } from './cast';
import { FALLS, Fan, NOTHING, RIDES } from '../look/fan';
import { type Riding, ridingAt } from '../ride/path';
import { Surfing } from '../ride/surfing';
import { Surfer } from '../ride/walker';
import { stageAt } from './motion';
import { Own } from './own';
import { Round } from './round';
import { Watch } from './watch';
import { paintWatcher, watching, WATCHERS_BY } from './watchers';
import { type Crowd, crowdOf, putOff, riderNow } from './when';

/** Which model a body gets: by how much of the picture's height a grown person fills there. */
export const FINE = [0.42, 0.1] as const;
/** So many at most are drawn with every finger. */
const MOST = 3;
/** Metres from which a surfer is no longer worth a point. */
const GONE = 170;
/** The wave's middle; further than this from it nothing is worked out. */
const AT = [911, -681] as const;
const REACH = 190;
/** Sky an open place sees: over the water, on the banks under the trees, by the bridge. */
const OPEN = { rider: 0.95, east: 0.72, west: 0.75, bridge: 0.95 } as const;

/** Pictures one's own trail reaches back. */
const TRAIL = 240;
/** Whoever plays: a plain black suit, no face, because the eyes are ours. */
const MINE = { ...SURFERS[4]!, bare: true };

const modelOf = (who: Who): Model => ({ grown: grow(who), bind: solve(who.pose, newBones()) });

/** Bodies in the order of their rows: surfers, riders, watchers, the beam to sit on. */
function* bodies(): Generator<Model> {
	// Two surfers of the same build, hair, pose and board share one body; colours tell them apart.
	const alike = new Map<string, Model>();
	for (const [i, s] of SURFERS.entries()) {
		const key = [s.pose, s.hair, s.cut, !!s.woman].join();
		if (!alike.has(key)) alike.set(key, modelOf(standing(s, i + 1)));
		yield alike.get(key)!;
	}
	for (const [i, hair] of RIDERS.entries()) yield modelOf(riding(hair, i + 40));
	const watchers: Model[] = [];
	for (const [i, w] of WATCHERS_BY.entries()) {
		const model = w.like === undefined ? modelOf(watching(w, i + 60)) : watchers[w.like]!;
		watchers.push(model);
		yield model;
	}
	yield { grown: growSeat(), bind: solve(STILL, newBones()) };
	yield { grown: growDog(), bind: solve(STILL, newBones()) };
	yield { grown: growBoard(CUTS.short), bind: solve(STILL, newBones()) };
}
export const growAll = (): Model[] => [...bodies()];

export class People implements Part {
	readonly layer = 'people' as const;
	readonly object = new Group();
	private readonly figures: Figures;
	private readonly round: Round;
	private readonly watch: Watch;
	private readonly seat: number;
	private readonly dog: Dog;
	private readonly fan: Fan;
	private readonly own: Own;
	private readonly murk = new Murk();
	private crowd: Crowd = crowdOf('summer', 'clear', 4);
	private look = '';
	/** Surfing it yourself; whoever moves the player asks object.userData.surfer. */
	readonly surfing = new Surfing();
	/** One's own ride, for the spray: x, y, z, yaw, roll, turn, second, and what it was. */
	private readonly trail = new Float64Array(TRAIL * 8).fill(-1e9);
	private trailed = 0;
	/** True while a camera elsewhere looks at the player: then there is a head, too. */
	watched = false;
	private wear: Dress = 'summer';
	private dressed = '';
	private readonly eye = { x: 0, y: 0, z: 0, ax: 0, ay: 0, az: 0, tan: 1, wide: 1 };

	constructor(models: readonly Model[], renderer?: WebGLRenderer) {
		this.object.name = 'people';
		this.figures = new Figures(models);
		this.fan = new Fan(renderer);
		this.object.add(this.figures.object, this.fan.mesh, this.murk.mesh);
		this.object.userData.surfing = this.surfing;
		this.object.userData.surfer = new Surfer(this.surfing);
		this.object.userData.people = this;
		this.own = new Own(this.figures, SURFERS.length);
		const stand = SURFERS.map((_, i) => i);
		const ride = RIDERS.map((_, i) => SURFERS.length + i);
		const first = SURFERS.length + RIDERS.length;
		const fine = this.fineness;
		this.round = new Round(this.figures, { stand, ride }, fine);
		this.watch = new Watch(this.figures, first, fine);
		this.seat = first + WATCHERS_BY.length;
		this.dog = new Dog(this.figures, this.seat + 1);
		for (const [i, w] of WATCHERS_BY.entries())
			paintWatcher(this.figures, first + i, w, OPEN.bridge);
		this.figures.set(this.seat, ROW.state, [0, 0, 0], OPEN.bridge);
		const rest = stageAt(new Float64Array(12), 905.86, ZERO + 1.96, -674.86, -0.425, 1);
		this.figures.pose(this.seat, solve(STILL, newBones()), rest);
		// The board one may take lies upside down on the wooden lid at the deck's upper end.
		const lies = stageAt(rest, 905.12, ZERO + 0.745, -679.8, 3.3, 1, 0, Math.PI);
		this.figures.pose(this.seat + 2, solve(STILL, newBones()), lies);
	}

	/** How fine a body has to be for the camera of this frame. */
	private readonly fineness = (x: number, y: number, z: number): number => {
		const { eye } = this;
		const [dx, dy, dz] = [x - eye.x, y - eye.y, z - eye.z];
		const far = Math.hypot(dx, dy, dz);
		if (far > GONE) return -1;
		// Outside the picture only their shadows can still be seen.
		const ahead = dx * eye.ax + dy * eye.ay + dz * eye.az;
		const aside = Math.sqrt(Math.max(far * far - ahead * ahead, 0));
		if (ahead < -1 || aside - 1.1 > Math.max(ahead + 0.6, 0) * eye.wide)
			return far < 40 ? UNSEEN : -1;
		const fills = 1.8 / (2 * Math.max(far, 0.4) * eye.tan);
		return fills > FINE[0] ? 0 : fills > FINE[1] ? 1 : 2;
	};

	update(frame: Frame): void {
		const { position, matrixWorld, fov, aspect } = frame.camera;
		this.object.visible =
			Math.hypot(position.x - AT[0], position.y - ZERO, position.z - AT[1]) < REACH;
		if (!this.object.visible) return;
		const m = matrixWorld.elements;
		Object.assign(this.eye, position);
		[this.eye.ax, this.eye.ay, this.eye.az] = [-m[8]!, -m[9]!, -m[10]!];
		this.eye.tan = Math.tan((fov * Math.PI) / 360);
		this.eye.wide = this.eye.tan * Math.hypot(1, aspect);
		const { season, weather, hour } = frame.air;
		const wear = dressFor(season, weather);
		if (wear !== this.dressed) this.dress(wear);
		const look = `${season} ${weather} ${hour}`;
		if (look !== this.look) {
			this.look = look;
			this.crowd = crowdOf(season, weather, hour);
			this.fan.forget();
		}
		const { crowd, surfing } = this;
		if (surfing.mine) putOff(frame.time + 1.5);
		this.round.update(frame, frame.time, crowd, this.lend);
		surfing.taken = this.round.now.on;
		this.watch.update(frame, crowd);
		this.follow(frame.time);
		this.figures.show(this.seat, crowd.mild ? 0 : -1);
		const free = surfing.phase === 'none' && crowd.west + crowd.east > 0;
		this.figures.show(this.seat + 2, free ? this.fineness(905.1, ZERO + 0.7, -679.8) : -1);
		this.dog.update(frame.time, crowd.watchers > 0.3, this.fineness);
		this.figures.thin(this.eye, MOST, surfing.phase === 'none' ? -1 : SURFERS.length);
		this.figures.done();
		this.fan.update(frame.time, surfing.mine ? this.iRode : this.theyRode);
		// Only somebody who fell in has his eyes under water.
		const wet = surfing.phase === 'fall' || surfing.phase === 'under' || surfing.phase === 'swim';
		const level = wet ? (surfaceAt(position.x, position.z, frame.time)?.level ?? null) : null;
		const storm = surfing.phase === 'under' ? 1 - 0.75 * Math.min(surfing.since / 1.5, 1) : 1;
		this.murk.update(position, level, storm);
	}
	/** One's own body, dressed like the first of the cast, and the trail of one's board. */
	follow(time: number): void {
		const { own, surfing, trail } = this;
		if (!own.update(surfing, time)) return;
		const me = this.watched ? SURFERS[4]! : MINE;
		paintSurfer(...([this.figures, SURFERS.length, me] as const), this.wear, 0.8);
		const { phase, since, at } = surfing;
		const falls = (phase === 'fall' && since > 0.5) || (phase === 'under' && since < 0.25);
		if (phase !== 'ride' && !falls) return;
		const r = own.riding;
		if (!this.trailed || time < trail[((this.trailed - 1) % TRAIL) * 8 + 6]!) this.fan.forget();
		const o = (this.trailed++ % TRAIL) * 8;
		trail.set([r.x, r.y, r.z, r.yaw, r.roll, r.turning, time, falls ? FALLS : RIDES], o);
		if (falls) trail.set([at.x, at.y, at.z], o);
	}
	private readonly theyRode = (time: number, out: Riding): 0 | 1 | 2 => {
		const who = riderNow(time, this.crowd);
		if (who) {
			ridingAt(who.ride, who.side, time, out);
			return RIDES;
		}
		return this.round.splash(time, this.crowd, out) ? FALLS : NOTHING;
	};
	private readonly iRode = (time: number, out: Riding): 0 | 1 | 2 => {
		const { trail } = this;
		let [best, least] = [-1, 0.05];
		for (let i = 0; i < TRAIL; i++) {
			const off = Math.abs(trail[i * 8 + 6]! - time);
			if (off < least) [best, least] = [i * 8, off];
		}
		if (best < 0) return NOTHING;
		[out.x, out.y, out.z] = [trail[best]!, trail[best + 1]!, trail[best + 2]!];
		[out.yaw, out.roll, out.turning] = [trail[best + 3]!, trail[best + 4]!, trail[best + 5]!];
		return trail[best + 7] === FALLS ? FALLS : RIDES;
	};
	/** What the season makes them wear. */
	private dress(wear: Dress): void {
		this.wear = this.dressed = wear;
		paintSurfer(...([this.figures, this.seat + 2, MINE] as const), wear, OPEN.west);
		for (const [i, s] of SURFERS.entries())
			paintSurfer(this.figures, i, s, wear, i < 8 ? OPEN.east : OPEN.west);
	}
	/** A rider has the colours and the board of the surfer who jumped. */
	private readonly lend = (rider: number, s: number): void =>
		paintSurfer(
			...([this.figures, SURFERS.length + rider, SURFERS[s]!] as const),
			this.wear,
			OPEN.rider,
			1
		);

	get triangles(): { seen: number; shaded: number } {
		return { seen: this.figures.seen, shaded: this.figures.shaded };
	}
	dispose(): void {
		this.figures.dispose();
		this.fan.dispose();
		this.murk.dispose();
	}
}

function* growing(): Generator<void, Model[]> {
	const models: Model[] = [];
	for (const model of bodies()) {
		models.push(model);
		yield;
	}
	return models;
}

/** Grows everybody a body at a time, so that whoever is already walking about does not freeze. */
export async function buildPeople(
	kit: { renderer?: WebGLRenderer; turn?: Turn } = {}
): Promise<People> {
	return new People(await (kit.turn ?? atOnce)(growing), kit.renderer);
}
