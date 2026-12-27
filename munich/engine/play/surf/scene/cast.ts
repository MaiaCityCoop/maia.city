// Who is there: eleven surfers who queue, the same as riders on their boards, and the people who
// watch. No one is a real person; colours and hair are told here so that a face keeps its board.
import { type Cut, CUTS } from '../body/board';
import { type Hair, HAIR } from '../body/hair';
import { type Grasp, GRASP } from '../body/parts';
import type { Who } from '../body/wear';
import { ROW } from '../look/shader';
import type { Figures } from '../look/figures';
import { RIDE, WAIT } from '../poses';
import type { Season, Weather } from '../../../../film/types';
import { chance } from './dice';

export type Surfer = {
	pose: keyof typeof WAIT;
	woman?: boolean;
	hair: keyof typeof HAIR;
	cut: keyof typeof CUTS;
	size: number;
	girth?: number;
	skin: number;
	hairColour: number;
	/** The suit, and the panels on shoulders and arms. */
	suit: number;
	panel: number;
	/** The board, its print, and which print: 0 a stripe, 1 a bow, 2 a ring, 3 a coloured rail. */
	board: number;
	print: number;
	kind: 0 | 1 | 2 | 3;
	beard?: number;
	/** A short suit on hot days. */
	short?: boolean;
	/** Shoes of neoprene even in summer. */
	boots?: boolean;
	/** Stands with a hood even when it is not winter. */
	hood?: boolean;
	/** How far the body is turned from the wave while others are first. */
	turn?: number;
	/** Metres back from the water and along the queue, so that no board goes through another. */
	aside?: readonly [back: number, along: number];
	/** Seen from its own eyes: head and hair are left out. */
	bare?: boolean;
};
export const PALE = 0xd3a184;
/** The first eight stand in the east in summer, as in the photograph of May 2014; the rest begin
 * the queue on the deck, as in that of November 2022. */
export const SURFERS: readonly Surfer[] = [
	{
		pose: 'underRight',
		hair: 'short',
		cut: 'short',
		size: 0.99,
		skin: PALE,
		hairColour: 0x5a4028,
		suit: 0x14161a,
		panel: 0x2c5486,
		board: 0xe9e8e2,
		print: 0x20242a,
		kind: 0,
		beard: 0.2
	},
	{
		pose: 'underRight',
		boots: true,
		turn: 0.12,
		aside: [0.03, 0.03],
		hair: 'short',
		cut: 'short',
		size: 0.97,
		skin: PALE,
		hairColour: 0x2a1c12,
		suit: 0x15171c,
		panel: 0x1b2c49,
		board: 0xe9e8e2,
		print: 0xc9b21e,
		kind: 3,
		beard: 0.5,
		hood: true
	},
	{
		pose: 'hugged',
		boots: true,
		woman: true,
		turn: 0.99,
		aside: [0.07, 0.1],
		hair: 'tail',
		cut: 'fish',
		size: 0.95,
		skin: 0xd9aa8c,
		hairColour: 0x3a2417,
		suit: 0x121417,
		panel: 0x2f8f86,
		board: 0xefeeea,
		print: 0x23407a,
		kind: 2
	},
	{
		pose: 'underRight',
		boots: true,
		turn: -0.12,
		aside: [0.03, 0.03],
		hair: 'short',
		cut: 'short',
		size: 1.02,
		skin: 0xc58f6e,
		hairColour: 0x24180f,
		suit: 0x131417,
		panel: 0x131417,
		board: 0x3a3a34,
		print: 0x8a8a7c,
		kind: 0,
		beard: 0.45
	},
	{
		pose: 'underRight',
		short: true,
		turn: -0.15,
		aside: [0.14, 0.1],
		hair: 'mop',
		cut: 'short',
		size: 1.04,
		skin: PALE,
		hairColour: 0x4a3119,
		suit: 0x15161a,
		panel: 0x191b20,
		board: 0xe8e6de,
		print: 0x9a9a90,
		kind: 0,
		beard: 0.1
	},
	{
		pose: 'underRight',
		boots: true,
		turn: -1.35,
		aside: [0.2, -0.15],
		hair: 'crop',
		cut: 'fish',
		size: 1.0,
		skin: 0xcf9a7c,
		hairColour: 0x332216,
		suit: 0x17191d,
		panel: 0x565a60,
		board: 0xeceae4,
		print: 0xb3261e,
		kind: 1,
		beard: 0.5
	},
	{
		pose: 'folded',
		boots: true,
		woman: true,
		turn: 0.52,
		aside: [0.02, -0.13],
		hair: 'tail',
		cut: 'short',
		size: 0.93,
		skin: 0xd7a78a,
		hairColour: 0x6a4a28,
		suit: 0x111316,
		panel: 0x24497e,
		board: 0xe4e4e0,
		print: 0x2a6f8f,
		kind: 0
	},
	{
		pose: 'underRight',
		short: true,
		boots: true,
		turn: 0.13,
		aside: [0, -0.13],
		hair: 'crop',
		cut: 'fish',
		size: 1.0,
		skin: 0x9a6547,
		hairColour: 0x16100c,
		suit: 0x15171b,
		panel: 0x8f2433,
		board: 0xeae8e2,
		print: 0x1a1a1c,
		kind: 0,
		beard: 0.6
	},
	{
		pose: 'hugged',
		turn: 0.12,
		aside: [0.07, 0],
		hair: 'short',
		cut: 'short',
		size: 1.01,
		skin: PALE,
		hairColour: 0x1d140e,
		suit: 0x101114,
		panel: 0x101114,
		board: 0xdedcd4,
		print: 0x40444a,
		kind: 0,
		beard: 0.7,
		hood: true
	},
	{
		pose: 'upright',
		short: true,
		turn: 0.15,
		aside: [0.11, -0.06],
		hair: 'mop',
		cut: 'soft',
		size: 1.02,
		skin: 0xcb9878,
		hairColour: 0x54381f,
		suit: 0x121317,
		panel: 0x181a1f,
		board: 0x15171a,
		print: 0xd9771e,
		kind: 3,
		beard: 0.3,
		hood: true
	},
	{
		pose: 'underRight',
		woman: true,
		turn: -0.25,
		aside: [0.25, 0.06],
		hair: 'long',
		cut: 'fish',
		size: 0.94,
		skin: 0xdcae92,
		hairColour: 0x7b5a34,
		suit: 0x121418,
		panel: 0x1a1c20,
		board: 0xe6e4dc,
		print: 0x2d7d70,
		kind: 2
	}
];

