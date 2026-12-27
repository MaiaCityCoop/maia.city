// What everyone wears and carries: from a person's seed and the season to colours and pieces.
import type { Person } from './crowd';
import type { Library } from './library';
import { armsOf, type Cut, type Legwear, legsOf, trunkOf } from './models/body';
import * as carry from './models/carry';
import { hairOf, headOf, type Hair } from './models/head';
import { shade } from './models/shade';
import { smallArms, smallHair, smallHead, smallLegs, smallTrunk } from './models/small';
import type { Shape } from './models/shape';
import { hold } from './motion/clips';
import { between, chance, pick, weigh } from './random';

type Season = 'spring' | 'summer' | 'autumn' | 'winter';

/** Every model three times in a row: for a few steps away, for a street's width, and beyond. */
export class Wardrobe {
	private ids = new Map<string, number>();
	constructor(private library: Library) {
		const all = (name: string, make: (fine: boolean) => Shape, small?: () => Shape) => {
			this.ids.set(name, library.add(make(true)));
			const plain = library.add(make(false));
			// What has no model of its own for the distance keeps the plain one.
			if (small) library.add(small());
			else library.pieces.push(library.pieces[plain]!);
		};
		for (const cut of ['jacket', 'shirt', 'coat', 'dress', 'puffer'] as Cut[])
			all(
				cut,
				(f) => trunkOf(cut, f),
				() => smallTrunk(cut)
			);
		for (const wear of ['trousers', 'shorts', 'tights', 'bare'] as Legwear[])
			all(
				wear,
				(f) => legsOf(wear, f),
				() => smallLegs(wear)
			);
		for (const cut of ['long', 'thick', 'short'] as const)
			all(
				cut,
				(f) => armsOf(cut, f),
				() => smallArms(cut)
			);
		all('head', headOf, smallHead);
		for (const h of ['short', 'long', 'bun', 'fringe', 'beanie', 'cap', 'hood', 'sunhat'] as Hair[])
			all(
				`hair-${h}`,
				(f) => hairOf(h, f),
				() => smallHair(h)
			);
		for (const [name, make] of Object.entries(carry)) all(name, make);
		for (const name of ['shade', 'shade-skirt'])
			this.ids.set(name, library.add(shade(name !== 'shade')));
	}
	/** The fine model's piece; the plain and the small one are the next two. */
	id(name: string): number {
		const id = this.ids.get(name);
		if (id === undefined) throw new Error(`nobody made a ${name}`);
		return id;
	}
	/** Pieces that throw no shadow of their own: a plain body does it for all of them. */
	small(): Uint8Array {
		const out = new Uint8Array(this.library.pieces.length);
		const whole = /^(dog|backpack|shopping|suitcase|pram|wheelchair|umbrella|hair-sunhat)$/;
		for (const [name, id] of this.ids) out[id] = whole.test(name) ? 0 : 1;
		return out;
	}
	get size(): number {
		return this.library.pieces.length;
	}
}

