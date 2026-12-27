// A dog on the same bones: its rear is the hips, its shoulders the chest, its front legs the arms
// and its tail the left hand.
import type { Pose } from './bones';

export function dogWalk(phase: number): Pose {
	const a = phase * Math.PI * 2;
	// A walking dog moves front and hind leg of a side a quarter apart.
	const leg = (shift: number) => {
		const p = a + shift;
		return [0.42 * Math.cos(p), Math.max(-Math.sin(p), 0) * 0.8] as const;
	};
	const [hl, hr, fl, fr] = [leg(0), leg(Math.PI), leg(Math.PI / 2), leg(Math.PI * 1.5)];
	return {
		shift: [0, 0.008 * Math.cos(a * 2), 0],
		head: [0.06 * Math.cos(a * 2), 0.05 * Math.sin(a), 0],
		thighL: [hl[0] + hl[1] * 0.5, 0, 0],
		shinL: [-hl[1], 0, 0],
		thighR: [hr[0] + hr[1] * 0.5, 0, 0],
		shinR: [-hr[1], 0, 0],
		upperL: [fl[0], 0, 0],
		foreL: [-fl[1], 0, 0],
		upperR: [fr[0], 0, 0],
		foreR: [-fr[1], 0, 0],
		handL: [0, 0.35 * Math.sin(a * 2), 0]
	};
}

export function dogStand(phase: number): Pose {
	const a = phase * Math.PI * 2;
	return {
		head: [-0.12 + 0.12 * Math.sin(a), 0.4 * Math.sin(a), 0.05 * Math.sin(a * 2)],
		handL: [0, 0.4 * Math.sin(a * 6), 0]
	};
}
