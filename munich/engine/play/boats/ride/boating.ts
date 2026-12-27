// Going out on the lake yourself. One walks up to a boat, steps in, rows or pedals, and steps out
// wherever a pier or a low bank is within a stride. This is the whole ride without a picture:
// give it wishes and it gives back a boat and a pair of eyes.
//
//   const spot = boating.nearest(x, z);          // a boat within reach of where one stands
//   if (spot) boating.board(spot.berth, time);
//   const cam = boating.step(wish, dt, time, wind);
//   const out = boating.landing() && boating.leave();   // where the feet come down, or null
import { type Cam, clamp, ease, newCam, share, swing, type Wish } from '../../../move/wish';
import { groundAt, HIRE, LEVEL, toBank } from '../../../lake/place';
import { BERTHS } from '../lake/berths';
import { Fleet } from '../lake/fleet';
import { newFloat } from '../lake/float';
import { lieAt } from '../lake/moored';
import { SEATS } from '../model/pedalboat';
import { BENCH } from '../model/fitout';
import { Obstacles } from './around';
import { Marks } from './marks';
import { type Craft, launch, step } from './physics';

/** Metres one steps down or up at most, and seconds that takes. */
const STRIDE = 1.15;
const ENTRY = 2.4;
/** Seconds after which a boat one has shoved is back on its round. */
const BACK = 25;
/** The wind between the trees, as a share of that over the roofs. */
const LEE = 0.55;

/** The eye rests on the hands and the stern as much as on the lake. */
const REST = 0.22;

export type Spot = { x: number; y: number; z: number };
/** Somebody else who moves boats of the hire: those berths are not ours, and theirs float too. */
export type Others = { mine(berth: number): boolean; add(to: Obstacles): void };

export class Boating {
	craft: Craft | null = null;
	/** The berth the boat came from; it is empty meanwhile. */
	berth = -1;
	/** 0 on the pier, 1 seated. */
	seated = 0;
	readonly cam: Cam = newCam();
	/** Where the head looks, from straight ahead of the seat: right and up. */
	head = { turn: 0, tilt: 0 };
	readonly obstacles = new Obstacles();
	/** Rings the oars leave on the lake. */
	readonly marks = new Marks();
	/** True while a camera elsewhere looks at the boat: then its rower has a head, too. */
	watched = false;
	/** Boats out this hour; the picture says how many. */
	out = 0;
	others: Others | null = null;
	private readonly eyes = new Float64Array(3);
	private readonly from = newCam();
	private readonly float = newFloat();
	private entered = 0;

	constructor(readonly fleet: Fleet = new Fleet(0)) {}

	/** The boat one could step into from here, or null. */
	nearest(x: number, z: number): { berth: number; x: number; z: number } | null {
		let best = -1;
		let least = 2.4;
		BERTHS.forEach((b, i) => {
			if (i === this.berth || this.others?.mine(i)) return;
			for (const [tx, , tz] of b.ties) {
				const d = Math.hypot(tx - x, tz - z);
				if (d < least) [least, best] = [d, i];
			}
		});
		return best < 0 ? null : { berth: best, x: BERTHS[best]!.x, z: BERTHS[best]!.z };
	}

	/** Steps into the boat of a berth. Without eyes to come from one sits there at once. */
	board(berth: number, time: number, from?: Cam): void {
		const b = BERTHS[berth]!;
		const f = lieAt(b, berth, time, 2, this.float);
		this.craft = launch(b.kind, f.x, f.z, f.yaw);
		this.marks.forget();
		this.berth = berth;
		this.seated = from ? 0 : 1;
		this.entered = 0;
		this.head.turn = this.head.tilt = 0;
		if (from) Object.assign(this.from, from);
	}

	step(wish: Wish, dt: number, time: number, wind: { x: number; z: number }): Cam {
		const { craft } = this;
		if (!craft) return this.cam;
		this.look(wish, dt);
		if (this.seated < 1) this.enter(craft, dt);
		this.list(craft, time, dt);
		breeze.x = wind.x * LEE;
		breeze.z = wind.z * LEE;
		step(craft, this.seated < 1 ? idle : wish, dt, time, this.obstacles.around, breeze);
		this.marks.note(craft, time);
		// Turning round on a bench moves weight, and the boat answers.
		craft.rollRate += clamp(wish.turn, -0.05, 0.05) * 0.22;
		return this.eye(craft);
	}

