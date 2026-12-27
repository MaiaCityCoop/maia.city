// Table tennis in the park. Five play Rundlauf, round the middle one of five stone tables: everybody
// strikes once and runs to the other end, whoever misses twice is out, the last two play to three
// points. A sixth bat lies on the bench. Who would rather have a match finds somebody at the last
// table. Metres of the place: the tables lie along x, one behind the other along z.
import { city } from '../../../modules/door/script';
import type { Ball, Met, Spot, Three, Two } from './types';

export const { sin, cos, hypot, abs, sign, min, max, PI, exp, round } = Math;
export const [LONG, HALF, TOP, NET, R, DT] = [1.37, 0.7625, 0.76, 0.1525, 0.02, 1 / 60];
/** The tables, the one everybody runs round and the one for two. */
export const [TABLES, RUN, TWO] = [[-6, -3, 0, 3, 6], 0, 6];
/** Gravity, the drag of the air for each metre, and the lift of a spin. */
export const [G, DRAG, LIFT] = [9.81, 0.112, 0.0056];
/** Where one waits at an end, so that everybody sees the table: the first is next. The other end is the same, turned by half. */
export const WAIT = [2.4, 1.2, 2.75, 2.1, 3.4, 1.6, 3.5, 2.5, 2.7, 3];
export const clamp = (v: number, a: number, b: number) => min(max(v, a), b);
export const around = (a: number, b: number) => Math.atan2(sin(b - a), cos(b - a));
/** Chance as a bell: mostly near 0, seldom beyond 2. */
export const luck = () => (city.chance() + city.chance() + city.chance() - 1.5) * 2;

/** The ground is a plane that rises a little to the east; the tables stand level on it. */
export const land = { y: 0, x: 0, z: 0 };
export const floorAt = (x: number, z: number) => land.y + land.x * x + land.z * z;
export const topAt = (tz: number) => floorAt(0, tz) + TOP;

/** One step through the air: drag, the lift of its spin, a little wind. */
function glide(b: Ball, wind: number) {
	const [ux, uz] = [b.vx - wind, b.vz];
	const slow = DRAG * hypot(ux, b.vy, uz);
	const ax = LIFT * (b.wy * b.vz - b.wz * b.vy) - slow * ux;
	const ay = LIFT * (b.wz * b.vx - b.wx * b.vz) - slow * b.vy - G;
	const az = LIFT * (b.wx * b.vy - b.wy * b.vx) - slow * uz;
	b.x += (b.vx + (ax * DT) / 2) * DT;
	b.y += (b.vy + (ay * DT) / 2) * DT;
	b.z += (b.vz + (az * DT) / 2) * DT;
	b.vx += ax * DT;
	b.vy += ay * DT;
	b.vz += az * DT;
}

/** Off a level surface: its underside slides and grips, and spin turns into speed and back. */
function bounce(b: Ball, keeps: number, grip: number) {
	const [sx, sz, up] = [b.vx + b.wz * R, b.vz - b.wx * R, abs(b.vy)];
	const slide = hypot(sx, sz);
	const k = slide > 1e-6 ? min((grip * (1 + keeps) * up) / slide, 0.4) : 0;
	b.vx -= k * sx;
	b.vz -= k * sz;
	b.wx += (1.5 * k * sz) / R;
	b.wz -= (1.5 * k * sx) / R;
	b.vy = keeps * up;
}

/** What one table does to a ball that has come from (px, py, pz) in this step. */
function meets(b: Ball, tz: number, px: number, py: number, pz: number, met: Met[]) {
	const top = topAt(tz);
	if (px * b.x < 0) {
		const f = px / (px - b.x);
		const y = py + (b.y - py) * f - top;
		if (abs(pz + (b.z - pz) * f - tz) < HALF + R && y > -0.04 && y < NET + R) {
			const cord = y > NET - 0.004;
			met.push({ on: cord ? 'cord' : 'net', tz, hard: abs(b.vx) });
			if (!cord) b.x = px;
			b.vx *= cord ? 0.72 : -0.12;
			b.vy = cord ? max(b.vy, 0) * 0.5 + 0.55 : b.vy * 0.3;
			b.vz *= 0.5;
			b.wx = b.wz = 0;
		}
	}
	if (py >= top + R && b.y < top + R) {
		const f = (py - top - R) / (py - b.y);
		const [x, z] = [px + (b.x - px) * f, pz + (b.z - pz) * f];
		const [ox, oz] = [abs(x) - LONG, abs(z - tz) - HALF];
		if (ox > 0.012 || oz > 0.012) return;
		met.push({ on: 'table', tz, side: sign(x) || 1, hard: -b.vy });
		bounce(b, 0.87, 0.24);
		if (max(ox, oz) > -0.004) {
			b.vx += ox > oz ? sign(x) * 0.9 : 0;
			b.vz += ox > oz ? 0 : sign(z - tz) * 0.9;
			b.vy *= 0.6;
		}
		b.x = x + b.vx * DT * (1 - f);
		b.y = top + R + b.vy * DT * (1 - f);
		b.z = z + b.vz * DT * (1 - f);
	} else if (b.y < top + R && b.y > top - 0.12 && abs(b.x) < LONG && abs(b.z - tz) < HALF) {
		if (abs(px) >= LONG) [b.x, b.vx] = [px, b.vx * -0.5];
		else if (abs(pz - tz) >= HALF) [b.z, b.vz] = [pz, b.vz * -0.5];
		else if (py < top) [b.y, b.vy] = [py, -abs(b.vy) * 0.5];
	}
}

