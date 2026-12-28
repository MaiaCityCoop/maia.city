// What everyone wears and carries: from a person's seed and the season to colours and pieces.
import type { Build } from './build';
import * as dye from './colours';
import type { Person } from './crowd';
import { figureOf } from './figure';
import type { Library } from './library';
import type { Cut, Fit, Legwear, Sleeves, Worn } from './models/body';
import type { Hair } from './models/head';
import { beardPiece, fairer, hairFor, isMeasured } from './measured';
import { type Dressed, dressed } from './measured/who-wears';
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
		const own = ownPiece(look, name);
		return this.ids.get(own) ?? this.id(name);
	}
	/** The piece in a woman's cut, where there is one. */
	womans(name: string): number {
		return this.ids.get(`${name}-w`) ?? this.id(name);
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
		const whole = /^(dog|backpack.*|shopping|suitcase|pram|wheelchair|umbrella)$/;
		for (const [name, id] of this.ids) out[id] = whole.test(name) ? 0 : 1;
		return out;
	}
	get size(): number {
		return this.library.pieces.length;
	}
}

/** What a strap lies on, as a name's ending. A pullover is as thick as an open jacket. */
const under = ({ pieces, worn }: Look) =>
	pieces.includes('puffer')
		? '-padded'
		: /jacket|coat/.test(pieces.join()) || worn === 'knit' || worn === 'hood'
			? '-over'
			: '';

/** The name of the piece this one person wears. */
export function ownPiece(look: Look, name: string): string {
	if (name === 'head') return `head-${look.face ?? 0}`;
	if (name.startsWith('hair-')) return `${name}-${look.style ?? 0}`;
	const strapped = name === 'backpack' || name === 'satchel';
	const over = name === 'jacket' || name === 'coat' ? look.over : '';
	const cut = name === 'shirt' ? look.worn : name === 'trousers' ? look.fit : over;
	return name + (cut ? `-${cut}` : '') + (strapped ? under(look) : '') + (look.woman ? '-w' : '');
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
	/** A collar or a shirt in the trousers; trousers cut close or wide. */
	worn?: Worn;
	fit?: Fit;
	/** Only on the measured body: a jacket with lapels, or one or a coat with a hood. */
	over?: Worn;
	/** Said only in winter: whether they wear gloves. */
	gloves?: boolean;
	/** Thin, gone or clipped hair, by the numbers of measured/hair-more.ts; 0 or nothing: none of it. */
	thin?: number;
};

/** What hangs over both legs and throws one shadow. */
const SKIRTED = new Set<Cut>(['dress', 'midi', 'coat']);
type Style = { cut: Cut; arms: Sleeves; legs: Legwear; hair: Hair };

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
		const sleeves = r(14) < 0.2 ? 'long' : woman && r(14) > 0.62 ? 'none' : 'short';
		const cut = !woman || r(11) > 0.3 ? 'shirt' : r(11) < 0.11 ? 'midi' : 'dress';
		if (cut !== 'shirt') return { cut, arms: sleeves, legs: 'bare', hair: shade };
		const at = r(13);
		const lower = at < 0.17 ? 'shorts' : at < 0.33 ? 'skirt' : at < 0.62 ? 'cropped' : 'trousers';
		const legs = woman ? lower : at < 0.36 ? 'shorts' : 'trousers';
		return { cut, arms: sleeves, legs, hair: shade };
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
	dress: dye.DRESSES,
	midi: dye.DRESSES
};

/** Holds that take both arms. */
const BOTH = new Set(['push', 'wheels', 'photo', 'pockets', 'folded', 'behind']);

