// Who watches the wave: five on the beam beside the bridge, as in the photograph of May 2014, and
// those who lean on the parapet. No one is a real person.
import { BRIDGE, bridgeZ, landAt, type Stand, WATCHERS, ZERO } from '../../../eisbach/plan';
import { type Hair, HAIR } from '../body/hair';
import { GRASP } from '../body/parts';
import type { Pose } from '../body/skeleton';
import { TOPS, type Who } from '../body/wear';
import { ROW } from '../look/shader';
import { CARRY, LEAN, SIT } from '../poses';
import { PALE, type Put } from './cast';
import { chance } from './dice';

/** A place at the parapet: the pose leans on what stands at its zero. */
const onBridge = (x: number): readonly [number, number, number] => [
	x,
	BRIDGE.footway,
	bridgeZ(x) + 0.2
];
export type Watcher = {
	pose: Pose;
	/** What the pose is for, so that motion knows. */
	kind: 'sit' | 'lean' | 'stand' | 'film';
	/** Feet or seat: metres east, over the stream, south; which way one faces; how willing one is
	 * to come in the cold (0 comes in any weather). */
	at: readonly [x: number, h: number, z: number];
	turn: number;
	from: number;
	woman?: boolean;
	child?: boolean;
	hair: keyof typeof HAIR;
	cap?: Who['cap'];
	glasses?: Who['glasses'];
	top: keyof typeof TOPS;
	shorts?: boolean;
	size: number;
	skin: number;
	hairColour: number;
	topColour: number;
	stripes?: number;
	bottomColour: number;
	capColour?: number;
	/** Sits on the shoulders of the watcher of this number. */
	on?: number;
	/** Somebody or something else one also looks at, city metres, and when. */
	also?: readonly [x: number, z: number, when: number];
	/** Has the body of the watcher of this number, in other colours and somewhere else. */
	like?: number;
};
const BACK = SIT.back;
/** The first five sit nearest to the bridge, over the water, as in the photograph of May 2014. */
const FIRST: readonly Watcher[] = [
	{
		at: [905.42, 2.0, -673.95],
		also: [914.5, -671.5, -0.5],
		turn: 1.55,
		from: 0.3,
		pose: SIT.knees,
		kind: 'sit',
		hair: 'undercap',
		cap: 'back',
		top: 'hoodie',
		shorts: true,
		size: 1.0,
		skin: 0xd09a7a,
		hairColour: 0x3b2718,
		topColour: 0x17181d,
		bottomColour: 0x5d8fb4,
		stripes: 1,
		capColour: 0xe6e4e2
	},
	{
		at: [905.69, 1.98, -674.48],
		turn: 1.5,
		from: 0.35,
		pose: SIT.hugging,
		kind: 'sit',
		woman: true,
		hair: 'ropes',
		top: 'hoodie',
		size: 0.95,
		skin: PALE,
		hairColour: 0xab9674,
		topColour: 0x8d8f92,
		bottomColour: 0x2d3b52
	},
	{
		at: [905.92, 1.96, -674.92],
		also: [913.2, -669.5, -0.9],
		turn: 1.9,
		from: 0.3,
		pose: BACK,
		kind: 'sit',
		woman: true,
		hair: 'long',
		glasses: 'up',
		top: 'hoodie',
		size: 0.95,
		skin: 0xd8a98c,
		hairColour: 0x2f1f15,
		topColour: 0x23304a,
		bottomColour: 0x28303f
	},
	{
		at: [906.12, 1.94, -675.43],
		turn: 1.55,
		from: 0.45,
		pose: SIT.knees,
		kind: 'sit',
		hair: 'short',
		top: 'tee',
		size: 1.0,
		skin: 0xa87350,
		hairColour: 0x0f0c0b,
		topColour: 0x54595e,
		bottomColour: 0x2c3444
	},
	{
		at: [906.34, 1.92, -675.98],
		turn: 1.6,
		from: 0.5,
		pose: SIT.hugging,
		kind: 'sit',
		woman: true,
		hair: 'long',
		cap: 'front',
		top: 'tee',
		size: 0.94,
		skin: PALE,
		hairColour: 0xa58d6a,
		topColour: 0x3b4a5a,
		bottomColour: 0x3e4a60,
		capColour: 0x39414a
	},
	{
		at: onBridge(902.6),
		turn: 0.42,
		from: 0.05,
		pose: LEAN.arms,
		kind: 'lean',
		hair: 'short',
		top: 'coat',
		size: 1.0,
		skin: PALE,
		hairColour: 0x5b4630,
		topColour: 0x2b3038,
		bottomColour: 0x2a3140
	},
	{
		at: onBridge(904.2),
		turn: 0.34,
		from: 0.4,
		pose: LEAN.arms,
		kind: 'lean',
		woman: true,
		hair: 'long',
		top: 'puffer',
		size: 0.94,
		skin: 0xd8a98c,
		hairColour: 0x4b2f1c,
		topColour: 0x8a2a24,
		bottomColour: 0x20242c
	},
	{
		at: onBridge(906.6),
		turn: 0.22,
		from: 0.1,
		pose: LEAN.phone,
		kind: 'film',
		hair: 'crop',
		top: 'coat',
		size: 1.01,
		skin: 0xcf9a7c,
		hairColour: 0x261a12,
		topColour: 0x4d5444,
		bottomColour: 0x2f3543
	},
	{
		at: onBridge(907.3),
		turn: 0.18,
		from: 0.35,
		pose: LEAN.arms,
		kind: 'lean',
		woman: true,
		hair: 'tail',
		top: 'tee',
		size: 0.95,
		skin: PALE,
		hairColour: 0x97703f,
		topColour: 0xb9b6ae,
		bottomColour: 0x34425c,
		stripes: 2
	},
	{
		at: onBridge(909.2),
		turn: 0.09,
		from: 0.0,
		pose: LEAN.pockets,
		kind: 'stand',
		hair: 'short',
		cap: 'beanie',
		top: 'puffer',
		size: 1.02,
		skin: 0xc58f6e,
		hairColour: 0x2a1c12,
		topColour: 0x1f2f4a,
		bottomColour: 0x2b2d31,
		capColour: 0x7a2f28
	},
	{
		at: onBridge(911.4),
		turn: -0.02,
		from: 0.45,
		pose: LEAN.phone,
		kind: 'film',
		woman: true,
		hair: 'long',
		top: 'coat',
		size: 0.95,
		skin: 0xd8a98c,
		hairColour: 0x1f1510,
		topColour: 0x6d5a45,
		bottomColour: 0x23262d
	},
	{
		at: onBridge(913.6),
		turn: -0.13,
		from: 0.6,
		pose: LEAN.pockets,
		kind: 'stand',
		woman: true,
		hair: 'mop',
		top: 'coat',
		size: 0.93,
		skin: PALE,
		hairColour: 0x8f8a84,
		topColour: 0x30434a,
		bottomColour: 0x2c3038
	}
];

