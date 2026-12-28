// What the leaves of the gorge are in numbers: every spray with its place and its lie, what it carries
// in each season and in which colour. cards.ts draws them.
import type { Season } from '../../../film/types';
import { clamp, type Dice, mix, stored, type V3 } from './dice';
import { layerOf, type Layer } from './layers';

/** Colours of a plant: what its leaves are in the shade and in the light, then the autumn. */
export type Hue = {
	shade: number;
	light: number;
	autumn: readonly [number, number];
	/** Share of the leaves that still hang on the 19th of November, and in winter. */
	late: number;
	winter: number;
	spring: number;
};
const hue = (
	shade: number,
	light: number,
	autumn: readonly [number, number],
	late: number,
	winter = 0,
	spring = 0.55
): Hue => ({ shade, light, autumn, late, winter, spring });

export const HUES = {
	beech: hue(0x3f5a1c, 0x6f8f2c, [0x94702a, 0x865a22], 0.22, 0.03),
	hornbeam: hue(0x46631e, 0x7c9a30, [0x9a8032, 0x8c7630], 0.3),
	maple: hue(0x3c5a1f, 0x6d8f30, [0xa27a28, 0xa86a22], 0.16),
	ash: hue(0x4a6826, 0x7e9a3c, [0xa8a03c, 0xc0a838], 0.08),
	chestnut: hue(0x34501a, 0x5d7c28, [0xa8622a, 0x8c4a22], 0.12),
	shrub: hue(0x40601f, 0x769630, [0x7f7c34, 0xa8963e], 0.55, 0.03),
	hedge: hue(0x3a5220, 0x5d7a2c, [0x5a6128, 0x7a7a34], 0.8, 0.3),
	yew: hue(0x141d0a, 0x272f12, [0x141d0a, 0x272f12], 1, 1, 1),
	ivy: hue(0x18240c, 0x293a14, [0x18240c, 0x293a14], 1, 0.95, 1),
	herb: hue(0x2c4a1c, 0x4c7228, [0x5a6a28, 0x7a7430], 0.45, 0.05, 0.6),
	grass: hue(0x3c5620, 0x6f8a34, [0x5c6a2c, 0x80803a], 1, 0.6, 0.8),
	twigs: hue(0x4a3d30, 0x5a4b3b, [0x4a3d30, 0x5a4b3b], 1, 1, 1),
	wire: hue(0x1c2a20, 0x1c2a20, [0x1c2a20, 0x1c2a20], 1, 1, 1)
} as const;
export type HueName = keyof typeof HUES;

export type Card = {
	at: V3;
	/** Along the twig, and out of the leaves' upper side. */
	along: V3;
	face: V3;
	size: number;
	layer: Layer;
	hue: HueName;
	/** Share of the sky it sees under full crowns; filled in once all have grown. */
	light?: number;
	/** Below 1 where something hides the sky that is not a crown: the bridge, the wall. */
	dim?: number;
	/** Metres it falls, over and over, in autumn. */
	falls?: number;
	/** How much the wind moves it, 0 to 1. */
	loose?: number;
	/** 0 to 1: the order in which cards are left out for a far look; below 0 it is never left out. */
	rank: number;
	luck: number;
};

/** Numbers in each list for every card. */
export const WORDS = 4;

/** Which cards there are at all in a season: bare wood shows its twigs only when the leaves are gone,
 * and what has lost most leaves keeps them in clumps, on every second spray. */
export function worn(c: Card, season: Season): boolean {
	const h: Hue = HUES[c.hue];
	if (c.falls) return season === 'autumn';
	if (c.layer === 'twigs')
		return c.luck < { spring: 0.6, summer: 0.1, autumn: 1, winter: 1 }[season];
	if (season === 'spring') return h.spring === 1 || c.luck < 0.8;
	if (season === 'winter') return h.winter > 0.04 || c.luck < h.winter * 6;
	return season !== 'autumn' || h.late > 0.5 || c.luck < 0.5;
}
/** How many leaves a card then holds. */
function share(h: Hue, luck: number, season: Season): number {
	if (season === 'spring') return h.spring;
	if (season === 'summer') return 1;
	if (season === 'winter') return h.winter;
	// Some trees are bare weeks before their neighbour.
	return h.late > 0.5 ? h.late : h.late * 1.9 * (0.35 + 1.3 * ((luck * 5.1) % 1));
}

/** The colour of one card, as the material wants it: roots of the light, three bytes. */
function tone(c: Card, season: Season): number[] {
	const h: Hue = HUES[c.hue];
	const [a, b] = season === 'autumn' ? h.autumn : [h.shade, h.light];
	const [dark, pale] = [stored(a), stored(b)];
	const t = clamp((c.light ?? 1) * 0.55 + 0.08 + (c.luck - 0.5) * 0.55);
	// Every plant and every spray differs a little: rather yellow, rather blue.
	const [warm, bright] = [(c.luck * 7.3) % 1, 0.93 + 0.14 * ((c.luck * 3.7) % 1)];
	const own = [1 + 0.07 * (warm - 0.5), 1, 1 - 0.16 * (warm - 0.5)];
	const young = season === 'spring' && h.spring < 1 ? [1.12, 1.1, 0.95] : [1, 1, 1];
	return [0, 1, 2].map((k) =>
		Math.min(mix(dark[k]!, pale[k]!, t) * own[k]! * young[k]! * bright, 255)
	);
}

const signed = (v: number) => Math.round(clamp(v, -1, 1) * 127);
const byte = (v: number) => Math.round(clamp(v) * 255);

/** The cards of one season in the order in which they are left out, as the graphics card takes them. */
export type Leaves = {
	count: number;
	place: Float32Array;
	lie: Int8Array;
	face: Int8Array;
	look: Uint8Array;
	tint: Uint8Array;
};

export class Cards {
	readonly list: Card[] = [];

	put(card: Omit<Card, 'rank' | 'luck'>, dice: Dice): void {
		this.list.push({ ...card, rank: dice.next(), luck: dice.next() });
	}
}

/** What hangs there in a season: `list` in the order of its ranks. */
export function leavesOf(list: readonly Card[], season: Season): Leaves {
	const now = list.filter((c) => worn(c, season));
	const n = now.length * WORDS;
	const out: Leaves = {
		...{ count: now.length, place: new Float32Array(n), lie: new Int8Array(n) },
		...{ face: new Int8Array(n), look: new Uint8Array(n), tint: new Uint8Array(n) }
	};
	now.forEach((c, i) => {
		const rank = i / now.length;
		out.place.set([...c.at, c.size], i * WORDS);
		out.lie.set([...c.along.map(signed), signed(c.loose ?? 0.5)], i * WORDS);
		out.face.set([...c.face.map(signed), signed((c.falls ?? 0) / 14)], i * WORDS);
		out.look.set([layerOf(c.layer), byte(c.light ?? 1), byte(rank), byte(c.luck)], i * WORDS);
		const holds = c.falls ? 1 : share(HUES[c.hue], c.luck, season);
		out.tint.set([...tone(c, season), byte(holds)], i * WORDS);
	});
	return out;
}
