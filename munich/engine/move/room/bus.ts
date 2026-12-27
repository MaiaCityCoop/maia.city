// The two ends of a bus: the way in beside the driver with the big windscreen before both, and at
// the back a bench for five over the engine.
import type { P3 } from '../../under/form';
import { seat } from '../../under/trains/seat';
import { desk } from './driver';
import { LAMP } from './shell';
import { type Plan, pierced, S, tube } from './stuff';

/** Metres behind the tip at which the windscreen's frame stands: there the shell is full width. */
const FROM_NOSE = 0.2;

/** The front of the bus: the driver sits on the left behind a half door, beside the way in. */
export function helm(p: Plan): void {
	const { body: f, glass: g, up, top, wall, cabin } = p;
	const nose = cabin.length / 2;
	const [x0, x1] = [0.12, wall + 0.004];
	const end = p.front;
	const put = (x: number, y: number, out: number): P3 => [x, y, end + out];
	const [y0, y1] = [up + 1.0, up + 1.93];
	f.of(S.panel).quad(put(x0, up, 0), put(x1, up, 0), put(x1, y0, 0), put(x0, y0, 0));
	f.of(S.skirt).quad(
		put(x0, up, -0.003),
		put(x1, up, -0.003),
		put(x1, up + 0.13, -0.003),
		put(x0, up + 0.13, -0.003)
	);
	pierced(f, put, [x0, y0, x1, y1], [0.04, 0.02, 0.04, 0.03], { r: 0.05, wall: S.panel });
	g.of(S.smoked).quad(put(x0, y0, 0.03), put(x1, y0, 0.03), put(x1, y1, 0.03), put(x0, y1, 0.03));
	// Floor, ceiling and right wall go on to the windscreen.
	const far = nose - FROM_NOSE;
	f.of(S.floor).quad([x0, up, end], [-wall, up, end], [-wall, up, far], [x0, up, far]);
	f.of(S.ceiling).quad(
		[wall, top - 0.012, end],
		[-wall, top - 0.012, end],
		[-wall * 0.9, top - 0.06, far],
		[wall * 0.9, top - 0.06, far]
	);
	f.of(S.panel).quad(
		put(-wall, y1 - 0.002, 0),
		put(wall, y1 - 0.002, 0),
		put(wall, top, 0),
		put(-wall, top, 0)
	);
	f.of(S.lamp).quad(
		[-LAMP.to, top - 0.03, end + 0.1],
		[-LAMP.from, top - 0.03, end + 0.1],
		[-LAMP.from, top - 0.05, far - 0.2],
		[-LAMP.to, top - 0.05, far - 0.2]
	);
	// The half door beside the driver, with the tray for the money.
	f.of(S.box).quad(
		[x0, up, end],
		[x0, up, far - 0.57],
		[x0, up + 1.0, far - 0.57],
		[x0, up + 1.0, end]
	);
	f.of(S.pole);
	tube(
		f,
		[
			[x0, up + 1.0, end],
			[x0, up + 1.02, end + 0.04],
			[x0, up + 1.02, far - 0.62],
			[x0, up + 0.96, far - 0.57]
		],
		0.014
	);
	f.of(S.steel).box([x0 - 0.05, up + 0.98, far - 0.84], [x0 + 0.14, up + 1.0, far - 0.62]);
	desk(p, end, far, 1);
	windscreen(p, far);
}

/**
 * What one sees past the driver: a pane from side to side in a thick black frame, the dark front
 * under it, and over it the box with the number of the line.
 */
function windscreen({ body: f, glass: g, up, top, wall }: Plan, z: number): void {
	const w = wall + 0.002;
	const [sill, head] = [up + 0.7, top - 0.3];
	const put = (x: number, y: number, out: number): P3 => [x, y, z + out];
	pierced(f, put, [-w, sill, w, top], [0.09, 0.03, 0.09, top - head], {
		...{ r: 0.12, deep: 0.05, wall: S.dark }
	});
	// The front under the pane; on the side of the door a box with the heating stands before it.
	f.of(S.desk).quad(put(-w, up, 0), put(w, up, 0), put(w, sill, 0), put(-w, sill, 0));
	f.box([-w, up, z - 0.2], [0.13, up + 0.52, z - 0.001]);
	f.of(S.grip).box([-w + 0.05, up + 0.52, z - 0.17], [0.09, up + 0.53, z - 0.04]);
	// Black posts at both corners, as deep as a hand is wide, and what closes the sides behind them.
	for (const s of [1, -1]) {
		const deep = s > 0 ? 0.24 : 0.34;
		f.of(S.dark).box([s * w, up, z - deep], [s * (w - 0.075), top - 0.02, z - 0.001]);
		if (s < 0) continue;
		f.of(S.desk).box([w, up, z - 1.1], [w - 0.03, up + 0.74, z - 0.2]);
		f.of(S.dark).box([w, up + 1.93, z - 1.1], [w - 0.05, top - 0.02, z - 0.2]);
	}
	// The box over the pane hangs into the room; from it come a blind and the driver's mirror.
	f.of(S.dark).box([-w, head, z - 0.3], [w, top - 0.01, z - 0.001]);
	f.of(S.seam).box([-0.5, head + 0.05, z - 0.303], [0.5, head + 0.055, z - 0.299]);
	g.of(S.smoked).quad(
		[0.14, head - 0.24, z - 0.12],
		[1.02, head - 0.24, z - 0.12],
		[1.02, head, z - 0.16],
		[0.14, head, z - 0.16]
	);
	f.of(S.slot).box([-0.08, head - 0.17, z - 0.1], [0.1, head - 0.03, z - 0.08]);
	// The wiper's arm at rest along the sill.
	f.of(S.seam);
	tube(f, [put(0.1, sill + 0.03, 0.06), put(-0.75, sill + 0.09, 0.07)], 0.008, 6);
}

/** Metres from the plane of the bench's back to the wall behind it. */
const BENCH = 0.13;

/** The back of the bus: a bench from wall to wall over the engine, and a window high up. */
export function stern(p: Plan): void {
	const { body: f, up, top, wall } = p;
	const z = p.back;
	const put = (x: number, y: number, out: number): P3 => [x, y, z - out];
	const [y0, y1] = [up + 1.3, up + TOPS];
	const w = wall + 0.004;
	f.of(S.panel).quad(put(-w, up, 0), put(w, up, 0), put(w, y0, 0), put(-w, y0, 0));
	pierced(f, put, [-w, y0, w, y1], [0.12, 0.02, 0.12, 0.03], { deep: 0.28 });
	f.of(S.panel).quad(put(-w, y1, 0), put(w, y1, 0), put(w, top, 0), put(-w, top, 0));
	// Two on each side sit there as in every row (cabins.ts); the fifth has the middle.
	f.add(seat(0.44, S.cloth, S.shell), ([a, b, c]) => [a - 0.22, up + b, z + BENCH + c]);
	f.of(S.shell).box([-0.215, up + 0.3, z], [0.215, up + 1.12, z + 0.03]);
	// The step under all of them, with a grille for the engine's warm air.
	f.of(S.box).box([-w, up, z + 0.001], [w, up + 0.33, z + BENCH + 0.33]);
	f.of(S.slot);
	for (let i = 0; i < 5; i++) {
		const y = up + 0.07 + i * 0.045;
		f.box([-0.62, y, z + BENCH + 0.329], [0.62, y + 0.02, z + BENCH + 0.333]);
	}
	f.of(S.edge).box([-w, up + 0.315, z + BENCH + 0.31], [w, up + 0.334, z + BENCH + 0.334]);
}
const TOPS = 1.93;