/** What goes along: bags, a phone, a case, a camera. */
function belongings(p: Person, r: (n: number) => number, look: Look): void {
	const add = (piece: string) => look.pieces.push(piece);
	if (p.arms === 'handRight') look.right = hold('hand');
	else if (p.arms === 'handLeft') look.left = hold('hand');
	else if (p.arms) {
		const at = hold(p.arms);
		if (BOTH.has(p.arms)) look.right = look.left = at;
		else if (p.arms === 'phone') look.right = at;
		else look.left = at;
	}
	if (p.arms === 'phone') add('phone');
	if (p.arms === 'photo') add(r(30) < 0.5 ? 'phone' : 'camera');
	if (p.seated || p.kind === 'pram' || p.kind === 'wheelchair') return;
	const bag = r(31);
	if (bag < 0.17) add('backpack');
	else if (bag < 0.42) add('satchel');
	// In the cold whoever stands about has their hands in their pockets.
	if (p.doing === 'stand' && !p.loop && !p.arms && look.gloves !== undefined && r(32) < 0.45)
		look.right = look.left = hold('pockets');
	if (p.arms || !p.loop) return;
	const what = r(32);
	if (what < (p.place === 'shop' ? 0.26 : 0.07)) {
		add('shopping');
		look.colours[7] = dye.dyed(dye.PAPER, p.seed, 59);
		look.left = hold('carry');
	} else if (what > 0.965) {
		add('suitcase');
		look.left = hold('pull');
	} else if (what > 0.87) {
		add('phone');
		look.right = hold('phone');
	} else if (bag < 0.42 && r(33) < 0.36) {
		// A hand at the strap of the bag, or both at those of a backpack.
		look.right = hold('strap');
		if (bag < 0.17 && r(33) < 0.2) look.left = look.right;
	} else if (what > 0.87 - (look.gloves === undefined ? 0.2 : 0.46))
		look.right = look.left = hold('pockets');
	// Not everybody swings their arms, and few swing both alike.
	const calm = r(34);
	if (look.left < 0 && calm < 0.62) look.left = hold('calm');
	if (look.right < 0 && (calm < 0.42 || calm > 0.85)) look.right = hold('calm');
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

/** Children wear the plainer ones of these. */
function grownDown(clothes: Style, chance: number): void {
	if (clothes.cut === 'midi' || (clothes.cut === 'dress' && chance < 0.5)) clothes.cut = 'shirt';
	if (clothes.legs === 'skirt' || (clothes.legs === 'bare' && clothes.cut === 'shirt'))
		clothes.legs = 'shorts';
	if (clothes.legs === 'cropped') clothes.legs = 'trousers';
	if (clothes.arms === 'none') clothes.arms = 'short';
}

/** Which shirt and which trousers: collars, shirts in the belt, slim jeans, wide linen. */
function cutsOf(clothes: Style, woman: boolean, child: boolean, r: (n: number) => number) {
	const [a, b] = [r(41), r(42)];
	const bare = clothes.arms === 'none';
	const collar = child ? 0.1 : bare ? 0 : woman ? 0.16 : clothes.arms === 'long' ? 0.5 : 0.34;
	const inBelt = child || clothes.legs === 'shorts' ? 0 : woman ? 0.24 : 0.13;
	const worn: Worn = a < collar ? 'collar' : a > 1 - inBelt ? 'tucked' : '';
	const slim = child ? 0.25 : woman ? 0.52 : 0.42;
	const fit: Fit = b < slim ? 'slim' : b > (woman ? 0.8 : 0.9) ? 'wide' : '';
	return { worn: clothes.cut === 'shirt' ? worn : ('' as Worn), fit };
}

/** Cut to measure, the sleeve of a coat is as wide as the hole it is sewn into. */
const sleevesOf = ({ cut, arms }: Style): Sleeves =>
	isMeasured() && (cut === 'jacket' || cut === 'coat') ? 'thick' : arms;

const legDyes = (legs: Legwear, season: Season) =>
	legs === 'tights' ? dye.TIGHTS : season === 'summer' ? dye.LIGHT_TROUSERS : dye.TROUSERS;

export function lookOf(p: Person, season: Season): Look {
	const r = (n: number) => chance(p.seed, 40 + n);
	if (p.kind === 'dog') return dogLook(r);
	const woman = r(1) < 0.52;
	const child = p.kind === 'child';
	const clothes = styleOf(season, woman, r);
	if (child && clothes.cut === 'coat') clothes.cut = 'jacket';
	if (child) grownDown(clothes, r(24));
	// On an open bench the back of a skirt would hang through the seat; at a table nobody sees it.
	if (p.seated && p.doing !== 'dine') {
		if (clothes.cut === 'dress' || clothes.cut === 'midi') clothes.cut = 'shirt';
		if (clothes.legs === 'bare' || clothes.legs === 'skirt')
			clothes.legs = child ? 'shorts' : 'cropped';
	}
	const { height, build, girth, head, old, faces } = figureOf(r, woman, child, r(2));
	const skin = dye.skinOf(p.seed, 47, season === 'summer' ? 0.6 * r(67) : 0);
	const dark = (dye.skinOf(p.seed, 47) >> 8) % 256 < 126;
	const short = SHORT_OF[child ? 'child' : woman ? 'woman' : old ? 'oldMan' : 'man'];
	const cuts: Partial<Dressed> = isMeasured()
		? dressed(clothes, { woman, child, old }, r(41), r(42))
		: cutsOf(clothes, woman, child, r);
	if (cuts.legs) clothes.legs = cuts.legs;
	const tops =
		season === 'summer' && clothes.cut === 'shirt' ? dye.SUMMER_TOPS : HEAVY[clothes.cut];
	const top = dye.dyed(cuts.dyes ?? tops, p.seed, 48);
	const hue = dye.hairColour(p.seed, 43, old || (!child && r(2) > 0.72 && r(27) < 0.4), dark);
	const own = isMeasured()
		? hairFor(
				clothes.hair,
				{ woman, child, age: r(2), dark, padded: clothes.cut === 'puffer' },
				r(26),
				r(29)
			)
		: {
				hair: clothes.hair,
				style: clothes.hair === 'short' ? pick<number>(short, r(26)) : Math.floor(r(26) * 4)
			};
	const look: Look = {
		...{ scale: height / 1.77, girth, head, build, woman: woman && !child },
		face: pick<number>(faces, r(25)),
		style: own.style,
		...('thin' in own && own.thin ? { thin: own.thin } : {}),
		colours: [
			skin,
			isMeasured() && child && !dark ? fairer(hue, 0.55 * r(27)) : hue,
			top,
			dye.dyed(legDyes(clothes.legs, season), p.seed, 49),
			dye.dyed(dye.SHOES, p.seed, 56),
			dye.dyed(season === 'winter' ? dye.WARM : dye.SHIRTS, p.seed, 57),
			dye.dyed(dye.BAGS, p.seed, 58),
			dye.dyed(dye.EXTRAS, p.seed, 59)
		],
		...{ worn: cuts.worn, fit: cuts.fit, over: cuts.over },
		pieces: [clothes.cut, clothes.legs, sleevesOf(clothes), 'head', `hair-${own.hair}`],
		umbrella: child || p.seated ? 9 : 0.08 + r(20) * (p.kind === 'adult' ? 0.75 : 1.4),
		right: -1,
		left: -1,
		shade: SKIRTED.has(clothes.cut) || clothes.legs === 'skirt' ? 'shade-skirt' : 'shade',
		picture: '',
		...(season === 'winter' && { gloves: r(36) < 0.7 })
	};
	// A beard is a piece of its own; its place in the numbers is that of the shader's vSeed.
	const beard = isMeasured() && !woman && !child && beardPiece(look.face!, chance(p.seed, 30));
	if (beard) look.pieces.push(beard);
	const sees = r(28);
	if (!child && sees < (season === 'summer' ? 0.2 : 0.06)) look.pieces.push('sunglasses');
	else if (!child && sees > (old ? 0.45 : 0.83)) look.pieces.push('glasses');
	if (p.kind === 'pram' || p.kind === 'wheelchair') look.pieces.push(p.kind);
	belongings(p, r, look);
	look.picture = pictureOf(p, clothes, own.hair, child);
	return look;
}

/** Hair to the shoulders or short, trousers or bare legs: what one still sees of somebody at 50 m. */
function pictureOf(p: Person, style: Style, hair: Hair, child: boolean): string {
	if (p.kind !== 'adult' && p.kind !== 'child') return p.kind;
	const gown = style.cut === 'dress' || style.cut === 'midi';
	const light = style.cut === 'shirt' || gown;
	const long = hair === 'long' || hair === 'fringe';
	if (p.seated) return light ? 'sitLight' : 'sitWarm';
	if (!p.loop) return light ? (long ? 'talkLight' : 'talkLightMan') : 'talkWarm';
	if (gown) return 'dress';
	const knees = style.legs === 'shorts' || style.legs === 'skirt';
	if (light && knees) return long ? 'shortsWoman' : 'shorts';
	if (child) return 'child';
	if (light) return long ? 'shirt' : 'shirtMan';
	if (style.cut === 'coat') return 'coat';
	return style.cut === 'puffer' ? 'puffer' : long ? 'jacketWoman' : 'jacket';
}
