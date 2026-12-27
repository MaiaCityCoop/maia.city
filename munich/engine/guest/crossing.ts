// One person, one input, one picture without a cut: from an underground platform by train, up the
// stairs, over the roofs with the one zoom, down to a tram, along in a stranger's car, and out
// onto the lake in a rowing boat. For the gates, and as an example of what a film can ask for.
import { newPose, outward } from '../move/ride';
import { swing, type Wish } from '../move/wish';
import { commuteStop } from './commute';
import type { Hire } from './kinds/water/hire';
import { overPier } from './kinds/water/shore';
import type { Lifts } from './lifts';
import type { Offers } from './offer';
import type { Town } from './travel';
import { Trial } from './trial';

export type Whole = { town: Town; trains: Offers; street: Offers; lifts: Lifts; hire: Hire };
type At = { x: number; z: number };

/** Zoom over the roofs from which one looks for the next place. */
const OVER = 0.36;
/** A step this unlike the one before it is a cut: metres, and the share of the longer step. */
const CUT = { least: 0.12, share: 0.4 };

/** Metres within which nobody who walks gets round to a place beside them. */
const BEND = 1.4;

export class Crossing {
	readonly go: Trial;
	/** What was seen on the way that nobody should see. */
	readonly cuts: string[] = [];
	readonly path: number[] = [];
	private readonly last = [0, 0, 0];
	private readonly way = [0, 0, 0];
	private steps = 0;
	/** Seconds since one was last in or on something. */
	private since = 9;

	constructor(
		readonly city: Whole,
		private readonly from: number,
		at: { x: number; y: number; z: number; yaw: number },
		readonly dt = 1 / 30
	) {
		this.go = new Trial(city.town, from, at, dt);
	}

	step(wish: Partial<Wish> = {}): void {
		const { go, last, way } = this;
		go.step(wish);
		const { x, y, z } = go.t.m.cam;
		const now = [x - last[0]!, y - last[1]!, z - last[2]!];
		const long = Math.max(Math.hypot(...now), Math.hypot(...way));
		const jolt = Math.hypot(...now.map((v, i) => v - way[i]!));
		// The one zoom and the stairs belong to move/; here it is about getting on, along and off.
		const { on, m } = go.t;
		this.since = on ? 0 : this.since + this.dt;
		const ours = this.since < 1 && m.view.zoom === 0 && m.aim === 0;
		if (this.steps++ > 2 && ours && jolt > CUT.least && jolt > long * CUT.share)
			this.cuts.push(`${jolt.toFixed(2)} m at ${go.time.toFixed(2)}, ${this.where()}`);
		now.forEach((v, i) => (way[i] = v));
		[last[0], last[1], last[2]] = [x, y, z];
		this.path.push(x, y, z, go.t.m.cam.yaw, go.t.m.cam.pitch);
	}

	/** Where the eye was at a second of the way. */
	at(time: number): { x: number; y: number; z: number } {
		const n = this.path.length / 5;
		const u = Math.min(Math.max((time - this.from) / this.dt - 1, 0), n - 1);
		const i = Math.min(Math.floor(u), n - 2);
		const mix = (k: number) => {
			const a = this.path[i * 5 + k]!;
			return a + (this.path[i * 5 + 5 + k]! - a) * (u - i);
		};
		return { x: mix(0), y: mix(1), z: mix(2) };
	}

	private where(): string {
		const { on, m } = this.go.t;
		return `${on ? `in ${on.ride.id}` : m.way} zoom ${m.view.zoom.toFixed(3)}`;
	}

	until(done: () => boolean, most: number, wish: () => Partial<Wish> = () => ({})): boolean {
		for (let i = 0; i < most / this.dt; i++) {
			if (done()) return true;
			this.step(wish());
		}
		return done();
	}

	/** Does what the one key offers, as soon as it offers it. */
	does(what: string, most: number, wish?: () => Partial<Wish>): boolean {
		const { t } = this.go;
		if (!this.until(() => t.say.does === what, most, wish)) return false;
		this.step({ act: true });
		return true;
	}

	/** Turned towards a place, and on to it. */
	private heads({ x, z }: At, fast: number): Partial<Wish> {
		const { cam, view } = this.go.t.m;
		const [dx, dz] = [x - view.x, z - view.z];
		const off = swing(cam.yaw, Math.atan2(dx, -dz));
		const far = Math.hypot(dx, dz);
		const turn = Math.max(Math.min(off * 0.12, 0.06), -0.06);
		return { turn, ahead: Math.abs(off) < 0.5 ? Math.min(far / 25, 1) : 0, fast };
	}

