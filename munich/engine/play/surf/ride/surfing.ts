// Surfing the wave yourself, from your own eyes. One walks up to the board that leans at the deck,
// takes it, waits until the wave is free, jumps, and rides for as long as one can. The fall is part
// of it: under, up again fifteen metres on, out over the kerb. No picture is needed for any of it.
//
//   const spot = surfing.nearest(x, z);        // the free board, within reach of where one stands
//   if (spot) surfing.board(time, eyes);
//   const cam = surfing.step(wish, dt, time);  // act: jump; side and ahead, or the mouse: the ride
//   const out = surfing.landing() && surfing.leave();
import { crestAt, landAt, surfaceAt, WAVE, wavePoint, westAt, ZERO } from '../../../eisbach/plan';
import { type Cam, clamp, ease, newCam, share, swing, type Wish } from '../../../move/wish';
import { type Board, launch, type Loss, ride } from './physics';

export type Phase = 'none' | 'wait' | 'jump' | 'ride' | 'fall' | 'under' | 'swim' | 'climb' | 'out';
/** Where one stands on the deck, at its end nearest to the bridge, and where the free board leans. */
export const START = { x: 905.85, z: -679.62, h: 0.6 } as const;
/** Metres across the stream where the board lands. */
const LAND = -2.7;
const STEP = 1 / 120;
const TIMES = { jump: 0.95, fall: 0.75, under: 1.7, climb: 2.3 } as const;
/** Metres the water carries one before one can hold on to the kerb. */
export const CARRIED = 15;
const UPSTREAM = Math.atan2(-WAVE.down[0], WAVE.down[1]);
const EYES = 1.66;

export class Surfing {
	phase: Phase = 'none';
	board_: Board | null = null;
	/** Seconds in this phase, and what ended the last ride and how long it was. */
	since = 0;
	lost: Loss | 'jumped' | null = null;
	lasted = 0;
	readonly cam: Cam = newCam();
	/** Seconds the queue has stood still because the wave was ours. */
	held = 0;
	/** True as long as somebody of the queue is on the wave; the picture says so. */
	taken = false;
	/** Where the body is when it is not on the board. */
	readonly at = { x: START.x, y: ZERO + START.h, z: START.z, yaw: Math.PI / 2 };
	/** What the hand leans, from a mouse or a finger; it goes back to the middle by itself. */
	private readonly hand = { side: 0, ahead: 0 };
	private readonly gaze = { turn: 0, tilt: 0 };
	private readonly from = newCam();
	private entered = 1;
	private rest = 0;
	private way = 1;

	/** The board one could take from here, or null. */
	nearest(x: number, z: number): { x: number; z: number } | null {
		if (this.phase !== 'none') return null;
		return Math.hypot(x - START.x, z - START.z) < 2.2 ? { x: START.x, z: START.z } : null;
	}

	/** Takes the board; one's eyes glide to the edge of the deck unless none are given. */
	board(_time: number, from?: Cam): void {
		this.enter('wait');
		Object.assign(this.at, { x: START.x, y: ZERO + START.h, z: START.z, yaw: Math.PI / 2 });
		this.gaze.turn = this.gaze.tilt = 0;
		this.hand.side = this.hand.ahead = 0;
		this.lost = null;
		this.entered = from ? 0 : 1;
		if (from) Object.assign(this.from, from);
	}
	private enter(phase: Phase): void {
		this.phase = phase;
		this.since = 0;
	}

	step(wish: Wish, dt: number, time: number): Cam {
		if (this.phase === 'none' || dt <= 0) return this.cam;
		if (this.mine) this.held += dt;
		this.feel(wish, dt);
		// Always the same small steps, so a slow machine rides like a fast one.
		this.rest += dt;
		for (let t = time - this.rest; this.rest >= STEP; this.rest -= STEP, t += STEP)
			this.small(wish, STEP, t + STEP);
		return this.eye(time, dt);
	}
	/** The wave is ours from the jump until the head comes up again. */
	get mine(): boolean {
		return ['jump', 'ride', 'fall', 'under'].includes(this.phase);
	}

	private feel(wish: Wish, dt: number): void {
		const { hand, gaze } = this;
		if (this.phase === 'ride' || this.phase === 'jump') {
			hand.side = clamp(hand.side + wish.turn * 1.5, -1, 1) * (1 - share(dt, 0.55));
			hand.ahead = clamp(hand.ahead + wish.tilt * 1.5, -1, 1) * (1 - share(dt, 0.55));
			gaze.turn *= 1 - share(dt, 0.4);
			gaze.tilt *= 1 - share(dt, 0.4);
			return;
		}
		gaze.turn = clamp(gaze.turn + wish.turn, -2.2, 2.2);
		gaze.tilt = clamp(gaze.tilt + wish.tilt, -1.1, 0.9);
	}

