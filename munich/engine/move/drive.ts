// Driving: a car, a bus, a motorcycle, a bicycle. One simple and honest model: tyres hold only so
// much, and that has to be shared between braking and turning. Four wheels are tipped out of the
// curve; two wheels must first fall into it, and then it turns them.
import type { Air } from '../part';
import { byThumb, handFour, handTwo, led } from './lead';
import { gripOf, type Make, type MakeName, MAKES } from './makes';
import { outward, type Pose } from './ride';
import type { Space } from './space';
import { type Cam, clamp, share, type Wish } from './wish';

const G = 9.81;
/** Seconds of one small step. */
const TICK = 0.005;

export type Wheels = {
	make: MakeName;
	/** The middle of the body on the road. */
	x: number;
	y: number;
	z: number;
	yaw: number;
	/** Speed ahead, slip to the right, and turning to the right: m/s and radians a second. */
	v: number;
	slip: number;
	spin: number;
	/** -1 to 1: brake or gas as the foot has it; radians of the wheels to the right. */
	foot: number;
	steer: number;
	/** What the hands ask for, a little behind the keys. */
	hands: number;
	/** The lean to the right, the nose down, and how fast both change. */
	lean: number;
	fall: number;
	dip: number;
	dipping: number;
	/** Springs under the body: its height, and the slope of the road. */
	bounce: number;
	slope: number;
	/** Metres driven. */
	run: number;
	/** Seconds of standing with the brake pressed, after which it goes back. */
	rest: number;
	/** Push on the driver, m/s² ahead and to the right, softened. */
	pushAhead: number;
	pushSide: number;
	/** Where the driver looks, against the way ahead, and seconds since the head was turned. */
	look: number;
	pitch: number;
	still: number;
	/** How hard it hit something in the last step, m/s. */
	hit: number;
};

/** Where the eyes rest: a little down the road, with the wheel or the bars at their edge. */
const restOf = (make: MakeName) => {
	// The bars of a bicycle are close under the chin; without them in the picture one floats.
	if (make === 'bike' || make === 'cargo') return -0.38;
	return make === 'motorcycle' ? -0.2 : make === 'bus' ? -0.13 : -0.075;
};

export function parked(
	make: MakeName,
	x: number,
	z: number,
	yaw: number,
	space: Space,
	from = 1e3
): Wheels {
	const y = space.road(x, from > 999 ? space.height(x, z) : from, z);
	return {
		make,
		x,
		y,
		z,
		yaw,
		v: 0,
		slip: 0,
		spin: 0,
		foot: 0,
		steer: 0,
		hands: 0,
		lean: 0,
		fall: 0,
		dip: 0,
		dipping: 0,
		bounce: 0,
		slope: 0,
		run: 0,
		rest: 0,
		pushAhead: 0,
		pushSide: 0,
		look: 0,
		pitch: restOf(make),
		still: 9,
		hit: 0
	};
}

/** What the tyres do along and across in this moment, m/s². */
const force = { ahead: 0, side: 0 };

/** Gas, brake, air, slope: the push along, never more than the tyres hold. */
function along(w: Wheels, m: Make, wish: Wish, hold: number, h: number): void {
	const back = w.rest > 0.4;
	// The brake key is a firm foot; the handbrake key is the whole weight on the pedal.
	const ask = wish.hold ? -1 : wish.ahead < 0 && !back ? wish.ahead * 0.6 : wish.ahead;
	w.foot += (ask - w.foot) * share(h, wish.ahead > 0 ? 0.18 : m.bite);
	const v = Math.abs(w.v);
	let a = 0;
	if (back && w.foot < 0 && !wish.hold) a = -Math.min(m.pull * 0.5, (m.back + w.v) * 2);
	else if (w.foot < 0) a = -Math.sign(w.v) * -w.foot * hold;
	else {
		const watts = m.power + (m.full - m.power) * wish.fast;
		a = w.foot * Math.min(watts / (m.mass * Math.max(v, 2)), m.pull * (0.6 + 0.4 * wish.fast));
		// Without a heavy foot it settles at the pace of the city.
		a = Math.min(a, (m.pace - w.v) * 0.8 + wish.fast * 99);
	}
	a = clamp(a, -hold, hold * 0.8);
	const drag = (0.6 * m.face * w.v * v) / m.mass + m.rolling * G * Math.sign(w.v);
	const easy = wish.ahead === 0 && !wish.hold ? 0.35 * Math.sign(w.v) : 0;
	const next = w.v + (a - drag - easy) * h;
	force.ahead = a - drag - easy;
	// Friction stops a thing, it never sends it back.
	if (!back && w.v !== 0 && next * w.v < 0) {
		w.v = 0;
		force.ahead = 0;
	} else if (v < 0.02 && w.foot <= 0.01 && !back) w.v = 0;
	else w.v = next - G * w.slope * h * (v > 0.05 || w.foot > 0.02 ? 1 : 0);
}

