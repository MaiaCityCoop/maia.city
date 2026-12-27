// What the room of a tram or a bus ends in: the joint to the next body with its folds of grey cloth
// and the round plate one walks over, the cab behind its dark glass, or a wall with a rear window.
import type { P3 } from '../../under/form';
import { helm, stern } from './bus';
import { desk } from './driver';
import { type Plan, pierced, S, tube } from './stuff';

/** A corner that has this for its leaf turns with the joint: 2 at the body, 3 in the middle. */
export const JOINT = 2;

export function ends(p: Plan): void {
	const { open } = p.cabin;
	if (open.front) joint(p, 1);
	else if (p.bus) helm(p);
	else cab(p, 1);
	if (open.back) joint(p, -1);
	else if (p.bus) stern(p);
	else cab(p, -1);
}

/** Around the way through: from floor to floor over the ceiling, with round upper corners. */
function arch(x: number, foot: number, top: number, r: number): [number, number][] {
	const out: [number, number][] = [[x, foot]];
	for (let i = 0; i <= 5; i++) {
		const a = ((i / 5) * Math.PI) / 2;
		out.push([x - r + Math.cos(a) * r, top - r + Math.sin(a) * r]);
	}
	return [...out, ...out.map(([a, b]): [number, number] => [-a, b]).reverse()];
}

function joint(p: Plan, way: 1 | -1): void {
	const { body: f, up, top, wall, cabin } = p;
	const end = way > 0 ? p.front : p.back;
	const middle = (way * cabin.length) / 2;
	const at = (line: [number, number][], z: number) => line.map(([x, y]): P3 => [x, y, z]);
	// The lining closes around the way through with a frame of plastic.
	const wide = arch(wall + 0.004, up, top + 0.012, 0.16);
	const small = arch(0.93, up, top - 0.1, 0.13);
	f.of(S.panel).grid([at(wide, end - way * 0.001), at(small, end + way * 0.02)]);
	f.of(S.rubber).grid([at(small, end + way * 0.02), at(small, end + way * 0.05)]);
	// Folds: they give way as the bodies turn, so their corners know how far on they are.
	const from = end + way * 0.05;
	const folds = 4;
	const steps = folds * 2;
	const line = (i: number) =>
		at(
			arch(i % 2 ? 0.985 : 0.925, up - 0.02, top - (i % 2 ? 0.045 : 0.105), 0.14),
			from + ((middle - from) * i) / steps
		);
	for (let i = 0; i < steps; i++) {
		// Every strip is flat, so each fold keeps its edge; what moves is told by the leaf.
		f.of(S.bellows, way * (JOINT + (i + 0.5) / steps));
		f.grid([line(i), line(i + 1)]);
	}
	// The floor runs on under a round plate of steel; its two halves turn on each other.
	f.of(S.floor, 0).quad(
		[wall - 0.12, up - 0.004, end],
		[-(wall - 0.12), up - 0.004, end],
		[-(wall - 0.12), up - 0.004, middle + way * 0.1],
		[wall - 0.12, up - 0.004, middle + way * 0.1]
	);
	const [r, y] = [0.8, up + (way > 0 ? 0.004 : 0.007)];
	const rim = (a: number, d = 0): P3 => [
		Math.cos(a) * (r + d),
		y - (d ? 0.005 : 0),
		middle - way * Math.sin(a) * (r + d)
	];
	for (let i = 0; i < 24; i++) {
		const [a, b] = [(i / 24) * Math.PI, ((i + 1) / 24) * Math.PI];
		f.of(S.plate).tri([0, y, middle], rim(a), rim(b));
		f.of(S.edge).quad(rim(a), rim(b), rim(b, 0.03), rim(a, 0.03));
	}
}

/** The wall behind the driver: below it is lining, above it smoked glass, with a door in it. */
function cab(p: Plan, way: 1 | -1): void {
	const { body: f, glass: g, up, top, wall, cabin } = p;
	const end = way > 0 ? p.front : p.back;
	const nose = (way * cabin.length) / 2;
	const put = (x: number, y: number, out: number): P3 => [x, y, end + way * out];
	const [y0, y1] = [up + 0.94, up + 1.93];
	const door = [0.18, -0.52] as const;
	const bay = (x0: number, x1: number) => {
		pierced(f, put, [x0, y0, x1, y1], [0.045, 0.02, 0.045, 0.03], { r: 0.05, wall: S.panel });
		g.of(S.smoked).quad(put(x0, y0, 0.03), put(x1, y0, 0.03), put(x1, y1, 0.03), put(x0, y1, 0.03));
	};
	bay(-(wall + 0.004), door[1]);
	bay(door[1], door[0]);
	bay(door[0], wall + 0.004);
	f.of(S.panel).quad(
		put(-wall, y1, 0),
		put(wall, y1, 0),
		put(wall, top + 0.02, 0),
		put(-wall, top + 0.02, 0)
	);
	f.of(S.panel).quad(put(-wall, up, 0), put(wall, up, 0), put(wall, y0, 0), put(-wall, y0, 0));
	f.of(S.skirt).quad(
		put(-wall, up, -0.004),
		put(wall, up, -0.004),
		put(wall, up + 0.13, -0.004),
		put(-wall, up + 0.13, -0.004)
	);
	// The seam around its door, the handle and the lock.
	f.of(S.seam);
	for (const x of door) f.box(put(x - 0.004, up + 0.02, -0.002), put(x + 0.004, y1 + 0.02, 0.004));
	f.of(S.grip).box(put(door[0] - 0.13, up + 0.98, -0.006), put(door[0] - 0.045, up + 1.02, -0.001));
	f.of(S.steel);
	tube(
		f,
		[
			put(door[0] - 0.06, up + 0.88, 0),
			put(door[0] - 0.06, up + 0.88, -0.045),
			put(door[0] - 0.17, up + 0.88, -0.045)
		],
		0.009,
		8
	);
	desk(p, end, nose, way);
}
