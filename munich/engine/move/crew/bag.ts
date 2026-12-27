// The bag in the lap of whoever sits: soft, a little sunk in, its handles fallen to the front. It
// hangs on the hips, so it stays where it is while its owner looks about.
import { PAINT } from '../../people/models/paint';
import { oval, type Ring, Shape } from '../../people/models/shape';
import { B } from '../../people/motion/bones';

export function lapBag(): Shape {
	const s = new Shape().with(PAINT.bag, [B.hips, 0, 0]);
	const band = (y: number, rx: number, rz: number, shade = 1): Ring => ({
		points: oval([0.012, y, -0.232 - (y - 0.96) * 0.12], rx, rz, 16, 3.4),
		shade
	});
	s.loft([
		band(0.957, 0.02, 0.01, 0.4),
		band(0.962, 0.135, 0.06, 0.5),
		band(0.985, 0.158, 0.076, 0.85),
		band(1.06, 0.155, 0.074),
		band(1.13, 0.138, 0.054),
		band(1.17, 0.122, 0.03),
		band(1.182, 0.11, 0.014, 0.7),
		band(1.183, 0.02, 0.004, 0.6)
	]);
	s.with(PAINT.steel).box([0.012, 1.171, -0.262], [0.17, 0.005, 0.005]);
	for (const [z, lean] of [
		[-0.292, 0.05],
		[-0.228, 0.012]
	] as const)
		s.with(PAINT.bag).tube(
			[
				[-0.06, 1.11, z],
				[-0.052, 1.19, z - lean * 0.3],
				[-0.02, 1.235, z - lean],
				[0.04, 1.235, z - lean],
				[0.076, 1.19, z - lean * 0.3],
				[0.084, 1.11, z]
			],
			0.0055,
			5
		);
	return s;
}