	private small(wish: Wish, dt: number, time: number): void {
		this.since += dt;
		this.entered = Math.min(this.entered + dt / 0.9, 1);
		const { since } = this;
		if (this.phase === 'wait') {
			if ((wish.act || wish.ahead > 0.6) && !this.taken && since > 0.5) this.enter('jump');
		} else if (this.phase === 'jump') {
			if (since >= TIMES.jump) this.land(time);
		} else if (this.phase === 'ride') this.surf(wish, dt, time);
		else if (this.phase === 'fall') {
			if (since >= TIMES.fall) this.enter('under');
			this.drift(wish, dt, time, 0.8);
		} else if (this.phase === 'under') {
			this.drift(wish, dt, time, 1.15);
			if (since >= TIMES.under) this.enter('swim');
		} else if (this.phase === 'swim') this.swim(wish, dt, time);
		else if (this.phase === 'climb' && since >= TIMES.climb) this.enter('out');
	}
	private land(time: number): void {
		const [x, z] = wavePoint(crestAt(LAND, time) - 1.25, LAND);
		this.board_ = launch(x, z, UPSTREAM - 0.35, 0.9, 0);
		// Nobody lands quite straight.
		this.board_.lean = 0.12 * Math.sin(time * 3.7);
		this.board_.leanRate = 0.25 * Math.sin(time * 5.1);
		this.enter('ride');
	}
	private surf(wish: Wish, dt: number, time: number): void {
		const b = this.board_!;
		const side = clamp(wish.side + this.hand.side, -1, 1);
		const ahead = clamp(wish.ahead + this.hand.ahead, -1, 1);
		const lost = ride(b, side, ahead, dt, time);
		this.lasted = b.age;
		if (!lost && !(wish.act && b.age > 1)) return;
		this.lost = lost ?? 'jumped';
		this.way = b.lean - b.even >= 0 ? 1 : -1;
		Object.assign(this.at, { x: b.x, y: b.y, z: b.z, yaw: b.yaw });
		this.enter('fall');
	}
	/** Carried by the water, which is faster in the middle; the walls push one off. */
	private drift(wish: Wish, dt: number, time: number, share_: number, off = 1): void {
		const { at } = this;
		const w = surfaceAt(at.x, at.z, time);
		const flow = w ? Math.hypot(w.flowX, w.flowZ) : 2;
		at.z -= flow * share_ * dt;
		const middle = westAt(at.z) + off;
		if (at.x < middle) at.x += (middle - at.x) * share(dt, 0.3);
		at.x += clamp(-wish.side, -1, 1) * 0.3 * dt;
		at.y = w?.level ?? at.y;
	}
	private swim(wish: Wish, dt: number, time: number): void {
		const { at } = this;
		const gone = WAVE.at[1] - at.z;
		this.drift(wish, dt, time, gone > CARRIED ? 0.2 : 0.75, 0.4);
		// Strokes to the bank in the west, slower against the stream.
		const bank = westAt(at.z) + 0.42;
		at.x += Math.max(bank - at.x, -1.35 * dt * (0.8 + 0.3 * Math.sin(time * 5)));
		at.yaw += swing(at.yaw, -Math.PI / 2 + 0.7) * share(dt, 0.9);
		if (gone > CARRIED - 1 && at.x - bank < 0.06) this.enter('climb');
	}

	/** The eyes, wherever the body is. */
	private eye(time: number, dt: number): Cam {
		const { cam, gaze } = this;
		const go = target;
		eyesOf[this.phase](this, go, time);
		go.yaw += gaze.turn;
		go.pitch += gaze.tilt;
		// A neck takes the sharpest out of it.
		const soft = this.phase === 'ride' ? share(dt, 0.07) : 1;
		cam.x = go.x;
		cam.y = go.y;
		cam.z = go.z;
		cam.yaw += swing(cam.yaw, go.yaw) * soft;
		cam.pitch += (go.pitch - cam.pitch) * soft;
		cam.roll += (go.roll - cam.roll) * soft;
		cam.fov = 78;
		if (this.entered < 1) this.arrive();
		return cam;
	}
	private arrive(): void {
		const { cam, from } = this;
		const t = ease(this.entered);
		for (const k of ['x', 'y', 'z', 'pitch', 'fov'] as const)
			cam[k] = from[k] + (cam[k] - from[k]) * t;
		cam.yaw = from.yaw + swing(from.yaw, cam.yaw) * t;
	}
	/** Used by the eyes and by the picture: which way one tips while falling. */
	get tips(): number {
		return this.way;
	}

	/** Dry land under one's feet, or null: on the deck while waiting, on the kerb afterwards. */
	landing(): { x: number; y: number; z: number } | null {
		if (this.phase === 'wait') return { x: START.x - 0.6, y: ZERO + START.h, z: START.z };
		if (this.phase !== 'out') return null;
		const [x, z] = [westAt(this.at.z) - 0.5, this.at.z];
		return { x, y: landAt(x, z), z };
	}
	/** Puts the board back and goes. */
	leave(): { x: number; y: number; z: number } | null {
		const spot = this.landing();
		if (!spot) return null;
		this.phase = 'none';
		this.board_ = null;
		return spot;
	}
}

const target: Cam = newCam();
/** Where the head of a surfer is, from the middle of the board: to the right, because one stands
 * sideways and bends over one's toes, ahead and up. */
