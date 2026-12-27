// The small drone, palm-sized: a body of 14 cm, four arms, four rotors, and the camera in its
// gimbal at the front. One sees it for a moment as it leaves the hand.
import { type P3, Shape } from '../../traffic/models/shape';

/** The four rotors: to the left and ahead of the middle. The blades turn as `fork` does. */
const ROTORS: readonly P3[] = [
	[0.092, 0.036, 0.066],
	[-0.092, 0.036, 0.066],
	[0.084, 0.03, -0.068],
	[-0.084, 0.03, -0.068]
];

export function droneShape(): Shape {
	const s = new Shape();
	s.of('grey').egg([0, 0.004, 0], [0.034, 0.026, 0.074], 14, 9, 2.1);
	s.of('plastic').egg([0, -0.004, -0.004], [0.031, 0.023, 0.07], 12, 7, 2.2);
	// Two eyes in front and the battery light behind.
	s.of('glass').egg([0.018, 0.014, 0.069], [0.007, 0.006, 0.006], 8, 5);
	s.egg([-0.018, 0.014, 0.069], [0.007, 0.006, 0.006], 8, 5);
	s.of('taillight').box([-0.006, 0.004, -0.076], [0.006, 0.008, -0.073]);
	// The camera hangs under the nose between two thin arms.
	s.of('plastic').bar([0.02, -0.006, 0.058], [0.02, -0.02, 0.064], 0.0035, 0.0035, 6);
	s.of('grey').egg([0, -0.016, 0.066], [0.015, 0.013, 0.014], 12, 7, 1.8);
	s.of('glass').bar([0, -0.016, 0.077], [0, -0.016, 0.082], 0.008, 0.0075, 14, true);
	for (const [i, c] of ROTORS.entries()) {
		const [x, y, z] = c;
		s.of('grey').bar([x * 0.32, 0.006, z * 0.62], [x, y - 0.026, z], 0.0085, 0.006, 8, true);
		s.of('plastic').bar([x, y - 0.03, z], [x, y - 0.004, z], 0.0105, 0.0105, 14, true);
		if (i < 2)
			s.of('grey').bar([x, y - 0.03, z], [x, y - 0.062, z + 0.002], 0.0035, 0.0045, 6, true);
		s.of('plastic', 'fork', c);
		for (const way of [0, Math.PI]) blade(s, c, way + i * 0.9);
	}
	return s;
}

/** One blade of 6 cm: broad near the hub, narrow at the tip, twisted. */
function blade(s: Shape, [x, y, z]: P3, turn: number): void {
	const [c, d] = [Math.cos(turn), Math.sin(turn)];
	const at = (r: number, w: number, h: number): P3 => [x + c * r - d * w, y + h, z + d * r + c * w];
	const rows = [
		[0.006, 0.004, 0.0012],
		[0.02, 0.0075, 0.0032],
		[0.042, 0.0062, 0.002],
		[0.06, 0.002, 0.0008]
	].map(([r, w, h]): P3[] => [at(r!, -w!, h!), at(r!, w!, -h!)]);
	s.grid(rows).grid(rows.map((row) => row.slice().reverse()));
}
