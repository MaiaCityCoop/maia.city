// How the twelve of the band stand and play: hands where their instrument has its keys, the body in
// time with the music. The instruments themselves are in instruments.ts and move with the chest.
import type { Turn } from '../../../../people/motion/bones';
import { momentOf, STANCE, wave } from '../keys';
import type { Moment, V3 } from '../limbs';
import { UPRIGHT } from '../standing';
import { key } from '../keys';

type Hands = {
	r: V3;
	l: V3;
	rFace?: V3;
	lFace?: V3;
	rElbow?: V3;
	lElbow?: V3;
	chest?: Turn;
	head?: Turn;
	mouth?: number;
};
/** Palms are told as metres over the ground of somebody who stands there. */
const SEATED = 0.395;
function playing(p: number, h: Hands): Moment {
	const down = ([x, y, z]: V3): V3 => [x, y - SEATED, z];
	const bob = -0.012 - 0.012 * wave(p, 2);
	return momentOf(
		key(UPRIGHT, {
			chest: h.chest ?? [0.02, 0.06 * wave(p, 1), 0.02 * wave(p, 1)],
			head: h.head ?? [0.0, 0.05 * wave(p, 1), 0],
			shift: [0.012 * wave(p, 1), bob, 0],
			...{ r: down(h.r), l: down(h.l) },
			...{ rFace: h.rFace ?? [-1, 0, 0], lFace: h.lFace ?? [1, 0, 0] },
			...{ rElbow: h.rElbow ?? [0.8, -0.8, 0.1], lElbow: h.lElbow ?? [-0.8, -0.8, 0.1] },
			say: { mouth: h.mouth ?? 0, sway: 0.25 }
		}),
		STANCE.floor
	);
}
/** Where each instrument is held, over the ground; instruments.ts builds them round these. */
export const PLAY: Record<string, (p: number) => Hands> = {
	trumpet: () => ({ r: [0.035, 1.555, -0.33], l: [-0.04, 1.53, -0.36], head: [0.06, 0, 0] }),
	trombone: (p) => {
		const out = 0.1 * (1 + wave(p, 1)) + 0.05 * wave(p, 3);
		return { r: [0.03, 1.42, -0.42 - out], l: [-0.05, 1.5, -0.24], head: [0.03, 0, 0] };
	},
	clarinet: () => ({
		...{ r: [0.03, 1.12, -0.32], l: [-0.03, 1.26, -0.26], rFace: [-0.6, 0.2, 0.6] },
		...{ lFace: [0.6, 0.2, 0.6], head: [-0.08, 0, 0] }
	}),
	tuba: () => ({
		...{ r: [0.13, 1.22, -0.33], l: [-0.2, 1.05, -0.2], rFace: [-0.4, 0, 0.9] },
		...{ lFace: [0.9, 0.3, 0], chest: [0.06, 0, 0] }
	}),
	accordion: (p) => {
		const out = 0.05 * wave(p, 1);
		return {
			...{ r: [0.2, 1.18, -0.26], l: [-0.27 - out, 1.14, -0.24], rFace: [-0.9, 0, 0.4] },
			...{ lFace: [0.9, 0, 0.2], lElbow: [-1, -0.5, 0.2], rElbow: [1, -0.6, 0.2] },
			...{ head: [0.05, 0.25, 0.04], mouth: 0.3 }
		};
	},
	drums: (p) => ({
		...{ r: [0.18, 1.02 + 0.1 * Math.max(wave(p, 4), 0), -0.36] },
		...{ l: [-0.16, 1.0 + 0.1 * Math.max(wave(p, 4, 0.5), 0), -0.38] },
		...{ rFace: [0, -1, 0], lFace: [0, -1, 0], chest: [-0.08, 0.1 * wave(p, 1), 0] }
	}),
	guitar: (p) => ({
		...{ r: [0.12, 1.08 + 0.04 * wave(p, 4), -0.23], l: [-0.42, 1.24, -0.27] },
		...{ rFace: [-0.2, 0, 1], lFace: [0.3, 0.3, 0.9], head: [0, -0.2, 0], mouth: 0.4 }
	}),
	/** The other way round: he looks at his people, a stick in the right. */
	conduct: (p) => ({
		...{ r: [0.34 + 0.09 * wave(p, 1), 1.42 + 0.14 * wave(p, 2, 0.25), -0.36] },
		...{ l: [-0.32, 1.28 + 0.1 * wave(p, 2, 0.2), -0.36], rFace: [-0.5, -0.8, 0] },
		...{ lFace: [0.5, -0.8, 0], chest: [0.03, 0.12 * wave(p, 1), 0], mouth: 0.2 }
	}),
	singer: (p) => ({
		...{ r: [0.02, 1.47, -0.2], l: [-0.42, 1.3 + 0.08 * wave(p, 1), -0.3], rFace: [-0.7, 0, 0.6] },
		...{ lFace: [0.4, 0.8, 0], head: [0.1, 0.2 * wave(p, 1), 0], mouth: 0.55 + 0.35 * wave(p, 4) }
	})
};
export function bandClips() {
	return Object.entries(PLAY).map(([name, hands]) => ({
		...{ name, mode: 'beat' as const, round: 3.75, poses: 32, stance: 'floor' as const },
		...{ far: 'work' as const, at: (p: number): Moment => playing(p, hands(p)) }
	}));
}
