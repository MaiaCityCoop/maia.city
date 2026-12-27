// What people do on their benches. Every movement that takes a slot of time begins and ends with
// the hand at the mug, so that one goes over into the next; the others go round and round.
import { drinking, FOLDED, GRIP, type Key, key, MEET, STANCE, swell, through, wave } from './keys';
import type { V3 } from './limbs';

const { sit } = STANCE;
const mix = (a: V3, b: V3, t: number): V3 => [
	a[0] + (b[0] - a[0]) * t,
	a[1] + (b[1] - a[1]) * t,
	a[2] + (b[2] - a[2]) * t
];

/** Listening: both forearms on the boards, the head follows whoever speaks. */
export function listen(p: number): Key {
	const nod = Math.max(wave(p, 1, 0.6), 0) * wave(p, 7);
	return key(FOLDED, {
		chest: [-0.25 + 0.012 * wave(p, 3), 0.06 * wave(p, 1), 0.03 * wave(p, 1, 0.3)],
		head: [0.12 + 0.06 * nod, 0.3 * wave(p, 1, 0.15) + 0.1 * wave(p, 2), 0.05 * wave(p, 1, 0.4)],
		say: { mouth: 0.06 + 0.3 * Math.max(wave(p, 2), 0) }
	});
}
/** A hand at the mug, turned to a neighbour, saying something now and then. */
export function hold(p: number): Key {
	const talk = Math.max(wave(p, 1, 0.1), 0);
	return key(GRIP, {
		chest: [-0.2 - 0.04 * talk, -0.16 + 0.05 * wave(p, 1), 0.04],
		head: [0.08 + 0.05 * wave(p, 5) * talk, -0.42 + 0.14 * wave(p, 2), 0.06],
		say: { mouth: 0.05 + talk * (0.42 + 0.34 * wave(p, 13)) }
	});
}
/** One hand talks, the other lies on the boards. */
export function talk(p: number): Key {
	const beat = swell(p, 0.05, 0.16, 0.6, 0.78) * (0.75 + 0.25 * wave(p, 5));
	return key(FOLDED, {
		chest: [-0.22 - 0.06 * beat, 0.14 + 0.06 * wave(p, 1), 0.03 * wave(p, 2)],
		head: [0.1 + 0.05 * wave(p, 4) * beat, 0.34 + 0.12 * wave(p, 2, 0.1), 0.05 * beat],
		r: mix(FOLDED.r, [0.2 + 0.05 * wave(p, 3), 1.06 + 0.06 * wave(p, 5), -0.48], beat),
		rFace: mix(FOLDED.rFace, [-0.5, 0.7, 0.2], beat),
		say: { mouth: 0.1 + beat * (0.4 + 0.35 * wave(p, 11)) }
	});
}
/** The head in a hand, looking at somebody. */
export function cheek(p: number): Key {
	return key(FOLDED, {
		...{ chest: [-0.36, -0.1, 0.1], head: [0.22, 0.26 + 0.08 * wave(p, 1), 0.14] },
		...{ l: [-0.085, 1.09, -0.4], lFace: [0.9, 0.1, 0.35], lElbow: [-0.35, -1, -0.1] },
		say: { lids: 0.2 }
	});
}
/** Somebody after a long day: arms on the boards, the head on them. */
export function sleep(p: number): Key {
	return key(FOLDED, {
		...{ chest: [-0.82 + 0.012 * wave(p, 1), 0, 0.05], head: [-0.5, 0.55, 0.2] },
		...{ r: [-0.13, 0.83, -0.56], l: [0.12, 0.805, -0.5] },
		say: { lids: 1 }
	});
}
/** A story with both hands: this big it was. */
export function tell(p: number): Key {
	const wide = swell(p, 0.08, 0.2, 0.78, 0.94);
	const big = 0.16 + 0.17 * swell(p, 0.3, 0.42, 0.62, 0.74) + 0.03 * wave(p, 6);
	const high = 1.12 + 0.12 * swell(p, 0.3, 0.42, 0.62, 0.74) + 0.03 * wave(p, 7);
	return key(GRIP, {
		chest: [-0.2 + 0.12 * wide * wave(p, 1, 0.75), 0.12 * wave(p, 2), 0],
		head: [0.1 + 0.05 * wave(p, 5), 0.3 * wave(p, 2, 0.1), 0.04 * wave(p, 3)],
		r: mix(GRIP.r, [big, high, -0.46], wide),
		l: mix(GRIP.l, [-big, high, -0.46], wide),
		rFace: mix(GRIP.rFace, [-1, 0.1, 0], wide),
		lFace: mix(GRIP.lFace, [1, 0.1, 0], wide),
		say: { grip: 1 - wide, mouth: 0.1 + wide * (0.45 + 0.4 * wave(p, 12)) }
	});
}
/** Laughing out loud: the head goes back, the shoulders shake, a hand comes down on the table. */
export function laugh(p: number): Key {
	const joy = swell(p, 0.1, 0.22, 0.66, 0.9);
	const shake = joy * wave(p, 22) * 0.022;
	const slap = joy * Math.abs(wave(p, 3.5));
	return key(GRIP, {
		chest: [-0.2 + 0.3 * joy + shake, 0.1 * joy, 0.06 * joy * wave(p, 2)],
		head: [0.1 + 0.3 * joy + shake, -0.15 * joy, 0.1 * joy],
		l: mix(GRIP.l, [-0.16, 0.81 + 0.2 * slap, -0.44], joy),
		lFace: [0, -1, -0.2],
		say: { mouth: 0.1 + 0.85 * joy, lids: 0.62 * joy }
	});
}
/** Both palms on the boards in time, so that the glasses hop. */
export function slap(p: number): Key {
	const [a, b] = [Math.max(wave(p, 2), 0), Math.max(wave(p, 2, 0.5), 0)];
	return key(FOLDED, {
		...{ chest: [-0.16 + 0.02 * wave(p, 4), 0.05 * wave(p, 2), 0.05 * wave(p, 2)] },
		head: [0.12 + 0.06 * wave(p, 4), 0.2 * wave(p, 1), 0],
		...{ r: [0.12, 0.81 + 0.17 * a, -0.4], l: [-0.14, 0.81 + 0.17 * b, -0.4] },
		...{ rFace: [0, -1, -0.1], lFace: [0, -1, -0.1] },
		say: { mouth: 0.55 }
	});
}
/** Fork to the plate and up again. */
export function eat(p: number): Key {
	const up = swell(p, 0.3, 0.45, 0.52, 0.66);
	const cut = 0.02 * wave(p, 8) * (1 - up) * swell(p, 0.66, 0.7, 0.9, 1);
	return key(FOLDED, {
		chest: [-0.3 - 0.05 * up, 0, 0],
		head: [-0.12 - 0.02 * up, 0.12 * wave(p, 1), 0],
		r: mix([0.08, 0.86, -0.42 + cut], [0.05, 1.12, -0.36], up),
		l: [-0.1, 0.85, -0.42 - cut],
		...{ rFace: [-0.4, -0.8, 0], lFace: [0.4, -0.8, 0] },
		say: { mouth: 0.4 * up }
	});
}