/** One step of a ball: through the air, off tables, nets, ground and bushes; says what it met. */
export function fly(b: Ball, wind = 0): Met[] {
	const [px, py, pz] = [b.x, b.y, b.z];
	const met: Met[] = [];
	glide(b, wind);
	for (const tz of TABLES) if (abs(pz - tz) < 1.5) meets(b, tz, px, py, pz, met);
	const low = floorAt(b.x, b.z) + R;
	if (b.y < low) {
		const hard = -b.vy;
		b.y = low;
		if (hard > 0.6) {
			bounce(b, 0.5, 0.4);
			met.push({ on: 'ground', hard });
		} else {
			b.vy = b.wx = b.wz = 0;
			b.vx *= 0.965;
			b.vz *= 0.965;
		}
	}
	const { wide, deep } = city.size;
	const out = abs(b.x) > wide / 2 - 0.6 || abs(b.z) > deep / 2 - 0.6 || b.y > 8;
	const free = abs(b.x) < 1.9 && abs(b.z) < 7.4;
	if (out || (!free && city.solid(b.x, b.z) > b.y - low)) {
		if (hypot(b.vx, b.vz) > 0.7) met.push({ on: 'bush', hard: 1 });
		[b.x, b.z, b.vx, b.vz] = [px, pz, b.vx * -0.15, b.vz * -0.15];
	}
	return met;
}

/** The speed that takes a ball to a spot in so many seconds; slower, until it clears the net. */
export function send(b: Ball, to: Spot & { y: number }, long: number, [wx, wz]: Two) {
	let v = [0, 0, 0];
	for (let tries = 0; tries < 3; tries++, long += 0.07) {
		const steps = max(round(long / DT), 9);
		const t = steps * DT;
		v = [(to.x - b.x) / t, (to.y - b.y) / t + (G * t) / 2, (to.z - b.z) / t];
		let over = 9;
		for (let n = 0; n < 3; n++) {
			const c = { x: b.x, y: b.y, z: b.z, vx: v[0], vy: v[1], vz: v[2], wx, wy: 0, wz };
			for (let i = 0; i < steps; i++) {
				const [x, y] = [c.x, c.y];
				glide(c, 0);
				if (x * c.x < 0) over = (y + c.y) / 2;
			}
			v = [v[0] + (to.x - c.x) / t, v[1] + (to.y - c.y) / t, v[2] + (to.z - c.z) / t];
		}
		if (over > to.y + NET + 0.05) break;
	}
	return { vx: v[0], vy: v[1], vz: v[2], wx, wy: 0, wz };
}

/** Serves that touch the own half first and clear the net, found once: [speed, down, how deep]. */
export const serves: Three[] = [];
export const HIGH = 0.3;
export function findServes() {
	for (let fast = 3; fast < 5.6; fast += 0.2)
		for (let down = 0; down < 2.4; down += 0.3) {
			const b = {
				x: 1.6,
				y: topAt(0) + HIGH,
				z: 0,
				vx: -fast,
				vy: -down,
				vz: 0,
				wx: 0,
				wy: 0,
				wz: 0
			};
			let [touched, deep] = [0, 0];
			for (let i = 0; i < 80 && !deep; i++) {
				const y = b.y - topAt(0);
				const x = b.x;
				for (const { on, side = 0 } of fly(b)) {
					if (on === 'table' && side > 0 && !touched) touched = 1;
					else deep = on === 'table' && side < 0 && touched === 2 ? -b.x : 9;
				}
				if (x > 0 && b.x <= 0 && !deep) touched = touched && y > NET + 0.04 ? 2 : 0;
			}
			if (deep > 0.4 && deep < 1.25) serves.push([fast, down, deep]);
		}
}
