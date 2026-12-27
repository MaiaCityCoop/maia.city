// How birds make way for boats and people. Where a bird would be anyway is a plain function of
// time; this adds how far it was pushed off that place. It swims or steps aside before anybody
// touches it, stays offended for a while, and drifts back once the way is free. The push depends on
// nothing but who came how near and the time step, so the same ride meets the same birds.
export type Comer = {
	x: number;
	z: number;
	/** Metres around it nobody stays in. 0 is an empty place. */
	reach: number;
	/** Metres a second; the faster, the earlier birds go. */
	speed: number;
};
export const COMERS = 24;
export const newComers = (many = COMERS): Comer[] =>
	Array.from({ length: many }, () => ({ x: 0, z: 0, reach: 0, speed: 0 }));

/** What a bird remembers of having been disturbed. */
export type Shove = {
	x: number;
	z: number;
	vx: number;
	vz: number;
	/** Metres gone on top of its own way, for its feet. */
	gone: number;
	/** 0 at peace to 1 offended; falls slowly. */
	upset: number;
};
export const newShove = (): Shove => ({ x: 0, z: 0, vx: 0, vz: 0, gone: 0, upset: 0 });

const CALM = 7;
const push = { x: 0, z: 0, near: 0 };

/** The push at a place from everybody near it; `near` is 1 at the edge of a comer's own room. */
function pushAt(x: number, z: number, comers: readonly Comer[], own: number): typeof push {
	push.x = push.z = push.near = 0;
	for (let i = 0; i < comers.length; i++) {
		const c = comers[i]!;
		if (c.reach <= 0) continue;
		const dx = x - c.x;
		const dz = z - c.z;
		const reach = c.reach + Math.min(c.speed, 4) * 0.9;
		const far2 = dx * dx + dz * dz;
		if (far2 > reach * reach) continue;
		const far = Math.sqrt(far2);
		// Straight ahead of a boat each bird has its own side to go to.
		const a = far > 0.05 ? Math.atan2(dz, dx) : own * 6.28;
		const k = 1 - far / reach;
		push.x += Math.cos(a) * k;
		push.z += Math.sin(a) * k;
		push.near = Math.max(push.near, k);
	}
	return push;
}

/** `free` says whether a bird may be somewhere, so that nobody is pushed ashore. */
export function shove(
	s: Shove,
	x: number,
	z: number,
	dt: number,
	most: number,
	comers: readonly Comer[],
	own: number
): void {
	if (dt <= 0) {
		// A film that jumps shows birds that have long made way.
		s.x = s.z = s.vx = s.vz = 0;
		for (let i = 0; i < 12; i++) {
			const p = pushAt(x + s.x, z + s.z, comers, own);
			if (p.near <= 0) break;
			s.x += p.x * 0.8;
			s.z += p.z * 0.8;
			s.upset = Math.max(s.upset, p.near);
		}
		return;
	}
	const p = pushAt(x + s.x, z + s.z, comers, own);
	const eager = most * (0.6 + 1.8 * p.near);
	const l = Math.hypot(p.x, p.z);
	// Away from who comes; with the way free, slowly home.
	const home = Math.hypot(s.x, s.z);
	const back =
		home > 0.05 && p.near <= 0 ? (Math.min(home, most * 0.45) / home) * (1 - s.upset) : 0;
	const wx = l > 0 ? (p.x / l) * eager : -s.x * back;
	const wz = l > 0 ? (p.z / l) * eager : -s.z * back;
	const k = 1 - Math.exp(-dt * (l > 0 ? 3.2 : 1.1));
	s.vx += (wx - s.vx) * k;
	s.vz += (wz - s.vz) * k;
	s.x += s.vx * dt;
	s.z += s.vz * dt;
	s.gone += Math.hypot(s.vx, s.vz) * dt;
	s.upset = Math.max(p.near > 0 ? Math.min(p.near * 1.6, 1) : 0, s.upset - dt / CALM);
}
