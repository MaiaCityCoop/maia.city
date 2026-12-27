// What a bridge brings: how its street is divided, where its lamps stand, and its body.
import type { Clay } from '../../landmarks/kit/clay';
import { skin } from '../../landmarks/kit/skins';
import type { DeckName, Laid } from '../decks';
import type { Section } from '../tops';
import type { LampKind } from './rail';
import type { Arch, Body } from './span';

/** One bridge where it stands: its deck on the land and the water below it. */
export type Site = { laid: Laid; long: number; wide: number; water: number };
export type Pier = { from: number; to: number };
export type Bridge = {
	name: DeckName;
	/** Clear height from the pavement in the middle to the water, metres, until the water tells. */
	over: number;
	section: Section;
	/** Lamps along both edges, or along one: metres along, and metres from the middle. */
	lamps: { at: readonly number[]; off: number; kind: LampKind; sides?: readonly (1 | -1)[] };
	/** Openings, as shares of nothing: metres along the bridge. */
	piers: readonly Pier[];
	build(c: Clay, site: Site): void;
};

/** Shell limestone, of which most of the city's stone bridges are faced, and what else there is. */
export const SHELL = skin('ashlar', 0xa9a08c);
export const SHELL_CUT = skin('plain', 0xb0a792);
export const CONCRETE = skin('plaster', 0xa9a69c);
export const CONCRETE_OLD = skin('plaster', 0x9b978b);
export const GRANITE = skin('ashlar', 0x9d9a94);

export const level =
	({ laid }: Site) =>
	(along: number, across: number) =>
		laid.level(along, across);

/**
 * An arch over an opening: as high as the street allows, `thick` metres under it at the crown, and
 * rising by `rise` from its feet, but never with its feet in the water. Where the street is high
 * enough over the river the crown takes its `full` thickness.
 */
export function arch(
	site: Site,
	[from, to]: readonly [number, number],
	{
		thick,
		full = thick,
		rise,
		round = 0,
		feet = 0.35
	}: { thick: number; full?: number; rise: number; round?: number; feet?: number }
): Arch {
	const mid = (from + to) / 2;
	const low = Math.min(site.laid.level(mid, -site.wide / 2), site.laid.level(mid, site.wide / 2));
	const room = low - site.water - feet - rise;
	const crown = low - Math.min(Math.max(thick, room), full);
	const spring = Math.min(Math.max(crown - rise, site.water + feet), crown - (to - from) * 0.02);
	// Pressed flat, an arch loses its roundness too, or its shoulders would stand above the street.
	const left = Math.min((crown - spring) / rise, 1);
	return { from, to, spring, crown, round: round * left * left };
}

export const bodyOf = (site: Site, rest: Omit<Body, 'long' | 'wide' | 'level' | 'foot'>): Body => ({
	long: site.long,
	wide: site.wide,
	level: level(site),
	foot: site.water - 4,
	...rest
});

/** Lamps every so many metres, the same distance from both ends. */
export const every = (long: number, n: number, edge = 0): number[] =>
	Array.from({ length: n }, (_, i) => edge + ((i + 0.5) * (long - 2 * edge)) / n);