export const HEAD = { right: 0.27, ahead: 0.2, up: 1.34 } as const;
const spot: [number, number] = [0, 0];
function over(x: number, z: number, yaw: number, aside: number): [number, number] {
	const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
	const right = HEAD.right + aside;
	spot[0] = x + cos * right + sin * HEAD.ahead;
	spot[1] = z + sin * right - cos * HEAD.ahead;
	return spot;
}
type Eyes = (s: Surfing, out: Cam, time: number) => void;
function put(out: Cam, x: number, y: number, z: number, yaw: number, pitch: number, roll: number) {
	out.x = x;
	out.y = y;
	out.z = z;
	out.yaw = yaw;
	out.pitch = pitch;
	out.roll = roll;
}
/** On the board: over its middle, knees bent, looking where it goes and at the nose of the board. */
function riding(s: Surfing, out: Cam, time: number): void {
	const b = s.board_!;
	const level = surfaceAt(b.x, b.z, time)?.level ?? ZERO;
	b.y = level + 0.02;
	const tall = HEAD.up - 0.1 * Math.min(Math.abs(b.edge) * 2, 1);
	const lean = Math.sin(b.lean) * tall;
	const [x, z] = over(b.x, b.z, b.yaw, lean);
	const yaw = b.yaw + clamp(b.yawRate * 0.28, -0.5, 0.5);
	put(out, x, b.y + Math.cos(b.lean) * tall, z, yaw, -0.5, 0.45 * b.lean);
}
const eyesOf: Record<Phase, Eyes> = {
	none: () => {},
	wait({ at }, out, time) {
		const sway = 0.02 * Math.sin(time * 0.8);
		put(out, at.x + 0.05, at.y + EYES, at.z + sway, at.yaw, -0.22, 0);
	},
	jump(s, out, time) {
		const t = clamp(s.since / TIMES.jump, 0, 1);
		const [bx, bz] = wavePoint(crestAt(LAND, time) - 1.25, LAND);
		const level = surfaceAt(bx, bz, time)?.level ?? ZERO;
		const [x, z] = over(bx, bz, UPSTREAM - 0.35, 0);
		const go = ease(t);
		const y = START.h + ZERO + EYES + (level + HEAD.up - ZERO - START.h - EYES) * go;
		const { at } = s;
		put(
			out,
			at.x + (x - at.x) * go,
			y,
			at.z + (z - at.z) * go,
			0,
			-0.22 - 0.28 * t - 0.4 * Math.sin(Math.PI * t),
			0
		);
		out.y += 0.3 * Math.sin(Math.PI * t);
		out.yaw = at.yaw + swing(at.yaw, UPSTREAM - 0.35) * go;
	},
	ride: riding,
	fall(s, out) {
		const t = clamp(s.since / TIMES.fall, 0, 1);
		const { at } = s;
		const [x, z] = over(at.x, at.z, at.yaw, s.tips * 1.3 * ease(t));
		const y = at.y + HEAD.up + 0.25 * Math.sin(Math.PI * t) - 1.75 * t * t;
		put(out, x, y, z, at.yaw + s.tips * 0.9 * t, 0, 0);
		out.pitch = -0.5 + 1.24 * t * t;
		out.roll = s.tips * 1.5 * ease(t);
	},
	under(s, out, time) {
		const t = clamp(s.since / TIMES.under, 0, 1);
		const { at } = s;
		const deep = 0.4 + 0.45 * Math.sin(Math.PI * Math.min(t * 1.15, 1));
		put(out, at.x, at.y - deep * (1 - ease((t - 0.8) / 0.2)), at.z, 0, 0, 0);
		out.yaw = at.yaw + s.tips * (0.9 + 2.2 * ease(t));
		out.pitch = 0.74 - 0.5 * ease(t) + 0.2 * Math.sin(time * 3.1);
		out.roll = s.tips * 1.5 * (1 - ease(t));
		// Once the head is up one looks back at the wave.
		if (t >= 1) at.yaw = out.yaw;
	},
	swim({ at }, out, time) {
		const bob = 0.05 * Math.sin(time * 4.1) + 0.03 * Math.sin(time * 6.7);
		put(out, at.x, at.y + 0.2 + bob, at.z, at.yaw, 0.06, 0.06 * Math.sin(time * 2.6));
	},
	climb(s, out) {
		const t = ease(s.since / TIMES.climb);
		const { at } = s;
		const edge = westAt(at.z);
		const x = at.x + (edge - 0.5 - at.x) * ease(t * 1.3 - 0.2);
		const y = at.y + 0.2 + (landAt(edge - 0.5, at.z) + EYES - at.y - 0.2) * t;
		put(out, x, y, at.z, -Math.PI / 2 + 0.7, 0.06 - 0.75 * Math.sin(Math.PI * t), 0);
	},
	out({ at }, out) {
		const x = westAt(at.z) - 0.5;
		put(out, x, landAt(x, at.z) + EYES, at.z, -Math.PI / 2 + 0.7, 0, 0);
	}
};
