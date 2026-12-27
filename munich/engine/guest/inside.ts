// Whether an eye is inside a car that gives a lift: then its outside is not drawn, and its inside is.
import { inward, newPose } from '../move/ride';
import type { Lift } from './lift';

const pose = newPose();
const inner = { x: 0, y: 0, z: 0 };

export function within(
	lift: Lift,
	time: number,
	{ x, y, z }: { x: number; y: number; z: number }
): boolean {
	const { taker, cabins } = lift;
	if (taker.leans || taker.stranger || !lift.pose(time, 0, pose)) return false;
	const { length, width, height } = cabins[0]!;
	inward(pose, x, y, z, inner);
	const beside = Math.abs(inner.x) < width / 2 && Math.abs(inner.z) < length / 2;
	return beside && inner.y > 0 && inner.y < height + 0.1;
}