	/** Up over the roofs, there, and down again. */
	fly(to: At): boolean {
		const { m } = this.go.t;
		m.aim = OVER;
		if (!this.until(() => m.view.zoom > OVER - 0.02, 40)) return false;
		const near = () => Math.hypot(m.view.x - to.x, m.view.z - to.z) < 2;
		if (!this.until(near, 300, () => this.heads(to, 1))) return false;
		m.aim = 0;
		return this.until(() => m.view.zoom < 0.005 && m.glide >= 1, 30);
	}

	walk(to: At, close = 0.6, most = 60): boolean {
		const { m } = this.go.t;
		const far = () => Math.hypot(m.walker.x - to.x, m.walker.z - to.z);
		return this.until(
			() => far() < close,
			most,
			() => {
				const wish = this.heads(to, 0);
				// So near one turns on the spot: in a bend one would walk past it, and into a boat there.
				return far() < BEND && !wish.ahead ? wish : { ...wish, ahead: 0.8 };
			}
		);
	}

	/** Along by a line: to a door, in, a seat, out at the next stop. */
	line(offers: Offers, kind: string, reach: number): string {
		const { go } = this;
		const { x, y, z } = go.t.m.walker;
		const stop = () => commuteStop(offers, kind, [x, y, z], reach, go.time, this.city.town);
		let at = stop();
		if (!this.until(() => (at ??= stop()) !== null, 900)) return `no ${kind} came`;
		if (!this.walk(at!, 0.5, 12) || !this.does('board', 5)) return `missed the ${kind}`;
		if (!this.does('sit', 6)) return `no seat in the ${kind}`;
		const ran = this.until(() => !go.t.on!.fresh, 90);
		if (!ran || !this.does('leave', 400)) return `never out of the ${kind}`;
		return this.until(() => !go.t.on, 8) ? '' : `stuck in the ${kind}`;
	}

	/** Where trams or buses of a line stop: beside a door of the one that stands nearest now. */
	stopNear(offers: Offers, kind: string): At | null {
		const { go, city } = this;
		const { x, y, z } = go.t.m.walker;
		return commuteStop(offers, kind, [x, y, z], 1500, go.time, city.town);
	}

	/** By thumb with whoever stops, some way, and out again. */
	thumb(at: At, kind: string | null): string {
		const { go, city } = this;
		city.lifts.wants = kind;
		if (!this.walk(at, 0.4)) return 'no way to the kerb';
		if (!this.does('hail', 5)) return 'no place to stop';
		if (!this.does('board', 240)) return 'nobody stopped';
		if (!this.until(() => !!go.t.on && !go.t.on.climb, 8)) return 'did not get in';
		this.until(() => false, 15);
		if (!this.does('stop', 60)) return 'nobody listened';
		if (!this.does('leave', 300)) return 'never let out';
		return this.until(() => !go.t.on, 8) ? '' : 'stuck in the car';
	}

	/** Into the stern of a boat with somebody at the oars, out on the lake and back to land. */
	boat(): string {
		const { go, city } = this;
		const { time } = go;
		const pose = newPose();
		const at = { x: 0, y: 0, z: 0 };
		const boat = city.hire.lake.boats.find((b) => b.kind === 'rowboat' && b.open());
		if (!boat?.pose(time, 0, pose)) return 'no boat at the jetty';
		outward(pose, 0, 0.45, -2.95, at);
		const [land, ...planks] = overPier(at.x, at.z);
		if (!this.fly(land!) || !planks.every((p) => this.walk(p, 0.4))) return 'no way onto the jetty';
		if (!this.does('board', 6)) return 'no way into the boat';
		const { m } = go.t;
		this.until(
			() => m.view.zoom > 0.19,
			30,
			() => {
				m.aim = 0.2;
				return {};
			}
		);
		this.until(
			() => m.view.zoom === 0,
			30,
			() => {
				m.aim = 0;
				return {};
			}
		);
		this.until(() => false, 30);
		if (!this.does('stop', 5) || !this.does('leave', 400)) return 'never landed';
		return this.until(() => !go.t.on, 8) ? '' : 'stuck in the boat';
	}
}
