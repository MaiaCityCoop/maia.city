// What else hangs and stands in the room: the screen with the next stops, the machine for tickets,
// a hammer for the glass, notices, and rubbish nobody has put there.
import type { P3 } from '../../under/form';
import { PARTS } from './doors';
import { SILL, sheet } from './shell';
import { type Plan, S } from './stuff';

export function things(p: Plan): void {
	const { cabin, back, front } = p;
	for (const { at, wide } of cabin.doors) {
		// Where both halves of the car can read it, and never over the way through the door.
		const after = at[2] - wide / 2 - 0.95;
		const z = after > back + 1 ? after : at[2] + wide / 2 + 0.95;
		if (z < front - 0.5 && z > back + 0.4) monitor(p, z);
	}
	if (cabin.doors.length === 1) {
		const { at, wide, side } = cabin.doors[0]!;
		const way = at[2] > 0 ? -1 : 1;
		machine(p, side, at[2] + way * (wide / 2 + 0.52));
	}
	hammer(p);
}

/** A flat box under the ceiling with a screen on both faces. */
function monitor({ body: f, top }: Plan, z: number): void {
	const [half, y0, y1, thick] = [0.27, top - 0.235, top - 0.05, 0.035];
	f.of(S.dark).box([-half - 0.018, y0 - 0.016, z - thick], [half + 0.018, y1 + 0.016, z + thick]);
	f.of(S.shell).box([-0.09, y1 + 0.016, z - 0.02], [0.09, top - 0.01, z + 0.02]);
	for (const e of [1, -1]) {
		// Whoever looks ahead has the car's left on the left.
		const a: P3 = [e * -half, y0, z + e * (thick + 0.002)];
		const b: P3 = [e * half, y0, z + e * (thick + 0.002)];
		sheet(f, a, b, [0, y1 - y0, 0], S.screen, PARTS.screen);
	}
}

/** The ticket machine by the door: a tall box with a lit screen, a slot for coins and a tray. */
function machine({ body: f, up, wall }: Plan, side: 1 | -1, z: number): void {
	const [deep, half, high] = [0.27, 0.19, 1.42];
	const [x0, x1] = [side * (wall - 0.03), side * (wall - 0.03 - deep)];
	f.of(S.machine).box([x0, up + 0.12, z - half], [x1, up + high, z + half]);
	f.of(S.box).box([x0, up, z - half + 0.02], [x1 + side * 0.02, up + 0.12, z + half - 0.02]);
	const on = (along: number, y: number, out = 0.002): P3 => [
		x1 - side * out,
		up + y,
		z + side * along
	];
	const face = (a0: number, a1: number, b0: number, b1: number, out: number) =>
		f.quad(on(a0, b0, out), on(a1, b0, out), on(a1, b1, out), on(a0, b1, out));
	f.of(S.shell);
	face(-half + 0.02, half - 0.02, 0.42, 1.36, 0.002);
	sheet(f, on(-0.13, 1.03, 0.004), on(0.13, 1.03, 0.004), [0, 0.24, 0], S.screen, PARTS.fares);
	f.of(S.slot);
	face(0.06, 0.066, 0.86, 0.9, 0.005);
	face(-0.13, -0.05, 0.86, 0.872, 0.005);
	face(-0.1, 0.1, 0.48, 0.62, 0.004);
	f.of(S.steel);
	for (let i = 0; i < 12; i++) {
		const [a, b] = [-0.12 + (i % 3) * 0.027, 0.8 - Math.floor(i / 3) * 0.027];
		face(a, a + 0.021, b - 0.021, b, 0.006);
	}
	f.box(on(-0.11, 0.455, 0), on(0.11, 0.478, 0.03));
	f.of(S.pole);
	face(0.03, 0.1, 0.83, 0.93, 0.0035);
}

/** The red hammer that breaks a window, in its clip on a post, and a notice beside it. */
function hammer({ body: f, up, wall, posts, back, front }: Plan): void {
	const z = posts.find((q) => q > back + 1 && q < front - 1);
	if (z === undefined) return;
	const [x, y] = [wall - 0.004, up + SILL + 0.62];
	f.of(S.red).box([x - 0.022, y, z - 0.009], [x, y + 0.15, z + 0.009]);
	f.box([x - 0.03, y + 0.12, z - 0.034], [x, y + 0.15, z + 0.034]);
	f.of(S.grip).box([x - 0.012, y + 0.03, z - 0.016], [x + 0.004, y + 0.06, z + 0.016]);
	sheet(
		f,
		[x - 0.002, y - 0.13, z + 0.032],
		[x - 0.002, y - 0.13, z - 0.032],
		[0, 0.05, 0],
		S.paper,
		PARTS.seal
	);
}
