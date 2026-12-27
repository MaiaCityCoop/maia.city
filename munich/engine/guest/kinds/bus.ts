// The bus: it kneels at the kerb, one steps in level. Poles stand beside the middle and the rear
// door; in front there is the driver.
import type { Cabin } from '../../move/ride';
import { GREEN } from '../../traffic/network/signals';
import type { World } from '../../traffic/sim/world';

/** Seconds at a red light that are enough to step out. */
const ENOUGH = 4;
/** Metres before the line within which a bus that stands waits for green. */
const QUEUE = 45;

/**
 * Whether bus `id` waits at a red light and will for some seconds more. The traffic's buses pass
 * a stop only every few minutes, so whoever has asked may get out there as well.
 */
export function atRed({ now, plan }: World, id: string, time: number): boolean {
	const i = Number(id.slice(id.indexOf('-') + 1));
	const lane = now.path[i]!;
	if (lane < 0 || lane >= plan.lanes || now.v[i]! > 0.02) return false;
	if (plan.stop[lane]! - now.s[i]! > QUEUE) return false;
	for (let t = 0; t <= ENOUGH; t += 0.5)
		if (plan.signals.ofLane(lane, time + t) === GREEN) return false;
	return true;
}

export const bus = {
	asks: true,
	takes: 1.15,
	high: 2,
	poles: (cabin: Cabin) =>
		cabin.doors
			.filter(({ at }) => at[2] < cabin.floor.front - 0.6)
			.flatMap(({ at, wide }) =>
				[1, -1]
					.map((end) => [-(cabin.floor.half - 0.42), at[2] + end * (wide / 2 + 0.2)] as const)
					.filter(
						([, ahead]) =>
							ahead > cabin.floor.back + (cabin.floor.bench ?? 0.3) &&
							ahead < cabin.floor.front - 0.3
					)
			)
};