/** What a key or a stick asks for to the side. */
export const sideOf = (wish: Wish): number =>
	wish.leads ? byThumb(wish.side) : clamp(wish.side, -1, 1);

/** Four wheels: the front ones point into the curve, and the body leans out of it. */
function turnFour(w: Wheels, m: Make, wish: Wish, left: number, hold: number, h: number): void {
	const v = Math.abs(w.v);
	// Nobody pulls the wheel to its stop at speed: as far as a dry road would bear, no farther.
	const most = Math.min(
		m.lock,
		Math.atan((m.base * 7.2 * (m.mass > 9e3 ? 0.4 : 1)) / Math.max(v * v, 1))
	);
	const side = led(wish) ? handFour(w.look, w.spin, w.v, m, most) : sideOf(wish);
	w.steer += (side * most - w.steer) * share(h, m.hand * (1 + v / 40));
	const wanted = (w.v * Math.tan(w.steer)) / m.base / (1 + 0.002 * v * v);
	// Asked for more than the tyres hold, the car goes wide.
	const can = left / Math.max(v, 0.5);
	const heavy = m.mass > 9e3 ? 0.22 : 0.1;
	w.spin += (clamp(wanted, -can, can) - w.spin) * share(h, v < 1 ? 0.03 : heavy);
	force.side = clamp(w.v * w.spin - w.slip / 0.12, -left, left);
	w.slip += (force.side - w.v * w.spin) * h;
	const k = m.spring * Math.PI * 2;
	w.fall += (k * k * (-force.side * m.tip - w.lean) - 0.8 * k * w.fall) * h;
	w.lean += w.fall * h;
	if (hold < 0.1) w.slip = 0;
}

/** Two wheels: the rider falls into the curve, and only then does it turn. */
function turnTwo(w: Wheels, m: Make, wish: Wish, left: number, hold: number, h: number): void {
	const v = Math.abs(w.v);
	const heavy = m.mass > 200;
	// Riders know their tyres and keep a quarter in hand.
	const most = Math.min(Math.atan((0.75 * hold) / G), heavy ? 0.78 : 0.4);
	const fast = clamp((v - 1.2) / 2.2, 0, 1);
	const w0 = heavy ? 4 : 5.2;
	const tight = Math.tan(m.lock) / m.base;
	// So slow that nobody could lean: the bars do it alone.
	const side = led(wish) ? handTwo(w.look, w.spin, w.v, m, most, fast) : sideOf(wish);
	w.hands += (side - w.hands) * share(h, m.hand);
	const slow = w.hands * tight * w.v * 0.8;
	const aim = w.hands * most * fast + Math.atan((slow * w.v) / G) * (1 - fast);
	const pull = w0 * w0 * (aim - w.lean) - 2 * w0 * w.fall;
	w.fall += pull * h;
	w.lean += w.fall * h;
	// To fall to the right the bars go left for a moment: that is this second term.
	const lift = (0.55 * pull) / Math.cos(w.lean);
	const leaning = (G * Math.tan(w.lean) - lift) / Math.max(v, 1.5);
	const can = left / Math.max(v, 0.5);
	const wanted = clamp(leaning * Math.sign(w.v || 1) * fast + slow * (1 - fast), -can, can);
	w.spin += (wanted - w.spin) * share(h, 0.04);
	w.steer =
		v > 0.4 ? clamp(Math.atan((m.base * w.spin) / w.v), -m.lock, m.lock) : w.steer * (1 - h);
	force.side = clamp(w.v * w.spin - w.slip / 0.1, -left, left);
	w.slip += (force.side - w.v * w.spin) * h;
}