/** A child of a hundred and ten centimetres on its father's shoulders, on the bridge. */
const FAMILY: readonly Watcher[] = [
	{
		...{ at: onBridge(910.3), turn: 0.05, from: 0.2, pose: CARRY.father, kind: 'stand' },
		...{ hair: 'short', top: 'tee', size: 1.03, skin: 0xc58f6e, hairColour: 0x3b2a1c },
		...{ topColour: 0x3e5a44, bottomColour: 0x2e3a50 }
	},
	{
		...{ at: onBridge(910.3), turn: 0.05, from: 0.2, pose: CARRY.child, kind: 'stand' },
		...{ child: true, woman: true, on: FIRST.length, hair: 'mop', top: 'tee', shorts: true },
		...{ size: 0.62, skin: 0xdcb095, hairColour: 0x9a7443, topColour: 0xb8452f, stripes: 2 },
		bottomColour: 0x39506e
	}
];
type Colours = Pick<Watcher, 'skin' | 'hairColour' | 'topColour' | 'bottomColour'>;
/** The same body once more somewhere else, dressed in other colours. */
const again = (like: number, spot: Omit<Stand, 'sits'>, from: number, c: Colours): Watcher => ({
	...{ ...FIRST[like]!, stripes: 0, capColour: 0x2c3a33, ...c, like, from },
	...{ at: [spot.at[0], spot.h, spot.at[1]], turn: spot.turn }
});
const colours = (skin: number, hairColour: number, topColour: number, bottomColour: number) => ({
	...{ skin, hairColour, topColour, bottomColour }
});
/** Of the plan's places those off the bridge: the west slope and kerb, and the path in the east. */
const BANKS = WATCHERS.filter((s) => s.h < 3 && s.at[1] !== -676 && s.at[0] !== 904.95);
/** Two more at the western end of the parapet, two who stopped on the path below, as in 2022. */
const [B1, B2] = [onBridge(901.9), onBridge(901.2)];
const MORE: readonly Omit<Stand, 'sits'>[] = [
	{ at: [B1[0], B1[2]], h: B1[1], turn: 0.5 },
	{ at: [B2[0], B2[2]], h: B2[1], turn: 0.42 },
	{ at: [899.4, -697.6], h: landAt(899.4, -697.6) - ZERO, turn: 2.5 },
	{ at: [898.8, -698.2], h: landAt(898.8, -698.2) - ZERO, turn: 2.3 }
];
const EXTRA: readonly Watcher[] = [
	again(5, MORE[0]!, 0.18, colours(PALE, 0x8d5a2c, 0x7a2f28, 0x24272e)),
	again(8, MORE[1]!, 0.25, colours(0xd8a98c, 0x2f1f15, 0x26292e, 0x2d3646)),
	again(11, MORE[2]!, 0.2, colours(0xcf9a7c, 0x2a1e15, 0x1c1f25, 0x22252b)),
	again(9, MORE[3]!, 0.2, colours(PALE, 0x33241a, 0x8a8c8e, 0x2b3038)),
	again(11, BANKS[0]!, 0.4, colours(PALE, 0x4a3423, 0x59302c, 0x24272e)),
	again(9, BANKS[1]!, 0.15, colours(0xcf9a7c, 0x2a1e15, 0x33383f, 0x2d3646)),
	again(1, BANKS[2]!, 0.5, colours(0xd8a98c, 0x3a281a, 0x6f7f63, 0x2e3950)),
	again(3, BANKS[3]!, 0.55, colours(PALE, 0x6b4c2c, 0xc3bfb2, 0x4a4f58)),
	again(9, BANKS[4]!, 0.3, colours(0xa87350, 0x15100d, 0x4a4238, 0x22252b)),
	again(11, BANKS[5]!, 0.45, colours(0xd8a98c, 0xa88752, 0x7c8794, 0x2b3448)),
	again(7, BANKS[6]!, 0.35, colours(PALE, 0x33241a, 0x232a33, 0x39404c))
];
export const WATCHERS_BY: readonly Watcher[] = [...FIRST, ...FAMILY, ...EXTRA];