/** Riders are grown in the stance, one for each kind of hair, and lend colour and board. */
export const RIDERS: readonly (keyof typeof HAIR)[] = ['short', 'tail', 'mop'];
export const riderOf = (s: Surfer): number => (s.woman ? 1 : s.hair === 'mop' ? 2 : 0);

export type Put = Pick<Figures, 'set'>;
/** What one dresses for: the season, or a summer's day with the sun out. */
export type Dress = Season | 'hot';
export const dressFor = (season: Season, weather: Weather): Dress =>
	season === 'summer' && (weather === 'clear' || weather === 'cloudy') ? 'hot' : season;
/** Hood, gloves, shoes: what the cold makes them wear, as the shader counts it. */
export function gearOf(s: Surfer, season: Dress): number {
	if (season === 'winter') return 7;
	if (season === 'autumn') return (s.hood || s.hair === 'short' || s.hair === 'crop' ? 1 : 0) + 4;
	return (
		(s.hood && season !== 'hot' ? 1 : 0) +
		((s.boots && season !== 'hot') || season === 'spring' ? 4 : 0)
	);
}
/** Writes a surfer's colours into the row of a body. `open` is how much sky the place sees. */
export function paintSurfer(
	f: Put,
	row: number,
	s: Surfer,
	season: Dress,
	open: number,
	/** 1 straight out of the water, less for who has stood about for a while. */
	wet = 0.55
): void {
	const short = season === 'hot' && s.short;
	// The thick suits of the cold half of the year are black, as in November of 2022.
	const thick = (season === 'autumn' || season === 'winter') && !s.woman;
	f.set(row, ROW.skin, s.skin, s.beard ?? 0);
	f.set(row, ROW.hair, s.hairColour, wet);
	f.set(row, ROW.suit, s.suit, short ? 1.2 : 0.925);
	f.set(row, ROW.panel, thick ? s.suit : s.panel, short ? 0.58 : 0.115);
	f.set(row, ROW.cap, 0x000000, gearOf(s, season) + (s.bare ? 16 : 0));
	f.set(row, ROW.board, s.board, 0);
	f.set(row, ROW.mark, s.print, s.kind);
	f.set(row, ROW.state, [chance(row, 3), chance(row, 4), 0], open);
}
const HOLDS: Record<keyof typeof WAIT, readonly [Grasp, Grasp]> = {
	underRight: [GRASP.loose, GRASP.hook],
	underLeft: [GRASP.hook, GRASP.loose],
	upright: [GRASP.loose, GRASP.hook],
	hugged: [GRASP.hook, GRASP.hook],
	folded: [GRASP.loose, GRASP.loose]
};
export const standing = (s: Surfer, seed: number): Who => ({
	...{ woman: s.woman, girth: s.girth, pose: WAIT[s.pose], holds: HOLDS[s.pose], seed },
	...{ hair: HAIR[s.hair] as Hair, board: CUTS[s.cut] as Cut }
});
export const riding = (hair: keyof typeof HAIR, seed: number): Who => ({
	...{ woman: hair === 'tail', pose: RIDE.low, holds: [GRASP.open, GRASP.open], seed },
	...{ hair: HAIR[hair] as Hair, board: CUTS.short }
});