	/** One foot, then the other: the boat dips to that side, swings back and gives way. */
	private enter(c: Craft, dt: number): void {
		const before = this.entered;
		this.entered += dt;
		const at = (second: number) => before < second && this.entered >= second;
		if (at(0.7)) {
			c.rollRate += 0.34;
			c.lift -= 0.1;
			c.pitchRate -= 0.1;
		}
		if (at(1.35)) c.rollRate -= 0.42;
		if (at(1.95)) c.rollRate += 0.16;
		this.seated = clamp(this.entered / ENTRY, 0, 1);
	}

	/** Boats close enough to touch; those that were touched give way and drift back later. */
	private list(c: Craft, time: number, dt: number): void {
		const { obstacles, fleet, float } = this;
		const { shoved } = fleet;
		for (let i = 0; i < obstacles.touched; i++) {
			const s = obstacles.shoves[i]!;
			if (s.id < 1000 || s.id >= 2000) continue;
			shoved[(s.id - 1000) * 2]! += s.x;
			shoved[(s.id - 1000) * 2 + 1]! += s.z;
		}
		for (let i = 0; i < shoved.length; i++) shoved[i]! *= 1 - share(dt, BACK);
		obstacles.begin();
		for (let i = 0; i < BERTHS.length; i++) {
			const b = BERTHS[i]!;
			if (this.others?.mine(i)) continue;
			if (i !== this.berth && Math.abs(b.x - c.x) + Math.abs(b.z - c.z) < 7)
				obstacles.add(i, b.kind, lieAt(b, i, time, 2, float));
		}
		for (let i = 0; i < Math.min(this.out, fleet.count); i++) {
			fleet.at(i, time, float);
			if (Math.abs(float.x - c.x) + Math.abs(float.z - c.z) < 7)
				obstacles.add(1000 + i, fleet.rounds[i]!.kind, float);
		}
		this.others?.add(obstacles);
	}

	private look(wish: Wish, dt: number): void {
		const { head } = this;
		head.turn = clamp(head.turn + wish.turn, -2.7, 2.7);
		head.tilt = clamp(head.tilt + wish.tilt, -1.2, 0.9);
		// Whoever pulls hard looks where the boat goes only for a moment.
		if (wish.ahead && !wish.turn) head.turn *= 1 - share(dt, 6);
	}

	/** The camera at the eyes of the one who rows; it nods less than the boat, as a neck does. */
	private eye(c: Craft): Cam {
		const { cam, head } = this;
		const eyes = seatEyes(c, this.eyes);
		const [sin, cos] = [Math.sin(c.yaw), Math.cos(c.yaw)];
		const [l, u, a] = [eyes[0]!, eyes[1]!, eyes[2]!];
		const up = u + c.y;
		cam.x = c.x + sin * a - cos * l + cos * c.roll * up;
		cam.z = c.z - cos * a - sin * l + sin * c.roll * up;
		cam.y = LEVEL + up + l * c.roll + a * c.pitch;
		const face = (c.kind === 'row' ? Math.PI : 0) + head.turn;
		cam.yaw = c.yaw + face;
		const [fs, fc] = [Math.sin(face), Math.cos(face)];
		cam.pitch = head.tilt - REST + 0.55 * (c.pitch * fc - c.roll * fs);
		cam.roll = 0.6 * (c.roll * fc + c.pitch * fs);
		cam.fov = 70;
		if (this.seated < 1) this.arrive();
		return cam;
	}

	private arrive(): void {
		const { cam, from } = this;
		const t = ease(this.seated);
		cam.x = from.x + (cam.x - from.x) * t;
		cam.z = from.z + (cam.z - from.z) * t;
		// Down only once the foot is in the boat.
		cam.y = from.y + (cam.y - from.y) * ease(clamp((this.seated - 0.25) / 0.75, 0, 1));
		cam.yaw = from.yaw + swing(from.yaw, cam.yaw) * t;
		cam.pitch = from.pitch + (cam.pitch - from.pitch) * t - 0.55 * Math.sin(Math.PI * t);
		cam.fov = from.fov + (cam.fov - from.fov) * t;
	}