export function paintWatcher(f: Put, row: number, w: Watcher, open: number): void {
	f.set(row, ROW.skin, w.skin, w.woman || w.child ? 0 : 0.35 * chance(row, 8));
	f.set(row, ROW.hair, w.hairColour, 0);
	f.set(row, ROW.suit, 0x202226, 0.9);
	f.set(row, ROW.panel, 0x202226, 0.1);
	f.set(row, ROW.top, w.topColour, w.stripes === 2 ? 2 : 1);
	f.set(row, ROW.bottom, w.bottomColour, w.stripes === 1 ? 1 : 0);
	f.set(row, ROW.cap, w.capColour ?? 0x222222, w.cap === 'beanie' ? 8 : w.cap === 'back' ? 32 : 0);
	f.set(row, ROW.state, [chance(row, 3), chance(row, 4), w.kind === 'film' ? 1 : 0], open);
}

export const watching = (w: Watcher, seed: number): Who => ({
	...{ woman: w.woman, pose: w.pose, seed, hair: HAIR[w.hair] as Hair, cap: w.cap },
	...{ glasses: w.glasses, top: TOPS[w.top], shorts: w.shorts, sits: w.kind === 'sit' },
	phone: w.kind === 'film',
	holds: w.kind === 'film' ? [GRASP.pinch, GRASP.pinch] : [GRASP.loose, GRASP.loose]
});
