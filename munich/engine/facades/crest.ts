// Where the walls of a house end under its roof. The roofs are laid over a simpler outline than the
// walls: at a jog, or along a wall that bends a little, the slope begins further in than the wall
// stands and is already below the eaves there. A wall that went on to the eaves all the same would
// stand up behind the tiles as a strip without a back.
import type { Baked, House } from './houses';

/** A slope on the plan: its corners, and its height over the eaves at any spot. */
type Slope = { plan: [number, number][]; high: (x: number, z: number) => number };

/** Metres a wall can end below its eaves; a roof that lies lower than that is none of its own. */
const MOST = 1;

function slopesOf(h: House, c: Baked): Slope[] {
	const out: Slope[] = [];
	for (let t = h.at.from; t < h.at.to; t += 3) {
		const [a, b, d] = [0, 1, 2].map((k) => {
			const v = h.at.point + c.roofIndex[t + k]!;
			return [c.roofXZ[v * 2]! / 100, c.roofY[v]! / 100, c.roofXZ[v * 2 + 1]! / 100] as const;
		}) as [Spot, Spot, Spot];
		const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
		const [wx, wy, wz] = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
		const [nx, ny, nz] = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
		if (ny < 0.1 * Math.hypot(nx, ny, nz) || ny < 1e-6) continue;
		out.push({
			plan: [a, b, d].map(([x, , z]) => [x, z]),
			high: (x, z) => a[1] - ((x - a[0]) * nx + (z - a[2]) * nz) / ny
		});
	}
	return out;
}
type Spot = readonly [number, number, number];

/** The spot of a triangle on the plan that lies nearest to x, z: the spot itself when it is inside. */
function nearest(plan: Slope['plan'], x: number, z: number): [number, number] {
	let best: [number, number] = [x, z];
	let least = Infinity;
	let [left, right] = [false, false];
	plan.forEach(([ax, az], i) => {
		const [bx, bz] = plan[(i + 1) % 3]!;
		const [dx, dz] = [bx - ax, bz - az];
		if (dx * (z - az) - dz * (x - ax) > 0) left = true;
		else right = true;
		const k = Math.min(Math.max(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0), 1);
		const spot: [number, number] = [ax + dx * k, az + dz * k];
		const far = Math.hypot(spot[0] - x, spot[1] - z);
		if (far < least) [best, least] = [spot, far];
	});
	return left && right ? best : [x, z];
}

/** Metres by which a wall ends below the eaves at a spot of the plan; nothing for most of them. */
export function crestOf(h: House, c: Baked): (x: number, z: number) => number {
	let slopes: Slope[] | undefined;
	return (x, z) => {
		slopes ??= slopesOf(h, c);
		let [least, high] = [MOST, 0];
		for (const s of slopes) {
			const [px, pz] = nearest(s.plan, x, z);
			const far = Math.hypot(px - x, pz - z);
			if (far < least) [least, high] = [far, s.high(px, pz)];
		}
		return high < -0.02 ? Math.min(-high, MOST) : 0;
	};
}
