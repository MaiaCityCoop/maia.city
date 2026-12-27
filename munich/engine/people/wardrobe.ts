// What everyone wears and carries: from a person's seed and the season to colours and pieces.
import type { Build } from './build';
import * as dye from './colours';
import type { Person } from './crowd';
import type { Library } from './library';
import type { Cut, Legwear } from './models/body';
import { FACES_OF, type Hair } from './models/head';
import { SHORT_OF } from './models/styles';
import { hold } from './motion/clips';
import { MODELS, type Model } from './pieces';
import { between, chance, pick, weigh } from './random';

type Season = 'spring' | 'summer' | 'autumn' | 'winter';

/**
 * Every model three times in a row: for a few steps away, for a street's width, and beyond. Those
 * one may stand right before have a fourth, which `closest` finds.
 */
export class Wardrobe {
	private ids = new Map<string, number>();
	private near = new Map<number, number>();
	constructor(private library: Library) {
		for (const model of MODELS) this.add(model);
	}
	private add({ name, make, small, closest }: Model): void {
		const { library } = this;
		const fine = library.add(make(true));
		this.ids.set(name, fine);
		const plain = library.add(make(false));
		// What has no model of its own for the distance keeps the plain one.
		if (small) library.add(small());
		else library.pieces.push(library.pieces[plain]!);
		if (closest) this.near.set(fine, library.add(make('closest')));
	}
	/** The fine model's piece; the plain and the small one are the next two. */
	id(name: string): number {
		const id = this.ids.get(name);
		if (id === undefined) throw new Error(`nobody made a ${name}`);
		return id;
	}
	/** The piece as this one person wears it: their own face, their hair, a woman's cut. */
	worn(look: Look, name: string): number {
		const own =
			name === 'head'
				? `head-${look.face ?? 0}`
				: name.startsWith('hair-')
					? `${name}-${look.style ?? 0}`
					: look.woman
						? `${name}-w`
						: name;
		return this.ids.get(own) ?? this.id(name);
	}
	/** Per piece the one for whoever stands within arm's reach, or 0. */
	closest(): Uint16Array {
		const out = new Uint16Array(this.library.pieces.length);
		for (const [fine, near] of this.near) out[fine] = near;
		return out;
	}
	/** Pieces that throw no shadow of their own: a plain body does it for all of them. */
	small(): Uint8Array {
		const out = new Uint8Array(this.library.pieces.length);
		const whole =
			/^(dog|backpack|backpack-w|shopping|suitcase|pram|wheelchair|umbrella|hair-sunhat.*)$/;
		for (const [name, id] of this.ids) out[id] = whole.test(name) ? 0 : 1;
		return out;
	}
	get size(): number {
		return this.library.pieces.length;
	}
}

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
	/** Shoulders, belly and stoop; which face, which way of doing their hair, a woman's cuts. */
	build?: Build;
	face?: number;
	style?: number;
	woman?: boolean;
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
		const shade = r(12) < 0.08 ? (woman ? 'sunhat' : 'cap') : hair;
		if (r(11) > 0.93) return { cut: 'jacket', arms: 'long', legs: 'trousers', hair: shade };
		if (woman && r(11) < 0.27) return { cut: 'dress', arms: 'short', legs: 'bare', hair: shade };
		const legs = r(13) < (woman ? 0.2 : 0.36) ? 'shorts' : 'trousers';
		const long = r(14) < 0.2;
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

const HEAVY = {
	jacket: dye.COATS,
	coat: dye.COATS,
	puffer: dye.PUFFERS,
	shirt: dye.TOPS,
	dress: dye.DRESSES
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

/** Height, breadth and what the years do to a body. */
function bodyOf(r: (n: number) => number, woman: boolean, child: boolean, age: number) {
	const old = age > 0.84 && !child;
	const middle = age > 0.45 && !child;
	const height = child
		? between(1.02, 1.5, r(4))
		: (woman ? 1.665 : 1.795) + (r(4) + r(5) - 1) * 0.125 - (old ? 0.03 : 0);
	const heavy = r(6) ** (middle ? 1.1 : 2.2);
	const build: Build = child
		? { shoulders: -2, belly: 1, stoop: 0 }
		: {
				shoulders: woman ? between(-3, 0, r(21)) : between(-1, 2.4, r(21)),
				belly: heavy * (woman ? 3.4 : 6.5) * (middle ? 1 : 0.6),
				stoop: old ? between(1.5, 5, r(22)) : between(0, 1.6, r(22))
			};
	const girth = child ? 0.98 : woman ? between(0.93, 1.17, heavy) : between(0.94, 1.16, heavy);
	const head = child ? between(1.32, 1.12, (height - 1.02) / 0.48) : between(0.98, 1.04, r(23));
	return { height, build, girth, head, old };
}

export function lookOf(p: Person, season: Season): Look {
	const r = (n: number) => chance(p.seed, 40 + n);
	if (p.kind === 'dog') return dogLook(r);
	const woman = r(1) < 0.52;
	const child = p.kind === 'child';
	const clothes = styleOf(season, woman, r);
	if (child && clothes.cut === 'coat') clothes.cut = 'jacket';
	if (child && clothes.cut === 'dress' && r(24) < 0.5) clothes.cut = 'shirt';
	const { height, build, girth, head, old } = bodyOf(r, woman, child, r(2));
	const skin = dye.skinOf(p.seed, 47);
	const dark = (skin >> 8) % 256 < 120;
	const [short, faces] = child
		? [SHORT_OF.child, FACES_OF.child]
		: woman
			? [SHORT_OF.woman, old ? FACES_OF.oldWoman : FACES_OF.woman]
			: old
				? [SHORT_OF.oldMan, FACES_OF.oldMan]
				: [SHORT_OF.man, FACES_OF.man];
	const top = dye.dyed(HEAVY[clothes.cut], p.seed, 48);
	const look: Look = {
		...{ scale: height / 1.77, girth, head, build, woman: woman && !child },
		face: pick<number>(faces, r(25)),
		style: clothes.hair === 'short' ? pick<number>(short, r(26)) : Math.floor(r(26) * 4),
		colours: [
			skin,
			dye.hairColour(p.seed, 43, old || (!child && r(2) > 0.72 && r(27) < 0.4), dark),
			top,
			dye.dyed(clothes.legs === 'tights' ? dye.PUFFERS : dye.TROUSERS, p.seed, 49),
			dye.dyed(dye.SHOES, p.seed, 56),
			dye.dyed(season === 'winter' ? dye.WARM : dye.SHIRTS, p.seed, 57),
			dye.dyed(dye.BAGS, p.seed, 58),
			dye.dyed(dye.EXTRAS, p.seed, 59)
		],
		pieces: [clothes.cut, clothes.legs, clothes.arms, 'head', `hair-${clothes.hair}`],
		umbrella: child || p.seated ? 9 : 0.08 + r(20) * (p.kind === 'adult' ? 0.75 : 1.4),
		right: -1,
		left: -1,
		shade: clothes.cut === 'dress' || clothes.cut === 'coat' ? 'shade-skirt' : 'shade',
		picture: ''
	};
	const sees = r(28);
	if (!child && sees < (season === 'summer' ? 0.2 : 0.06)) look.pieces.push('sunglasses');
	else if (!child && sees > (old ? 0.45 : 0.78)) look.pieces.push('glasses');
	if (p.kind === 'pram' || p.kind === 'wheelchair') look.pieces.push(p.kind);
	belongings(p, r, look);
	look.picture = pictureOf(p, clothes);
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