	/** Where one could step out right now, or null: planks or a bank within a stride. */
	landing(): Spot | null {
		const c = this.craft;
		if (!c || this.seated < 1 || Math.hypot(c.v, c.side) > 0.7) return null;
		const [sin, cos] = [Math.sin(c.yaw), Math.cos(c.yaw)];
		const half = c.kind === 'row' ? 0.7 : 0.8;
		for (const ahead of [0, -1.2, 1.2, 2.1, -2.1])
			for (const way of [1, -1]) {
				// Over the side, or over the bow and the stern where they run together.
				const side = Math.abs(ahead) > 2 ? way * 0.15 : way * half;
				const [x, z] = [c.x + sin * ahead + cos * side, c.z - cos * ahead + sin * side];
				const planks = onPier(x, z);
				if (planks) return planks;
				const off = -toBank(x, z);
				if (off > STRIDE) continue;
				const e = 0.4;
				const nx = toBank(x + e, z) - toBank(x - e, z);
				const nz = toBank(x, z + e) - toBank(x, z - e);
				const d = Math.hypot(nx, nz) || 1;
				const go = off + 0.75;
				const [lx, lz] = [x + (nx / d) * go, z + (nz / d) * go];
				const y = groundAt(lx, lz);
				if (toBank(lx, lz) > 0.2 && y - LEVEL < 1) return stand(lx, y, lz);
			}
		return null;
	}

	/** Steps out. The boat goes back to its berth: whoever helps at the pier sees to that. */
	leave(): Spot | null {
		const spot = this.landing();
		if (!spot) return null;
		this.craft = null;
		this.berth = -1;
		this.seated = 0;
		return { ...spot };
	}
}

const breeze = { x: 0, z: 0 };
/** Where the feet would come down. It is asked every frame, so there is only one of it. */
const foot: Spot = { x: 0, y: 0, z: 0 };
function stand(x: number, y: number, z: number): Spot {
	foot.x = x;
	foot.y = y;
	foot.z = z;
	return foot;
}
const idle: Wish = {
	...{ ahead: 0, side: 0, up: 0, spin: 0, turn: 0, tilt: 0, fast: 0, hold: false, act: false }
};

/** A place to stand on the pier next to a point at a boat's side, or null. */
function onPier(x: number, z: number): Spot | null {
	for (const pier of HIRE.piers)
		for (let i = 0; i + 1 < pier.length; i++) {
			const [a, b] = [pier[i]!, pier[i + 1]!];
			const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
			const long = Math.hypot(dx, dz);
			const along = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / long, 0.4, long - 0.4);
			const [px, pz] = [a[0] + (dx / long) * along, a[1] + (dz / long) * along];
			const d = Math.hypot(x - px, z - pz);
			if (d > HIRE.width / 2 + STRIDE) continue;
			const k = Math.min((HIRE.width / 2 - 0.5) / Math.max(d, 1e-3), 1);
			return stand(px + (x - px) * k, LEVEL + HIRE.deck, pz + (z - pz) * k);
		}
	return null;
}

/** The eyes of whoever sits at the oars or the pedals, in the boat's frame. They swing with the
 * stroke: far forward at the catch, over the bench at the finish. */
function seatEyes({ kind, oars }: Craft, out: Float64Array): Float64Array {
	if (kind === 'pedal') {
		out[0] = -SEATS.front.x;
		out[1] = SEATS.front.y + 0.81;
		out[2] = SEATS.front.z + 0.01;
		return out;
	}
	const reach = ((oars[0].sweep + oars[1].sweep) / 2 + 0.62) / 1.36;
	out[0] = 0;
	out[1] = BENCH.rower[1] + 0.83 - 0.05 * reach;
	out[2] = BENCH.rower[0] - 0.02 - 0.27 * reach;
	return out;
}
