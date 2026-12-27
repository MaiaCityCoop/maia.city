// What the surroundings ask of the lanes: walls, trams and tunnels, stops, and room for a bus to turn.
import type { Plan } from './plan';
import type { Pt } from '../../../city/geo';
import { SIZE } from '../sim/kinds';
import { walk } from './contacts';
import { CAR, type Net } from './lanes';
import { nearest } from './line';
import { along, Near } from './near';
import type { Paths, Spot } from './paths';
import type { Route } from './tracks';

/** Stops mapped on a track or a lane, one for each group of points close together. */
export function stopsAlong(line: Pt[], stops: Pt[], reach: number, apart: number): number[] {
	const xs = line.map((p) => p[0]);
	const zs = line.map((p) => p[1]);
	const box = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] as const;
	const at = stops
		.filter(
			([x, z]) =>
				x > box[0] - reach && x < box[1] + reach && z > box[2] - reach && z < box[3] + reach
		)
		.map((p) => nearest(line, p))
		.filter((n) => n.d < reach)
		.map((n) => n.at)
		.sort((a, b) => a - b);
	return at.filter((s, i) => !i || s - at[i - 1]! > apart);
}

/** A lane may touch no wall, and no tram may come towards it. */
export function unfit(routes: Route[], blocked: (x: number, z: number, r: number) => boolean) {
	const rails = new Near();
	routes.forEach((r, i) => {
		for (const s of along(r.line, i)) rails.add(s);
	});
	return (line: Pt[]): boolean => {
		let against = 0;
		for (const p of along(line, 0)) {
			if (blocked(p.x, p.z, 0.95)) return true;
			for (const q of rails.around(p.x, p.z, 2.3))
				if (q.dx * p.dx + q.dz * p.dz < -0.8) {
					against++;
					break;
				}
		}
		return against > 5;
	};
}

/** A road into a tunnel goes down as a ramp and comes up again at the other end. */
export function sink(net: Net, paths: Paths): void {
	for (const l of net.links) {
		if (!l.hidden) continue;
		const p = net.lanes.length + l.id;
		const n = paths.samples[p]!;
		for (let k = 0; k < n; k++) {
			const from = (Math.min(k, n - 1 - k) / (n - 1)) * paths.length[p]!;
			paths.y[paths.first[p]! + k]! -= Math.min(from * 0.14, 6);
		}
	}
}

/** Links a bus can take without sweeping over the lane beside it, and without ending up where it
 * could not go on: 1 for those, else 0. */
export function busRoom({
	net,
	paths,
	conflicts,
	stop
}: Pick<Plan, 'net' | 'paths' | 'conflicts' | 'stop'>): Uint8Array {
	const { length, width, nose, base } = SIZE.bus;
	const near = new Near();
	const base0 = net.lanes.length;
	// Nobody waits beyond a stop line.
	for (const l of net.lanes)
		if (l.use & CAR) for (const s of walk(paths, l.id, 1)) if (s.s < stop[l.id]! + 0.5) near.add(s);
	// Links it shares ground with are kept free anyway; the ones beside it are not.
	for (const l of net.links)
		if (l.use & CAR && l.junction >= 0) for (const s of along(l.line, base0 + l.id)) near.add(s);
	const [front, rear]: Spot[] = [0, 1].map(() => ({ x: 0, y: 0, z: 0, dx: 0, dz: 0 }));
	/** Drives a bus along a way and looks for cars beside it. */
	const free = (at: (s: number, out: Spot) => void, from: number, to: number, own: Set<number>) => {
		for (let s = from; s < to; s += 1.5) {
			at(s - nose, front!);
			at(s - nose - base, rear!);
			const [dx, dz] = [(front!.x - rear!.x) / base, (front!.z - rear!.z) / base];
			const mid = nose + base / 2 - length / 2;
			const [x, z] = [(front!.x + rear!.x) / 2 + dx * mid, (front!.z + rear!.z) / 2 + dz * mid];
			for (let k = -1; k <= 1; k++)
				for (const q of near.around(x + dx * k * 4.2, z + dz * k * 4.2, 5)) {
					if (own.has(q.path)) continue;
					const along = (q.x - x) * dx + (q.z - z) * dz;
					const across = (q.x - x) * dz - (q.z - z) * dx;
					if (Math.abs(along) < length / 2 && Math.abs(across) < width / 2 + 1.05) return false;
				}
		}
		return true;
	};
	const touching = (lane: number) =>
		new Set([
			lane,
			...net.links.filter((k) => k.a === lane || k.b === lane).map((k) => base0 + k.id)
		]);
	const wide = net.lanes.map(
		(l) =>
			!(l.use & CAR) ||
			free((s, out) => paths.at(l.id, s, out), length, paths.length[l.id]!, touching(l.id))
	);
	const fits = Uint8Array.from(net.links, (l) => {
		if (!(l.use & CAR) || net.lanes[l.b]!.rank < 3) return 0;
		if (l.junction < 0) return 1;
		const [la, ll] = [paths.length[l.a]!, paths.length[base0 + l.id]!];
		const at = (s: number, out: Spot) => {
			if (s < 0) paths.at(l.a, la + s, out);
			else if (s < ll) paths.at(base0 + l.id, s, out);
			else paths.at(l.b, s - ll, out);
		};
		const own = new Set([l.a, l.b, base0 + l.id]);
		for (const k of net.links) if (k.a === l.a || k.b === l.b) own.add(base0 + k.id);
		for (let k = conflicts.from[l.id]!; k < conflicts.from[l.id + 1]!; k++)
			own.add(base0 + conflicts.items[k]!);
		return wide[l.b] && free(at, 1, ll + length, own) ? 1 : 0;
	});
	for (let changed = true; changed; ) {
		changed = false;
		const open = new Set(net.links.filter((l) => fits[l.id]).map((l) => l.a));
		for (const l of net.links)
			if (fits[l.id] && !open.has(l.b)) {
				fits[l.id] = 0;
				changed = true;
			}
	}
	return fits;
}
