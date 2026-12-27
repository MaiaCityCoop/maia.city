// Small matrices for bones: twelve numbers each, three rows of an axis share and a place.
export type M = Float32Array | Float64Array | number[];
/** out = a * b, for matrices of three rows. */
export function mul(out: M, o: number, a: M, i: number, b: M, k: number): void {
	const b0 = b[k]!;
	const b1 = b[k + 1]!;
	const b2 = b[k + 2]!;
	const b3 = b[k + 3]!;
	const b4 = b[k + 4]!;
	const b5 = b[k + 5]!;
	const b6 = b[k + 6]!;
	const b7 = b[k + 7]!;
	const b8 = b[k + 8]!;
	const b9 = b[k + 9]!;
	const b10 = b[k + 10]!;
	const b11 = b[k + 11]!;
	for (let r = 0; r < 12; r += 4) {
		const x = a[i + r]!;
		const y = a[i + r + 1]!;
		const z = a[i + r + 2]!;
		out[o + r] = x * b0 + y * b4 + z * b8;
		out[o + r + 1] = x * b1 + y * b5 + z * b9;
		out[o + r + 2] = x * b2 + y * b6 + z * b10;
		out[o + r + 3] = x * b3 + y * b7 + z * b11 + a[i + r + 3]!;
	}
}

/** Yaw to the right, then pitch upwards, then roll to the right, after moving to a place. */
export function setTurn(
	m: M,
	o: number,
	x: number,
	y: number,
	z: number,
	yaw: number,
	pitch: number,
	roll: number,
	size = 1
): void {
	const cy = Math.cos(yaw) * size;
	const sy = Math.sin(yaw) * size;
	const cp = Math.cos(pitch);
	const sp = Math.sin(pitch);
	const cr = Math.cos(roll);
	const sr = Math.sin(roll);
	// Columns: right, up, and back (+z), each turned by roll, pitch and yaw.
	m[o] = cy * cr + sy * sp * sr;
	m[o + 1] = cy * sr - sy * sp * cr;
	m[o + 2] = -sy * cp;
	m[o + 3] = x;
	m[o + 4] = -cp * sr * size;
	m[o + 5] = cp * cr * size;
	m[o + 6] = -sp * size;
	m[o + 7] = y;
	m[o + 8] = sy * cr - cy * sp * sr;
	m[o + 9] = sy * sr + cy * sp * cr;
	m[o + 10] = cy * cp;
	m[o + 11] = z;
}

/** A frame from its place, the way it points and its right side; `up` follows from the two. */
export function setFrame(m: M, o: number, p: M, way: M, side: M, wide: number): void {
	const up0 = side[1]! * way[2]! - side[2]! * way[1]!;
	const up1 = side[2]! * way[0]! - side[0]! * way[2]!;
	const up2 = side[0]! * way[1]! - side[1]! * way[0]!;
	for (let r = 0; r < 3; r++) {
		m[o + r * 4] = side[r]! * wide;
		m[o + r * 4 + 1] = (r === 0 ? up0 : r === 1 ? up1 : up2) * wide;
		m[o + r * 4 + 2] = -way[r]!;
		m[o + r * 4 + 3] = p[r]!;
	}
}

export function unit(v: M): number {
	const l = Math.hypot(v[0]!, v[1]!, v[2]!) || 1;
	v[0]! /= l;
	v[1]! /= l;
	v[2]! /= l;
	return l;
}

const there = new Float64Array(12);
const home = new Float64Array(12);
/** A straight piece of leg that hung down at `rest` and now goes from one joint to the next. */
export function bar(
	out: M,
	x: number,
	y: number,
	z: number,
	x2: number,
	y2: number,
	z2: number,
	rest: readonly [number, number, number],
	s: number
): void {
	const [dx, dy, dz] = [x2 - x, y2 - y, z2 - z];
	setTurn(there, 0, x, y, z, 0, Math.atan2(-dz, -dy), -Math.atan2(dx, Math.hypot(dy, dz)));
	setTurn(home, 0, -rest[0] * s, -rest[1], -rest[2], 0, 0, 0);
	mul(out, 0, there, 0, home, 0);
}