/** A draught on one's own. The glass is heavy: the shoulder goes along, and it takes its time. */
export function drink(p: number): Key {
	const [low, deep] = [drinking(GRIP, sit, 0.25), drinking(GRIP, sit, 1)];
	const lift = key(GRIP, {
		...{ chest: [-0.12, 0.05, 0], held: 1, r: [0.22, 1.02, -0.42] },
		say: { table: 0, mouth: 0.1 }
	});
	const ah = key(GRIP, { chest: [-0.12, 0, 0], head: [0.16, 0, 0], say: { mouth: 0.4 } });
	const down = key(GRIP, { held: 1 });
	return through(
		[
			...([
				[0, GRIP],
				[0.14, down],
				[0.26, lift],
				[0.38, low]
			] as const),
			...([
				[0.48, deep],
				[0.66, deep],
				[0.74, low],
				[0.88, down],
				[0.93, ah]
			] as const),
			[1, GRIP]
		],
		p
	);
}

/** The glass over the middle of the table, where the others' are: a hand's breadth before, at the
 * point where they meet, and the hop back a heavy glass makes. */
export const OVER = (back: number, up = 0): Key =>
	key(GRIP, {
		...{ chest: [-0.34, 0, 0.02], head: [0.3, 0, 0], held: 1 },
		...{ handle: [0.8, 0, 0.6], rFace: [-0.8, 0, -0.6], rElbow: [0.8, -0.75, 0.1] },
		r: [0.066 * 0.8, MEET.y + 0.05 + up, MEET.z + 0.066 * 0.6 + back],
		...{ l: [-0.1, 0.81, -0.4], lFace: [0, -1, -0.2] },
		say: { table: 0, meet: 1, mouth: 0.5 }
	});

