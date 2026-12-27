// Who plays: how they run round the table without walking into each other, and what they do.
import { DT, HALF, LONG, PI, TABLES, abs, around, clamp, floorAt, hypot, min, round } from './ball';
import type { ClipName } from '../../../modules/door/contract';
import { city, type Colour } from '../../../modules/door/script';
import type { Mate, Spot } from './types';

export const mates: Mate[] = [];
/** Somebody with a bat. The visitor has no body of ours: their feet and hands are their own. */
export function mate(
	name: string,
	i: number,
	x: number,
	z: number,
	skill: number,
	shirt?: Colour,
	trousers?: Colour
) {
	const own: Mate = {
		...{ name, skill, x, z, yaw: PI / 2, v: 0, way: [], goal: { x, z }, face: PI / 2 },
		...{ pace: 1.5, rest: 'stand', clip: '', busy: 0, lives: 2, side: 0 },
		bat: city.thing('bat', { x, y: 1, z })
	};
	if (i >= 0)
		own.p = city.person({ looks: i, shirt, trousers, x, y: floorAt(x, z), z, yaw: own.yaw });
	if (own.p) own.bat.hold(own.p, { y: 0.02, z: -0.01 });
	mates.push(own);
	return own;
}
export function acts(m: Mate, clip: ClipName, seconds: number) {
	if (!m.p) return;
	m.p.act(clip);
	[m.busy, m.clip] = [city.time + seconds, ''];
}
/** Brings somebody on their way, out of the way of others, and says how their legs go. */
export function walks(m: Mate) {
	const to = m.way[0] ?? m.goal;
	const [dx, dz] = [to.x - m.x, to.z - m.z];
	const far = hypot(dx, dz);
	if (m.way.length && far < 0.35) m.way.shift();
	const want = m.way.length ? m.pace : min(far * 6, m.pace);
	m.v += clamp(want - m.v, -14 * DT, 11 * DT);
	const go = min(m.v * DT, far);
	if (far > 0.01) {
		m.x += (dx / far) * go;
		m.z += (dz / far) * go;
	}
	for (const o of mates) {
		const [ox, oz] = [m.x - o.x, m.z - o.z];
		const near = hypot(ox, oz);
		if (o === m || near > 0.52 || near < 0.001) continue;
		m.x += (ox / near) * (0.52 - near) * 0.2;
		m.z += (oz / near) * (0.52 - near) * 0.2;
	}
	const runs = m.v > 2.1 && far > 0.3;
	// Whoever is next keeps their eyes on the table, even on the run.
	const ahead = (runs || (far > 0.8 && m.v > 0.5)) && city.time > m.busy && !m.keen;
	const face = ahead ? Math.atan2(dx, -dz) : m.face;
	m.yaw += clamp(around(m.yaw, face), -9 * DT, 9 * DT);
	if (!m.p) return;
	m.p.stand({ x: m.x, y: floorAt(m.x, m.z), z: m.z, yaw: m.yaw });
	const clip = far > 0.04 && m.v > 0.25 ? (runs ? 'run' : 'walk') : m.rest;
	if (clip === m.clip || city.time < m.busy) return;
	m.p.act(clip);
	m.clip = clip;
}
export const at = (m: Mate, { x, z }: Spot, near = 0.4) => hypot(m.x - x, m.z - z) < near;

/** A way that goes round the ends of the tables and through the lanes between them. */
export function way(m: Mate, to: Spot) {
	const end = (x: number) => (x < 0 ? -1 : 1) * 1.95;
	const lane = clamp(round((to.z - 1.5) / 3), -3, 2) * 3 + 1.5;
	const over = m.x * to.x < 0;
	const mid = over
		? [
				{ x: end(m.x), z: lane },
				{ x: end(to.x), z: lane }
			]
		: [];
	m.way = [{ x: end(m.x), z: m.z }, ...mid, { x: end(to.x), z: to.z }].filter(
		(_, i, all) => i || abs(m.x) < 1.95 || all.length > 2
	);
	m.goal = to;
}
/** Where somebody can stand to pick up what lies at a spot: beside a table, not in it. */
export function beside({ x, z }: Spot) {
	const { wide, deep } = city.size;
	const to = {
		x: clamp(x, 0.8 - wide / 2, wide / 2 - 0.8),
		z: clamp(z, 0.8 - deep / 2, deep / 2 - 0.8)
	};
	for (const tz of TABLES)
		if (abs(to.z - tz) < HALF + 0.35 && abs(to.x) < LONG + 0.4)
			to.x = (to.x < 0 ? -1 : 1) * (LONG + 0.45);
	return to;
}
