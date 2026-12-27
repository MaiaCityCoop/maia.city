// What people wear to a derby: the city's own clothes of the season, half of them in the colours of
// their side, scarves and hats, hoods and thin plastic capes when it rains. No crest and no
// lettering anywhere.
import { ORDINARY, packed, PLAIN } from '../../people/build';
import type { Season } from '../../../film/types';
import { someone } from '../../people/crowd';
import { dyed } from '../../people/colours';
import { chance } from '../../people/random';
import { type Look, lookOf } from '../../people/wardrobe';
import { SHIRTS } from '../plan/things';
import { clip } from './clips';
import { KIT, WEARS } from './fan.glsl';
import type { FanAt } from './folk';

type Dyes = readonly (readonly [number, number])[];
const BLUE: Dyes = [
	[SHIRTS.home.shirt, 8],
	[0x8fbfe6, 4],
	[0x6aa3d6, 4],
	[0xdfe2e4, 5],
	[0xc9cfd4, 2],
	[0x24385c, 4],
	[0x3a5f8f, 2],
	[0x1d1f24, 4]
];
const RED: Dyes = [
	[SHIRTS.guest.shirt, 12],
	[0xa9182c, 6],
	[0xd23a3f, 3],
	[0xe6e4df, 4],
	[0x1c1d20, 3]
];
const SCARVES: readonly Dyes[] = [
	[
		[0x74ade0, 10],
		[0x8cc0ea, 5],
		[0x5a94cc, 4]
	],
	[
		[0xc0132b, 9],
		[0xa81226, 4]
	]
];
const DARK: Dyes = [
	[0x1d1f24, 4],
	[0x33363c, 3],
	[0x4a4f45, 1],
	[0x6b6f75, 2]
];
const CAPES: Dyes = [
	[0xb9c4cc, 5],
	[0xa9bfd2, 4],
	[0xc9cbc6, 2],
	[0x5f86ad, 1]
];

/** Share of either side's people who wear its colours on their body, by the season. */
const DYED: Record<Season, number> = { summer: 0.72, spring: 0.52, autumn: 0.48, winter: 0.36 };
const WRAPPED: Record<Season, number> = { summer: 0.2, spring: 0.5, autumn: 0.55, winter: 0.68 };

export type Dressed = { look: Look; kit: number; wears: number };

/** What one of them wears on such a day. `wet` is a day with rain. */
export function dressed(f: FanAt, season: Season, wet: boolean): Dressed {
	const r = (n: number) => chance(f.seed, 200 + n);
	const kind = f.job === 'fan' && f.seat && r(1) < 0.07 ? 'child' : 'adult';
	const person = someone(f.seed, { kind, seated: true, doing: 'sit' });
	const look = lookOf(person, season);
	const mine = f.side < 2 && f.job !== 'steward';
	const keen = mine ? DYED[season] * (f.seat ? 0.8 : 1.15) : 0;
	if (mine && r(2) < keen) look.colours[2] = dyed(f.side ? RED : BLUE, f.seed, 210);
	let wears = look.gloves ? WEARS.gloves : 0;
	const jacket = ['jacket', 'coat', 'puffer'].some((c) => look.pieces.includes(c));
	if (!jacket) wears |= WEARS.light;
	let kit = 0;
	if (f.side < 2) {
		look.colours[6] = dyed(SCARVES[f.side]!, f.seed, 211);
		if (r(7) < 0.42) look.colours[7] = dyed(SCARVES[f.side]!, f.seed, 213);
		else if (r(7) < 0.54) look.colours[7] = 0xe4e6e8;
	}
	if (mine) tactful(look, f);
	const pole = f.job === 'flag';
	if (mine && f.job !== 'queue' && !pole && r(3) < WRAPPED[season] * (f.seat ? 0.75 : 1.2)) {
		look.pieces.push('scarf-neck', 'scarf-held');
		wears |= WEARS.scarf;
	} else if (mine && !pole && !f.seat && r(3) > 0.4) look.pieces.push('scarf-held');
	if (r(4) < 0.3 && kind === 'adult') {
		look.pieces.push('cup');
		kit |= KIT.cup;
	}
	if (r(5) < 0.4) {
		look.pieces.push('mobile');
		kit |= KIT.phone;
	}
	if (f.job === 'drum') {
		look.pieces.push('drum');
		kit = (clip('drum') + 1) * 64;
	} else if (pole) {
		look.pieces.push('pole', 'flag');
		kit = (clip('pole') + 1) * 64;
	} else if (f.job === 'steward') {
		look.pieces[0] = 'vest';
		if (look.pieces[2] === 'short' || look.pieces[2] === 'none') look.pieces[2] = 'long';
		wears = WEARS.vest;
		kit = 0;
		look.pieces = look.pieces.filter((p) => p !== 'mobile' && p !== 'cup');
	}
	if (wet && f.job !== 'drum') capes(look, r(6), f.sky < 0.9);
	if (wet && f.sky >= 0.9 && r(6) < 0.4) wears |= WEARS.poncho;
	// A long coat would hang down through the seat.
	if (f.seat && look.pieces[0] === 'coat') look.pieces[0] = r(8) < 0.5 ? 'puffer' : 'jacket';
	if (look.pieces.some((p) => /^hair-(cap|beanie|sunhat)$/.test(p))) wears |= WEARS.hat;
	if (look.pieces.includes('hair-hood')) wears |= WEARS.hood;
	return { look, kit, wears };
}

/** Nobody comes to a derby in the colour of the others: such a jacket or hat turns dark. */
function tactful(look: Look, f: FanAt): void {
	for (const i of [2, 7]) {
		const dye = look.colours[i] ?? 0;
		const [r, g, b] = [dye >> 16, (dye >> 8) & 255, dye & 255];
		const red = r > 80 && r > 1.45 * g && r > 1.6 * b;
		const blue = b > 90 && b > 1.2 * r;
		if (f.side ? blue : red) look.colours[i] = dyed(DARK, f.seed, 214 + i);
	}
}
/** In the rain hoods go up, and two in five pull a thin cape over everything. */
function capes(look: Look, luck: number, dry: boolean): void {
	if (dry) return;
	const cape = luck < 0.4;
	if (cape) {
		look.pieces[0] = 'coat';
		look.pieces[2] = 'thick';
		look.colours[2] = dyed(CAPES, Math.floor(luck * 9999), 212);
	}
	if (cape || luck < 0.78)
		look.pieces = look.pieces.map((p) => (p.startsWith('hair-') ? 'hair-hood' : p));
}

/** Numbers six rows of the table are filled with; see fan.glsl.ts. */
export function rowOf(
	f: FanAt,
	{ look, kit, wears }: Dressed,
	out: Float32Array,
	at: number
): void {
	out.set([f.x, f.y, f.z, f.face], at);
	out.set([kit, f.seat ? 1 : 0, f.side, f.keen], at + 4);
	out.set([look.scale, f.late, f.sky, 0], at + 8);
	out.set(look.colours.slice(0, 8), at + 12);
	const build = look.build ? packed(look.girth, look.build) : packed(look.girth, PLAIN) || ORDINARY;
	out.set([chance(f.seed, 30), build, look.head, wears], at + 20);
}