/** The table drinks together: up with the whole arm, a clink, a look, a long draught, down. */
export function toast(p: number): Key {
	const down = key(GRIP, { held: 1 });
	const rise = key(OVER(0.16, -0.04), { chest: [-0.2, 0, 0], say: { meet: 0.35, mouth: 0.6 } });
	const [low, deep] = [drinking(GRIP, sit, 0.25), drinking(GRIP, sit, 1)];
	return through(
		[
			...([
				[0, GRIP],
				[0.07, down],
				[0.19, rise],
				[0.24, OVER(0.07)],
				[0.275, OVER(0)]
			] as const),
			...([
				[0.3, OVER(0.035, 0.01)],
				[0.33, OVER(0)],
				[0.38, OVER(0.05)]
			] as const),
			...([
				[0.49, low],
				[0.56, deep],
				[0.72, deep],
				[0.78, low],
				[0.9, down]
			] as const),
			[1, key(GRIP, { head: [0.14, 0, 0], say: { mouth: 0.35 } })]
		],
		p
	);
}

/** The band has given the sign: every glass in the hall as high as an arm goes, and one sings. */
export function raise(p: number): Key {
	const up = swell(p, 0, 0.14, 0.9, 1.4);
	const high = key(GRIP, {
		...{ chest: [-0.04, 0.06, -0.03], head: [0.24, 0, 0], held: 1, handle: [0.9, 0, 0.44] },
		...{ r: [0.27, 1.5 + 0.03 * wave(p, 4), -0.36], rFace: [-0.9, 0, -0.44] },
		...{ rElbow: [0.8, -0.6, -0.3], tip: 0.05 * wave(p, 2) },
		say: { table: 0, sway: 0.8, mouth: 0.45 + 0.35 * wave(p, 8) }
	});
	return through(
		[
			[0, key(GRIP, { held: 1 })],
			[1, high]
		],
		up
	);
}

/** Arms round the neighbours' shoulders, the whole row to the left and to the right. */
export function linked(p: number): Key {
	return key(FOLDED, {
		...{ chest: [-0.1, 0, 0], head: [0.14, 0.12 * wave(p, 1, 0.2), 0.07 * wave(p, 1)] },
		...{ r: [0.43, 1.06, 0.15], l: [-0.43, 1.06, 0.15] },
		...{ rFace: [0.1, -0.2, -1], lFace: [-0.1, -0.2, -1] },
		...{ rElbow: [0.1, -0.6, 0.8], lElbow: [-0.1, -0.6, 0.8] },
		say: { sway: 1, mouth: 0.45 + 0.35 * wave(p, 4) }
	});
}
export function clap(p: number): Key {
	const open = 0.5 + 0.5 * Math.cos(p * Math.PI * 4);
	return key(FOLDED, {
		...{ chest: [-0.1, 0.05 * wave(p, 1), 0], head: [0.14, 0.15 * wave(p, 1), 0.04] },
		...{ r: [0.02 + 0.15 * open, 1.14, -0.4], l: [-0.02 - 0.15 * open, 1.14, -0.4] },
		...{ rFace: [-1, 0, 0], lFace: [1, 0, 0] },
		say: { sway: 0.5, mouth: 0.5 }
	});
}