const SKIN = [0xf0cdb4, 0xe8bfa3, 0xe3b594, 0xd9a681, 0xc68e68, 0xa8714c, 0x7d5136, 0x553624];
const HAIR = [0x2a211b, 0x3b2a1e, 0x54392a, 0x6d4c33, 0x8a6843, 0xa98556, 0x18161a, 0x6e3820];
const GREY = [0x6f6c68, 0x8a8782, 0xa8a49d];
const DARK = [0x1d1f24, 0x22252d, 0x2a3040, 0x35373b, 0x26332c, 0x3d2b28, 0x1a1a1c];
const COATS = [...DARK, 0x8a6a45, 0xa08e72, 0x4a5340, 0x5b2630, 0x6f7278, 0x31465e, 0xb8ab95];
const PUFFERS = [...DARK, 0x6b2a2a, 0x3c5a49, 0x9aa1a8, 0x2f4d7a, 0xb0793a, 0xd0ccc4];
const TOPS = [
	0xe9e7e1, 0xdfe5ea, 0x9fb4c9, 0x22252d, 0x4b5158, 0xc9b49a, 0x7d8f7a, 0xa34a42, 0x355073,
	0xd9c26a, 0xc98f86, 0xf2f0ea, 0x6d7f93, 0x50614c
];
const SHIRTS = [0xe9e7e1, 0xdfe5ea, 0xf2f0ea, 0x9fb4c9, 0x22252d, 0x4b5158, 0x355073, 0x7d8f7a];
/** What shows where a jacket is open once it is cold: scarves and rollnecks. */
const WARM = [
	0xe6e1d6, 0x22252d, 0x5b2630, 0x4b5158, 0x31465e, 0x8b8a88, 0x7a5636, 0x1b1c20, 0xb0322b
];
const DRESSES = [
	0x2c3350, 0xa8433f, 0xe3dccd, 0x5d7a68, 0xc58a6a, 0x22252d, 0x8aa3bd, 0xd8a3a0, 0xb9a04e
];
const TROUSERS = [
	0x2b3546, 0x3a4a63, 0x566b88, 0x1f2126, 0x26282d, 0x8c7a5f, 0xb5a588, 0x4a4b4d, 0x7b8894, 0x39362f
];
const SHOES = [0x1b1a1a, 0x2c2420, 0x6b4a30, 0xd9d7d2, 0xe8e6e1, 0x3b3d42, 0x8b8a88];
const BAGS = [0x1c1c1f, 0x3a2a20, 0x7a5636, 0x2c3a4d, 0x4c5a45, 0x6b6e73, 0x8a2f2f, 0xb7a78a];
const BRIGHT = [
	0xb0322b, 0x1f3f73, 0x1b1c20, 0x1b1c20, 0x2c5c48, 0xc99a2e, 0x6e7378, 0xd8d3c8, 0x7a3f64, 0x23262e
];

export type Look = {
	/** Height as a share of 1.76 m, breadth, and the head's own share. */
	scale: number;
	girth: number;
	head: number;
	/** skin, hair, top, bottom, shoe, shirt, bag, accent. */
	colours: number[];
	pieces: string[];
	/** Rain from which this person's umbrella is up; above 1 it never is. */
	umbrella: number;
	right: number;
	left: number;
	/** The plain body that throws their shadow. */
	shade: 'shade' | 'shade-skirt' | null;
	/** Which far picture stands for them. */
	picture: string;
};

type Style = { cut: Cut; arms: string; legs: Legwear; hair: Hair };

function styleOf(season: Season, woman: boolean, r: (n: number) => number): Style {
	const hair = woman
		? weigh(
				[
					['long', 5],
					['fringe', 2],
					['bun', 2],
					['short', 1]
				] as const,
				r(10)
			)
		: weigh(
				[
					['short', 9],
					['cap', 0.8],
					['fringe', 0.4]
				] as const,
				r(10)
			);
	if (season === 'winter') {
		const cut = weigh(
			[
				['puffer', 4],
				['coat', 4],
				['jacket', 2]
			] as const,
			r(11)
		);
		const warm = weigh(
			[
				[hair, 5],
				['beanie', 4],
				['hood', 1.4]
			] as const,
			r(12)
		);
		return { cut, arms: 'thick', legs: 'trousers', hair: warm };
	}
	if (season === 'summer') {
		const shade = r(12) < 0.1 ? (woman ? 'sunhat' : 'cap') : hair;
		if (woman && r(11) < 0.36) return { cut: 'dress', arms: 'short', legs: 'bare', hair: shade };
		const legs = r(13) < (woman ? 0.3 : 0.42) ? 'shorts' : 'trousers';
		const long = r(14) < 0.16;
		return { cut: 'shirt', arms: long ? 'long' : 'short', legs, hair: shade };
	}
	if (woman && r(11) < 0.12) return { cut: 'dress', arms: 'long', legs: 'tights', hair };
	const cut = weigh(
		[
			['jacket', 5],
			['coat', season === 'autumn' ? 2.4 : 1.2],
			['shirt', 2],
			['puffer', season === 'autumn' ? 1.4 : 0.6]
		] as const,
		r(11)
	);
	return { cut, arms: cut === 'puffer' ? 'thick' : 'long', legs: 'trousers', hair };
}

const HEAVY: Record<Cut, readonly number[]> = {
	jacket: COATS,
	coat: COATS,
	puffer: PUFFERS,
	shirt: TOPS,
	dress: DRESSES
};

