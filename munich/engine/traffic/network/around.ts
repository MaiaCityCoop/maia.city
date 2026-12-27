// What the surroundings ask of the lanes: walls, trams and tunnels, and stops.
import type { Pt } from '../../../city/geo';
import type { Net } from './lanes';
import { nearest } from './line';
import { along, Near } from './near';
import type { Paths } from './paths';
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
