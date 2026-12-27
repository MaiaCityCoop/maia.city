// Puts a second of a shot on the screen: which versions stand there, how far a change has wiped
// across, the world and the camera. The story page and the capture tool both film through this.
import type { City, Stats } from '../engine/city';
import { hourAt, poseAt } from './path';
import type { Layer, Mix, Shot } from './types';

export type State = { layers: Layer[]; mix: Mix };

/** What stands at a second, and during a wipe also what comes next and the share it has covered. */
export function stateAt(shot: Shot, seconds: number): { now: State; next?: State; share: number } {
	let now: State = { layers: shot.layers, mix: shot.mix ?? {} };
	for (const change of shot.changes ?? []) {
		if (seconds < change.at) break;
		const next = {
			layers: change.layers ?? now.layers,
			mix: { ...now.mix, ...change.mix }
		};
		const share = change.wipe ? (seconds - change.at) / change.wipe : 1;
		if (share < 1) return { now, next, share };
		now = next;
	}
	return { now, share: 0 };
}

/** Every mix a shot passes through, to be loaded before it starts. */
export const mixesOf = (shot: Shot): Mix[] => [
	shot.mix ?? {},
	...(shot.changes ?? []).map((c) => c.mix ?? {})
];

export function film(city: City, shot: Shot, seconds: number, time: number, dt: number): Stats {
	const { now, next, share } = stateAt(shot, seconds);
	const draw = ({ layers, mix }: State, step: number) => {
		city.show(layers, mix);
		city.set(shot.world, hourAt(shot, seconds));
		city.aim(poseAt(shot, seconds));
		return city.draw(time, step);
	};
	if (!next) return draw(now, dt);
	city.clip(share, 1);
	draw(now, dt);
	city.clip(0, share);
	const stats = draw(next, 0);
	city.clip();
	return stats;
}