/** What goes along: bags, a phone, a case, a camera. */
function belongings(p: Person, r: (n: number) => number, look: Look): void {
	const add = (piece: string) => look.pieces.push(piece);
	if (p.arms) {
		const at = hold(p.arms);
		if (['push', 'wheels', 'photo', 'pockets'].includes(p.arms)) look.right = look.left = at;
		else if (p.arms === 'phone') look.right = at;
		else look.left = at;
	}
	if (p.arms === 'phone') add('phone');
	if (p.arms === 'photo') add(r(30) < 0.5 ? 'phone' : 'camera');
	if (p.seated || p.kind === 'pram' || p.kind === 'wheelchair') return;
	const bag = r(31);
	if (bag < 0.17) add('backpack');
	else if (bag < 0.42) add('satchel');
	if (p.arms || !p.loop) return;
	const what = r(32);
	if (what < (p.place === 'shop' ? 0.2 : 0.05)) {
		add('shopping');
		look.left = hold('carry');
	} else if (what > 0.965) {
		add('suitcase');
		look.left = hold('pull');
	} else if (what > 0.87) {
		add('phone');
		look.right = hold('phone');
	} else if (what > 0.74) look.right = look.left = hold('pockets');
}

function dogLook(r: (n: number) => number): Look {
	const coat = pick([0x2a211b, 0x8a6a45, 0xc7a473, 0x18161a, 0xd8d0c2, 0x5b4030], r(1));
	return {
		scale: between(0.5, 1.1, r(2)),
		girth: between(0.85, 1.15, r(3)),
		head: 1,
		colours: [coat, coat, coat, coat, coat, coat, coat, 0x7a2320],
		pieces: ['dog'],
		umbrella: 9,
		right: -1,
		left: -1,
		shade: null,
		picture: 'dog'
	};
}

export function lookOf(p: Person, season: Season): Look {
	const r = (n: number) => chance(p.seed, 40 + n);
	if (p.kind === 'dog') return dogLook(r);
	const woman = r(1) < 0.52;
	const child = p.kind === 'child';
	const style = styleOf(season, woman, r);
	if (child && style.cut === 'coat') style.cut = 'jacket';
	const age = r(2);
	const hair = pick(age > 0.87 && !child ? GREY : HAIR, r(3));
	const height = child
		? between(1.05, 1.5, r(4))
		: (woman ? 1.66 : 1.79) + (r(4) + r(5) - 1) * 0.13;
	const look: Look = {
		scale: height / 1.77,
		girth: (woman ? 0.92 : 1) * between(0.94, 1.14, r(6) ** 1.6) * (child ? 0.96 : 1),
		head: child ? between(1.3, 1.12, (height - 1.05) / 0.45) : woman ? 1.03 : 1,
		colours: [
			pick(SKIN, r(7) ** 1.7),
			hair,
			pick(HEAVY[style.cut], r(8)),
			style.legs === 'tights' ? pick(DARK, r(9)) : pick(TROUSERS, r(9)),
			pick(SHOES, r(16)),
			pick(season === 'winter' ? WARM : SHIRTS, r(17)),
			pick(BAGS, r(18)),
			pick(BRIGHT, r(19))
		],
		pieces: [style.cut, style.legs, style.arms, 'head', `hair-${style.hair}`],
		umbrella: child || p.seated ? 9 : 0.08 + r(20) * (p.kind === 'adult' ? 0.75 : 1.4),
		right: -1,
		left: -1,
		shade: style.cut === 'dress' || style.cut === 'coat' ? 'shade-skirt' : 'shade',
		picture: ''
	};
	if (p.kind === 'pram' || p.kind === 'wheelchair') look.pieces.push(p.kind);
	belongings(p, r, look);
	look.picture = pictureOf(p, style);
	return look;
}

function pictureOf(p: Person, style: Style): string {
	if (p.kind !== 'adult' && p.kind !== 'child') return p.kind;
	const light = style.cut === 'shirt' || style.cut === 'dress';
	if (p.seated) return light ? 'sitLight' : 'sitWarm';
	if (!p.loop) return light ? 'talkLight' : 'talkWarm';
	if (style.cut === 'dress') return 'dress';
	if (light) return style.legs === 'shorts' ? 'shorts' : 'shirt';
	if (style.cut === 'coat') return 'coat';
	return style.cut === 'puffer' ? 'puffer' : 'jacket';
}
