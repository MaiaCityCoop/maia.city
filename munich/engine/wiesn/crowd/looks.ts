// Who comes in what: more than one in three in dirndl or leather breeches, the rest as the city
// dresses in September. Colours are those of cloth and leather, never loud.
import type { Season } from '../../../film/types';
import type { Person } from '../../people/crowd';
import { chance, pick } from '../../people/random';
import { type Look, lookOf } from '../../people/wardrobe';

const BODICE = [0x2a3b2c, 0x5a1a22, 0x1f2a44, 0x2a2426, 0x3f2a4a, 0x7a2f3c, 0x2f4a55, 0x6b5a3a];
const SKIRT = [
	0x3c5a42, 0x7a2430, 0x2c4470, 0x35302f, 0x6a3f62, 0xa8505e, 0x4a7482, 0x8a7a50, 0x9fb0bd
];
const APRON = [0xe6dfd2, 0xc98a94, 0x9db4c9, 0xb9a45c, 0x7a2430, 0xd8c9e0, 0x6f8f72, 0xc9c2b4];
const LEATHER = [0x4a3422, 0x5c4028, 0x3a2a1c, 0x6e4f30, 0x54452f, 0x2f2620];
const CHECKS = [0xb03038, 0x3a5f94, 0x4a7050, 0xb03038, 0x6d3040, 0x5f7fae, 0xdedad0];
const WOOL = [0xd8d2c0, 0xb9b4a4, 0x8f9488, 0xc9c0a8];
const FELT = [0x3a4a34, 0x55524a, 0x2f2d2a, 0x6b5f4c];
const SHOE = [0x2a1d14, 0x3f2a1a, 0x1a1614];

/** One in how many wears what belongs to the fair. */
export const TRACHT = 0.42;

/** Share of the others who keep a jacket or a coat on when it is dry and mild. */
const COATED = 0.16;

export function festive(p: Person, season: Season, warm = true): Look {
	const light = season === 'autumn' && warm && chance(p.seed, 98) > COATED;
	const look = lookOf(p, light ? 'summer' : season);
	if ((p.kind !== 'adult' && p.kind !== 'child') || chance(p.seed, 90) > TRACHT) {
		// Far off, the picture of somebody in shorts is the one in leather breeches (clothes.ts).
		if (look.picture === 'shorts') look.picture = 'shirt';
		return look;
	}
	const own = <T>(list: readonly T[], n: number): T => pick(list, chance(p.seed, n));
	const kept = look.pieces.filter((x) => /^(head|hair-|glasses|phone|camera|satchel)/.test(x));
	const [skin, hair] = look.colours as [number, number];
	if (look.woman) {
		const down = kept.map((x) => (/hair-(cap|beanie|hood|sunhat)/.test(x) ? 'hair-bun' : x));
		look.pieces = ['dirndl', 'bare', 'blouse', ...down];
		look.colours = [
			skin,
			hair,
			own(BODICE, 91),
			own(SKIRT, 92),
			own(SHOE, 93),
			0xece8dd,
			look.colours[6]!,
			own(APRON, 94)
		];
		look.shade = 'shade-skirt';
		look.picture = p.seated ? 'sitLight' : p.loop ? 'dress' : 'talkLight';
		return look;
	}
	const covered = chance(p.seed, 95) < 0.3;
	const head = kept.map((x) => (covered && x.startsWith('hair-') ? 'hat' : x));
	const cool = chance(p.seed, 96) < 0.45;
	look.pieces = ['braces', 'breeches', cool ? 'checked' : 'rolled', ...head];
	look.colours = [
		skin,
		hair,
		own(CHECKS, 91),
		own(LEATHER, 92),
		own(SHOE, 93),
		0xe9e5da,
		own(WOOL, 97),
		own(FELT, 94)
	];
	look.shade = 'shade';
	look.picture = p.seated ? 'sitLight' : p.loop ? 'shorts' : 'talkLight';
	return look;
}
