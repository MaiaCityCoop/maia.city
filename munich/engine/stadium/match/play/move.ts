// Legs: everybody speeds up, brakes and turns as a body can, keeps a shoulder's width from the
// others and gets tired.
import { clamp, long } from './exact';
import { EVERYBODY, type Game, type Player } from './game';

export const STEP = 0.1;
/** Middle of a body to middle of a body: closer than this shoulders would be inside each other. */
const APART = 0.66;
/** Beyond the main stand's front line they are in the tunnel, where nobody sees them. */
export const TUNNEL = 41.2;

/** The chest turns at most forty degrees in a tenth of a second. */
function turn(p: Player, x: number, z: number): void {
	const size = long(x, z);
	if (size < 0.05) return;
	const [tx, tz] = [x / size, z / size];
	const dot = p.fx * tx + p.fz * tz;
	let [ax, az] = [tx - p.fx * dot, tz - p.fz * dot];
	const side = long(ax, az);
	if (dot > 0.82) {
		p.fx += (tx - p.fx) * 0.5;
		p.fz += (tz - p.fz) * 0.5;
	} else {
		if (side < 0.02) [ax, az] = [-p.fz, p.fx];
		else [ax, az] = [ax / side, az / side];
		p.fx = p.fx * 0.82 + ax * 0.57;
		p.fz = p.fz * 0.82 + az * 0.57;
	}
	const own = long(p.fx, p.fz) || 1;
	p.fx /= own;
	p.fz /= own;
}

function push(g: Game, p: Player): void {
	const [dx, dz] = [p.tx - p.x, p.tz - p.z];
	const far = long(dx, dz);
	const top = p.top * (1 - 0.07 * clamp(p.run / 11000, 0, 1));
	const pace = p.down > g.now ? 0 : Math.min(p.pace, top, far * 2.2);
	const [wx, wz] = far > 0.05 ? [(dx / far) * pace, (dz / far) * pace] : [0, 0];
	const [ax, az] = [wx - p.vx, wz - p.vz];
	const more = long(ax, az);
	const speed = long(p.vx, p.vz);
	// Hard to speed up when fast already; braking and turning take the studs.
	const faster = wx * p.vx + wz * p.vz > speed * speed;
	const most = (p.down > g.now ? 7 : faster ? 5.4 * (1 - speed / (top * 1.12)) + 0.5 : 6.2) * STEP;
	const k = more > most ? most / more : 1;
	p.vx += ax * k;
	p.vz += az * k;
}

/** Steps aside for whoever is in the way ahead. */
function yields(g: Game, p: Player): void {
	const speed = long(p.vx, p.vz);
	if (speed < 1) return;
	for (let i = 0; i < EVERYBODY; i++) {
		const o = g.players[i]!;
		if (o === p) continue;
		const [dx, dz] = [o.x - p.x, o.z - p.z];
		if (dx * dx + dz * dz > 5) continue;
		const ahead = (dx * p.vx + dz * p.vz) / speed;
		const across = (dx * -p.vz + dz * p.vx) / speed;
		if (ahead < 0 || Math.abs(across) > 0.75) continue;
		const aside = (across > 0 ? -1 : 1) * 2.6 * STEP * (1 - ahead / 2.3);
		p.vx += (-p.vz / speed) * aside;
		p.vz += (p.vx / speed) * aside;
	}
}

function separate(all: readonly Player[]): void {
	for (let round = 0; round < 3; round++)
		for (let i = 0; i < all.length; i++)
			for (let j = i + 1; j < all.length; j++) {
				const [a, b] = [all[i]!, all[j]!];
				const [dx, dz] = [b.x - a.x, b.z - a.z];
				const near = dx * dx + dz * dz;
				if (near >= APART * APART || a.z > TUNNEL || b.z > TUNNEL) continue;
				const far = Math.sqrt(near);
				const [ux, uz] = far > 0.01 ? [dx / far, dz / far] : [1, 0];
				const off = (APART - far) / 2;
				a.x -= ux * off;
				a.z -= uz * off;
				b.x += ux * off;
				b.z += uz * off;
				// Whoever runs into somebody loses the speed that led there.
				const hit = (a.vx - b.vx) * ux + (a.vz - b.vz) * uz;
				if (hit <= 0) continue;
				a.vx -= ux * hit * 0.5;
				a.vz -= uz * hit * 0.5;
				b.vx += ux * hit * 0.5;
				b.vz += uz * hit * 0.5;
			}
}

export function move(g: Game): void {
	for (const p of g.players) {
		push(g, p);
		yields(g, p);
	}
	const before = g.players.map((p) => [p.x, p.z] as const);
	for (const p of g.players) {
		p.x += p.vx * STEP;
		p.z += p.vz * STEP;
	}
	separate(g.players);
	g.players.forEach((p, i) => {
		// Pushed or not, nobody is faster than his legs.
		const [ox, oz] = before[i]!;
		const [dx, dz] = [p.x - ox, p.z - oz];
		const gone = long(dx, dz);
		const most = 9 * STEP;
		if (gone > most) {
			p.x = ox + (dx / gone) * most;
			p.z = oz + (dz / gone) * most;
		}
		p.run += Math.min(gone, most);
		if (p.down > g.now) return;
		const speed = long(p.vx, p.vz);
		const [lx, lz] = [p.lx - p.x, p.lz - p.z];
		// Backwards and sideways only while it is slow, or the ball is right behind.
		if (speed > 3.7) turn(p, p.vx, p.vz);
		else if (speed > 2.2 && p.vx * lx + p.vz * lz > 0) turn(p, p.vx, p.vz);
		else turn(p, lx, lz);
	});
}