const at = { x: 0, y: 0, z: 0 };

/** Whether the whole body fits where it is now. */
export function fits(w: Pick<Wheels, 'make' | 'x' | 'y' | 'z' | 'yaw'>, space: Space): boolean {
	const m = MAKES[w.make];
	const r = m.width / 2;
	const n = Math.max(2, Math.ceil(m.length / m.width));
	const [sin, cos] = [Math.sin(w.yaw), Math.cos(w.yaw)];
	for (let i = 0; i < n; i++) {
		const o = (i / (n - 1) - 0.5) * (m.length - m.width);
		if (!space.free(w.x + sin * o, w.y, w.z - cos * o, r - 0.02, m.height)) return false;
	}
	return true;
}

/** Pushes the body out of walls, round by round along its length, and takes the speed that hit. */
function bump(w: Wheels, m: Make, space: Space): void {
	const r = m.width / 2;
	const n = Math.max(2, Math.ceil(m.length / m.width));
	for (let i = 0; i < n; i++) {
		const o = (i / (n - 1) - 0.5) * (m.length - m.width);
		const [sin, cos] = [Math.sin(w.yaw), Math.cos(w.yaw)];
		at.x = w.x + sin * o;
		at.y = w.y;
		at.z = w.z - cos * o;
		const [fromX, fromZ] = [at.x, at.z];
		if (!space.push(at, r, m.height)) {
			w.hit = Math.max(w.hit, Math.abs(w.v));
			w.v = w.slip = w.spin = 0;
			return;
		}
		if (space.touched.depth === 0) continue;
		const [dx, dz] = [at.x - fromX, at.z - fromZ];
		w.x += dx;
		w.z += dz;
		// What is pushed at its nose turns away from the wall.
		w.yaw += ((dx * cos + dz * sin) * o) / (m.length * m.length * 0.2);
		const { nx, nz } = space.touched;
		const vx = sin * w.v + cos * w.slip;
		const vz = -cos * w.v + sin * w.slip;
		const into = vx * nx + vz * nz;
		if (into >= 0) continue;
		w.hit = Math.max(w.hit, -into);
		const [bx, bz] = [(vx - 1.12 * into * nx) * 0.97, (vz - 1.12 * into * nz) * 0.97];
		w.v = bx * sin - bz * cos;
		w.slip = bx * cos + bz * sin;
	}
}

/** The road under both axles gives the height and the slope; springs smooth what is rough. */
function sit(w: Wheels, m: Make, space: Space, h: number): void {
	const [sin, cos] = [Math.sin(w.yaw) * m.base * 0.5, Math.cos(w.yaw) * m.base * 0.5];
	const front = space.road(w.x + sin, w.y, w.z - cos);
	const rear = space.road(w.x - sin, w.y, w.z + cos);
	const y = (front + rear) / 2;
	// The body stays where it was for a moment while the road rises under it.
	w.bounce = clamp(w.bounce + w.y - y, -0.12, 0.12);
	w.y = y;
	w.bounce *= 1 - share(h, 0.11);
	w.slope += ((front - rear) / m.base - w.slope) * share(h, 0.09);
}

