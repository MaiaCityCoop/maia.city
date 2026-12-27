// How tall, how heavy and how bent somebody is, from their seed, sex and age. The measured body has
// a spread of its own: its mean is slimmer than a street, and what it puts on sits where it does.
import { type Build, HEAVIER } from './build';
import { HEADS, isMeasured, type Kind } from './measured';
import { facesOf } from './models/head';
import { between } from './random';

/** 0 to 1, as the wardrobe draws them: always the same for one person and one number. */
type Draw = (n: number) => number;
export type Figure = {
	/** Metres in shoes. */
	height: number;
	build: Build;
	girth: number;
	/** The head's own share: small people and children have the larger ones. */
	head: number;
	old: boolean;
	/** Which heads of the library are of this sex and age. */
	faces: readonly number[];
};

/** The measured heads of one kind, as the wardrobe numbers them. */
const headsOf = (kind: Kind) => HEADS.flatMap((head, i) => (head.kind === kind ? [i] : []));

/** Near 0 for most, seldom beyond 2 on either side. */
const bell = (r: Draw, n: number) => (r(n) + r(n + 100) + r(n + 200) - 1.5) * 2;

function grown(r: Draw, woman: boolean, child: boolean, age: number): Figure {
	const old = age > 0.84 && !child;
	const middle = age > 0.45 && !child;
	const height = child
		? between(1.02, 1.5, r(4))
		: (woman ? 1.665 : 1.795) + (r(4) + r(5) - 1) * 0.125 - (old ? 0.03 : 0);
	const heavy = r(6) ** (middle ? 1.1 : 2.2);
	const build: Build = child
		? { shoulders: -2, belly: 1, stoop: 0 }
		: {
				shoulders: woman ? between(-3, -0.8, r(21)) : between(-1, 2.4, r(21)),
				belly: heavy * (woman ? 3.4 : 6.5) * (middle ? 1 : 0.6),
				stoop: old ? between(1.5, 5, r(22)) : between(0, 1.6, r(22))
			};
	const girth = child ? 0.98 : woman ? between(0.93, 1.17, heavy) : between(0.94, 1.16, heavy);
	const head = child ? between(1.32, 1.12, (height - 1.02) / 0.48) : between(0.98, 1.04, r(23));
	const who = child ? 'child' : woman ? (old ? 'oldWoman' : 'woman') : old ? 'oldMan' : 'man';
	return { height, build, girth, head, old, faces: facesOf(who) };
}

/** Boys and girls grow some six centimetres a year between 4 and 12. */
const childAge = (height: number) => 4 + (height - 1.02) / 0.06;

/**
 * Metres an arm that hangs has to keep off, so that the hand lies beside the thigh and not in it:
 * the hips of this body with what they wear, less the room that is there anyway.
 */
function clearOf(woman: boolean, weight: number, hips: number): number {
	const wide = (woman ? 0.182 : 0.155) + 0.0135 * weight + 0.0085 * hips;
	return Math.max(wide - 0.168 - 0.0084 * weight, 0) / 0.007;
}

function child(r: Draw, girl: boolean): Figure {
	const height = between(1.02, 1.5, r(4));
	const years = childAge(height);
	const weight = 0.2 + 0.45 * bell(r, 6);
	// Small children stand with their belly ahead; it goes as they grow.
	const belly = Math.max(between(2.6, 0.6, (years - 4) / 8) + 0.5 * bell(r, 7), 0);
	return {
		...{ height, old: false, girth: 1 + HEAVIER * weight },
		faces: headsOf(`${girl ? 'girl' : 'boy'}-${years < 8.5 ? 6 : 11}`),
		build: { shoulders: -2.4, belly, stoop: 0, hips: -1, clear: clearOf(false, weight, -1) },
		head: between(1.31, 1.12, (height - 1.02) / 0.48)
	};
}

/**
 * Grown people. Weight is a share of the mode of that name, whose mean is a slim body: at 1 a man
 * has 80 cm round the waist, at 3 about a metre. Years add to it, and to the belly of men and the
 * hips of women; the old lose a few centimetres and bend.
 */
function measured(r: Draw, woman: boolean, age: number): Figure {
	const old = age > 0.84;
	// 0 at twenty, 1 at seventy.
	const late = Math.min(age / 0.84, 1);
	const own = bell(r, 6);
	const weight = Math.min(
		Math.max((woman ? 0.7 : 0.9) + 1.2 * late + own * (0.75 + 0.35 * late), -0.8),
		3.9
	);
	const round = woman ? 0.45 : 0.95;
	const belly = Math.max(round * (weight - 0.8) * (0.55 + 0.9 * late) + 0.8 * bell(r, 7), 0);
	const hips = (woman ? 0.3 + 0.5 * late : -0.2) + bell(r, 8);
	const mean = (woman ? 1.675 : 1.81) - 0.03 * late - (old ? 0.02 : 0);
	const height = Math.min(Math.max(mean + bell(r, 4) * (woman ? 0.06 : 0.065), 1.52), 1.94);
	const build: Build = {
		shoulders: (woman ? -2 : -0.3) + 0.9 * bell(r, 21),
		belly,
		stoop: old ? between(1.5, 5.4, r(22)) : between(0, 1 + 1.6 * late, r(22)),
		hips,
		clear: clearOf(woman, weight, hips)
	};
	const sex = woman ? 'woman' : 'man';
	return {
		...{ height, build, old, girth: 1 + HEAVIER * weight },
		faces: headsOf(old ? `${sex}-old` : age > 0.45 ? `${sex}-middle` : sex),
		// Heads differ less than bodies do, so small people have the larger share.
		head: (1.74 / height) ** 0.45 * between(0.975, 1.025, r(23)) * (woman ? 0.985 : 1.01)
	};
}

export function figureOf(
	r: Draw,
	woman: boolean,
	isChild: boolean,
	age: number,
	real = isMeasured()
): Figure {
	if (!real) return grown(r, woman, isChild, age);
	return isChild ? child(r, woman) : measured(r, woman, age);
}
