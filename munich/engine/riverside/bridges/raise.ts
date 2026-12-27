// Puts a bridge on the land: its body moulded once for the shore and once for the skyline, and its
// street as one flat piece that all bridges share.
import type { BufferGeometry } from 'three';
import type { Pt } from '../../../city/geo';
import type { HeightAt } from '../../../city/height';
import { Clay } from '../../landmarks/kit/clay';
import { still, waterAt } from '../../water/surface';
import { deckOf, frameOf, Laid, onMapAt } from '../decks';
import { crossing, type Light, topOf } from '../tops';
import { LAMP_HIGH, lamp } from './rail';
import type { Bridge, Site } from './types';

const answer = still();

/** The highest water anywhere below a deck, or what the bridge itself says while nobody knows. */
export function waterBelow(laid: Laid, over: number): number {
	const mid = laid.level(laid.long / 2, 0);
	let top = -Infinity;
	for (let s = 1; s < laid.long; s += 2)
		for (const v of [-0.5, 0, 0.5]) {
			const here = waterAt(...onMapAt(laid.deck, s, v * laid.deck.wide), 0, answer);
			if (here) top = Math.max(top, here.level);
		}
	return Number.isFinite(top) ? Math.min(top, mid - 1.6) : mid - over;
}

export function siteOf(bridge: Bridge, land: HeightAt): Site {
	const deck = deckOf(bridge.name);
	const laid = new Laid(deck, land);
	return { laid, long: laid.long, wide: deck.wide, water: waterBelow(laid, bridge.over) };
}

export function mould(bridge: Bridge, site: Site, detail: 0 | 1): BufferGeometry {
	const clay = new Clay(detail);
	const { deck } = site.laid;
	const { ux, uz } = frameOf(deck);
	const { lamps } = bridge;
	// Light from the walkways falls down the faces; what is near the water stays dark.
	clay.flood = { ground: site.water, reach: 14, level: 0.34 };
	clay.at(deck.from[0], 0, deck.from[1], Math.atan2(uz, ux), () => {
		bridge.build(clay, site);
		for (const side of lamps.sides ?? [-1, 1])
			for (const s of lamps.at) {
				const z = side * lamps.off;
				lamp(clay, [s, site.laid.level(s, z), z], lamps.kind, 0);
			}
	});
	return clay.geometry();
}

export const lightsOf = ({ lamps }: Bridge): Light[] =>
	(lamps.sides ?? [-1, 1]).flatMap((side) =>
		lamps.at.map((s): Light => [s, side * lamps.off, LAMP_HIGH[lamps.kind], 0.9])
	);

export const streetOf = (
	bridge: Bridge,
	site: Site,
	trams: readonly (readonly Pt[])[]
): BufferGeometry => topOf(site.laid, bridge.section, crossing(site.laid, trams), lightsOf(bridge));