export function drive(
	w: Wheels,
	wish: Wish,
	dt: number,
	space: Space,
	air: Pick<Air, 'wet' | 'snow'>
): Wheels {
	const m = MAKES[w.make];
	const hold = gripOf(m, air) * G;
	const n = Math.max(1, Math.ceil(dt / TICK - 1e-6));
	const h = dt / n;
	w.hit = 0;
	for (let i = 0; i < n; i++) {
		w.rest = Math.abs(w.v) < 0.15 || w.rest > 0.4 ? (wish.ahead < 0 ? w.rest + h : 0) : 0;
		along(w, m, wish, hold, h);
		// The tyres share their grip; the ABS always leaves a third of it for steering.
		const left = Math.sqrt(Math.max(hold * hold - force.ahead * force.ahead, 0.12 * hold * hold));
		if (m.wheels === 4) turnFour(w, m, wish, left, hold, h);
		else turnTwo(w, m, wish, left, hold, h);
		const [x, z, yaw] = [w.x, w.z, w.yaw];
		w.yaw += w.spin * h;
		const [sin, cos] = [Math.sin(w.yaw), Math.cos(w.yaw)];
		w.x += (sin * w.v + cos * w.slip) * h;
		w.z += (sin * w.slip - cos * w.v) * h;
		w.run += w.v * h;
		if (w.v !== 0 || w.slip !== 0) {
			bump(w, m, space);
			if (!fits(w, space)) {
				[w.x, w.z, w.yaw] = [x, z, yaw];
				w.v = w.slip = w.spin = 0;
			}
		}
		// Whoever leads with the eye keeps it on the same house while the bonnet comes round.
		if (led(wish)) w.look -= w.yaw - yaw;
		sit(w, m, space, h);
		const k = m.spring * Math.PI * 2;
		w.dipping += (k * k * (-force.ahead * m.dive - w.dip) - 0.8 * k * w.dipping) * h;
		w.dip += w.dipping * h;
		w.pushAhead += (force.ahead - w.pushAhead) * share(h, 0.14);
		w.pushSide += (force.side - w.pushSide) * share(h, 0.14);
	}
	glance(w, m, wish, dt);
	return w;
}

/** The driver's head: free to look around, and back on the road once it is left alone. */
function glance(w: Wheels, m: Make, wish: Wish, dt: number): void {
	const moved = wish.turn !== 0 || wish.tilt !== 0;
	w.still = moved ? 0 : w.still + dt;
	w.look = clamp(w.look + wish.turn, -2.6, 2.6);
	w.pitch = clamp(w.pitch + wish.tilt, -1, 0.9);
	if (w.still < 1.2 || Math.abs(w.v) < 1) return;
	// Eyes go to where the road goes, a little ahead of the bonnet.
	const into = clamp(w.spin * (m.wheels === 2 ? 0.5 : 0.35), -0.3, 0.3);
	if (!led(wish)) w.look += (into - w.look) * share(dt, 0.6);
	w.pitch += (restOf(w.make) - w.pitch) * share(dt, 0.8);
}

/** The pose for whoever draws it. */
export function poseOf(w: Wheels, out: Pose): Pose {
	const flat = Math.sqrt(1 + w.slope * w.slope);
	out.x = w.x;
	out.y = w.y + w.bounce;
	out.z = w.z;
	out.fx = Math.sin(w.yaw) / flat;
	out.fy = w.slope / flat;
	out.fz = -Math.cos(w.yaw) / flat;
	out.steer = -w.steer;
	out.lean = -w.lean;
	return out;
}

const pose: Pose = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 1, steer: 0, lean: 0 };

/** The driver's eye. It moves with the body, but a head keeps itself upright better than a car. */
export function driverCam(w: Wheels, out: Cam, calm = 1): Cam {
	const m = MAKES[w.make];
	const [left, up, ahead] = m.eye;
	poseOf(w, pose);
	// Braking throws the head forward, a curve throws it out: some centimetres, no more.
	const throwAhead = clamp(-w.pushAhead * 0.005, -0.05, 0.06) * calm;
	const throwSide = m.wheels === 4 ? clamp(w.pushSide * 0.005, -0.045, 0.045) * calm : 0;
	outward(pose, left + throwSide, up, ahead + throwAhead, out);
	out.yaw = w.yaw + w.look;
	const [c, s] = [Math.cos(w.look), Math.sin(w.look)];
	const nose = Math.atan(w.slope) * 0.8 - w.dip * 0.5 * calm;
	const roll = w.lean * (m.wheels === 2 ? 0.55 : 0.4) * calm;
	out.pitch = w.pitch + nose * c - roll * s;
	out.roll = roll * c + nose * s;
	// Bars and hands lie low in the picture, so a rider gets the wider view of a helmet's camera.
	out.fov = m.wheels === 2 ? (m.mass > 200 ? 70 : 76) : 62;
	return out;
}
